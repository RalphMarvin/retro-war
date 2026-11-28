import {WEAPON_CATALOG} from '../combat/WeaponCatalog';
import {ENEMY_CATALOG} from '../enemy/EnemyCatalog';
import {OBJECTIVE_TYPES} from '../objectives/ObjectiveTypes';
import {getLayoutData} from '../world/LayoutCatalog';
import type {RoomLayoutData} from '../world/RoomLayoutData';

export interface ValidationCatalogs {
  layout(id: string): RoomLayoutData | undefined;
  enemyTypes: readonly string[];
  weaponIds: readonly string[];
}

export const DEFAULT_CATALOGS: ValidationCatalogs = {
  layout: getLayoutData,
  enemyTypes: ENEMY_CATALOG.map((e) => e.id),
  weaponIds: WEAPON_CATALOG.map((w) => w.id),
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const oneOf = (list: readonly string[]) => list.map((s) => `"${s}"`).join(', ');

/** Checks a parsed mission definition and returns every problem, each prefixed with its JSON path. */
export function validateMission(raw: unknown, cat: ValidationCatalogs = DEFAULT_CATALOGS): string[] {
  const errs: string[] = [];
  if (!isObj(raw)) return ['mission: must be an object'];
  const m = raw;

  for (const key of ['id', 'name', 'description', 'environment'] as const) {
    if (!isStr(m[key])) errs.push(`${key}: required non-empty string`);
  }
  if (!isNum(m.difficulty) || m.difficulty < 1) errs.push('difficulty: must be a number >= 1');
  if (!isStr(m.startingWeapon)) errs.push('startingWeapon: required non-empty string');
  else if (!cat.weaponIds.includes(m.startingWeapon)) errs.push(`startingWeapon: unknown weapon "${m.startingWeapon}" (expected one of ${oneOf(cat.weaponIds)})`);

  if (!isObj(m.rewards)) errs.push('rewards: required object with experience and currency');
  else {
    for (const k of ['experience', 'currency'] as const) {
      const v = (m.rewards as Obj)[k];
      if (!isNum(v) || v < 0) errs.push(`rewards.${k}: must be a number >= 0`);
    }
    const unlocks = (m.rewards as Obj).unlocks;
    if (unlocks !== undefined && (!Array.isArray(unlocks) || !unlocks.every(isStr))) errs.push('rewards.unlocks: must be an array of strings');
  }

  if (!Array.isArray(m.rooms) || m.rooms.length === 0) {
    errs.push('rooms: must be a non-empty array');
    return errs;
  }

  const roomIds = new Set<string>();
  const objectiveIds = new Set<string>();
  const lastIndex = m.rooms.length - 1;

  m.rooms.forEach((r: unknown, ri) => {
    const at = `rooms[${ri}]`;
    if (!isObj(r)) {
      errs.push(`${at}: must be an object`);
      return;
    }
    if (!isStr(r.id)) errs.push(`${at}.id: required non-empty string`);
    else if (roomIds.has(r.id)) errs.push(`${at}.id: duplicate room id "${r.id}"`);
    else roomIds.add(r.id);

    if (!isStr(r.layout)) {
      errs.push(`${at}.layout: required layout id`);
      return;
    }
    const layout = cat.layout(r.layout);
    if (!layout) {
      errs.push(`${at}.layout: unknown layout "${r.layout}"`);
      return;
    }

    if (r.playerSpawn !== undefined && !layout.spawnPoints.some((s) => s.kind === 'player' && s.id === r.playerSpawn)) {
      errs.push(`${at}.playerSpawn: layout "${layout.id}" has no player spawn "${String(r.playerSpawn)}"`);
    }

    const groupCounts = new Map<string, number>();
    const useGroup = (path: string, type: unknown, group: unknown, n: number) => {
      if (!isStr(type) || !cat.enemyTypes.includes(type)) errs.push(`${path}.type: unknown enemy "${String(type)}" (expected one of ${oneOf(cat.enemyTypes)})`);
      if (!isStr(group)) {
        errs.push(`${path}.spawnGroup: required spawn group id`);
        return;
      }
      const points = layout.spawnPoints.filter((s) => s.kind === 'enemy' && s.group === group).length;
      if (points === 0) {
        errs.push(`${path}.spawnGroup: layout "${layout.id}" has no spawn group "${group}"`);
        return;
      }
      const total = (groupCounts.get(group) ?? 0) + n;
      groupCounts.set(group, total);
      if (total > points) errs.push(`${path}: spawn group "${group}" has ${points} points but ${total} enemies are requested`);
    };

    if (!Array.isArray(r.enemies)) errs.push(`${at}.enemies: must be an array`);
    else {
      r.enemies.forEach((g: unknown, gi) => {
        const p = `${at}.enemies[${gi}]`;
        if (!isObj(g)) return void errs.push(`${p}: must be an object`);
        const n = isNum(g.count) && Number.isInteger(g.count) && g.count > 0 ? g.count : 0;
        if (!n) errs.push(`${p}.count: must be a positive integer`);
        useGroup(p, g.type, g.spawnGroup, n);
      });
    }

    if (r.boss !== undefined) {
      if (!isObj(r.boss)) errs.push(`${at}.boss: must be an object with type and spawnGroup`);
      else {
        useGroup(`${at}.boss`, r.boss.type, r.boss.spawnGroup, 1);
        for (const k of ['maxHealth', 'vulnerableTime', 'damageScale']) {
          if (r.boss[k] !== undefined && !(isNum(r.boss[k]) && r.boss[k] > 0)) errs.push(`${at}.boss.${k}: must be a positive number`);
        }
      }
    }

    if (!Array.isArray(r.objectives)) errs.push(`${at}.objectives: must be an array`);
    else {
      r.objectives.forEach((o: unknown, oi) => {
        const p = `${at}.objectives[${oi}]`;
        if (!isObj(o)) return void errs.push(`${p}: must be an object`);
        if (!isStr(o.id)) errs.push(`${p}.id: required non-empty string`);
        else if (objectiveIds.has(o.id)) errs.push(`${p}.id: duplicate objective id "${o.id}"`);
        else objectiveIds.add(o.id);
        if (!isStr(o.type) || !(OBJECTIVE_TYPES as readonly string[]).includes(o.type)) {
          errs.push(`${p}.type: unknown objective type "${String(o.type)}" (expected one of ${oneOf(OBJECTIVE_TYPES)})`);
          return;
        }
        if (o.required !== undefined && (!isNum(o.required) || !Number.isInteger(o.required) || o.required < 1)) errs.push(`${p}.required: must be a positive integer`);
        if (o.type === 'eliminate_all_enemies') return;
        if (!isStr(o.target)) return void errs.push(`${p}.target: required for "${o.type}"`);
        const kind = o.type === 'collect_item' ? 'item' : 'target';
        if (!layout.objectiveMarkers.some((mk) => mk.kind === kind && mk.ref === o.target)) {
          errs.push(`${p}.target: layout "${layout.id}" has no ${kind} marker "${o.target}"`);
        }
      });
    }

    const isLast = ri === lastIndex;
    const markerIds = layout.exitMarkers.map((e) => e.id);
    const checkExit = (field: 'exit' | 'extraction', wanted: boolean) => {
      const v = r[field];
      if (!wanted) {
        if (v !== undefined) errs.push(`${at}.${field}: ${field === 'exit' ? 'the last room extracts, it has no next room' : 'only the last room can have an extraction point'}`);
        return;
      }
      if (!isStr(v)) errs.push(`${at}.${field}: required ${isLast ? 'on the last room' : 'to leave this room'}`);
      else if (!markerIds.includes(v)) errs.push(`${at}.${field}: layout "${layout.id}" has no exit marker "${v}" (has ${oneOf(markerIds) || 'none'})`);
    };
    checkExit('exit', !isLast);
    checkExit('extraction', isLast);
  });

  return errs;
}
