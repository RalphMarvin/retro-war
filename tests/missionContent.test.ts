import {describe, expect, it} from 'vitest';
import {PISTOL} from '../src/combat/WeaponCatalog';
import {BOSS} from '../src/enemy/EnemyCatalog';
import {MISSION_JSON} from '../src/mission/MissionCatalog';
import {MissionLoader} from '../src/mission/MissionLoader';
import type {MissionDefinition} from '../src/mission/MissionDefinition';
import {CAMPAIGN_ORDER, unlockedMissionIds} from '../src/mission/MissionUnlocks';
import {validateMission} from '../src/mission/validateMission';
import {getLayoutData} from '../src/world/LayoutCatalog';
import {killAll, setup} from './helpers/roomHarness';

const STRONG_PISTOL = {...PISTOL, baseDamage: 40, spread: 0};
const mission = (id: string) => MISSION_JSON[id] as MissionDefinition;

function start(def: MissionDefinition) {
  const s = setup();
  const m = new MissionLoader({get: (i) => (i === def.id ? def : undefined)}).load(def.id, {
    events: s.events,
    room: s.room,
    placePlayer: () => undefined,
    now: () => 0,
    isPlayerAlive: () => true,
  });
  return {...s, mission: m, enter: (id: string) => s.events.emit('triggerEntered', {id})};
}

/** Plays every room of a mission to extraction using only game events and shots. */
function playThrough(def: MissionDefinition) {
  const t = start(def);
  for (let i = 0; i < def.rooms.length; i++) {
    const room = def.rooms[i];
    expect(t.mission.state.currentRoomIndex).toBe(i);
    killAll(t);
    for (const o of room.objectives) {
      if (o.type === 'collect_item') {
        const m = t.room.compiled!.objectiveMarkers.find((x) => x.kind === 'item' && x.ref === o.target)!;
        t.events.emit('triggerEntered', {id: `pickup:${m.id}`});
      } else if (o.type === 'destroy_target') {
        const m = t.room.compiled!.objectiveMarkers.find((x) => x.kind === 'target' && x.ref === o.target)!;
        for (let n = 0; n < 8 && !t.mission.state.completedObjectiveIds.includes(o.id) && t.mission.state.currentRoomIndex === i; n++) {
          t.combat.fire({weapon: STRONG_PISTOL, originX: m.x, originZ: m.z + 4, aimX: 0, aimZ: -1});
          if (t.room.exitTriggerId) break;
        }
      }
    }
    t.enter(t.room.exitTriggerId!);
  }
  return t;
}

describe('mission content (T32)', () => {
  const ids = ['operation_blackout', 'operation_iron_gate', 'operation_final_strike'];

  it('ships three valid missions in campaign order with rising difficulty', () => {
    expect(CAMPAIGN_ORDER).toEqual(ids);
    ids.forEach((id, i) => {
      expect(validateMission(mission(id)), id).toEqual([]);
      expect(mission(id).difficulty).toBe(i + 1);
      expect(mission(id).rooms).toHaveLength(4);
      expect(mission(id).environment).toBe('military_facility');
    });
  });

  it('gives every room its own layout, so missions are not reskins', () => {
    const layouts = ids.flatMap((id) => mission(id).rooms.map((r) => r.layout));
    expect(new Set(layouts).size).toBe(layouts.length);
    layouts.forEach((l) => expect(getLayoutData(l), l).toBeDefined());
  });

  it('follows the §9.6 room plans', () => {
    const count = (id: string, room: number, type: string) => mission(id).rooms[room].enemies.filter((e) => e.type === type).reduce((n, e) => n + e.count, 0);
    const total = (id: string, room: number) => mission(id).rooms[room].enemies.reduce((n, e) => n + e.count, 0);
    expect(count('operation_blackout', 0, 'rifleman')).toBe(4);
    expect(count('operation_blackout', 1, 'rifleman')).toBe(3);
    expect(mission('operation_blackout').rooms[1].objectives[0].type).toBe('collect_item');
    expect(total('operation_blackout', 2)).toBe(3);
    expect(mission('operation_blackout').rooms[2].objectives[0].type).toBe('destroy_target');
    expect(total('operation_blackout', 3)).toBe(3);

    expect(count('operation_iron_gate', 0, 'rifleman')).toBeGreaterThan(0);
    expect(count('operation_iron_gate', 0, 'assault')).toBeGreaterThan(0);
    expect(count('operation_iron_gate', 1, 'assault')).toBe(total('operation_iron_gate', 1));
    expect(count('operation_iron_gate', 2, 'heavy')).toBeGreaterThan(0);

    expect(mission('operation_final_strike').rooms[1].objectives[0].type).toBe('collect_item');
    expect(count('operation_final_strike', 2, 'heavy')).toBeGreaterThan(0);
    expect(mission('operation_final_strike').rooms[3].boss?.type).toBe('boss');
    expect(mission('operation_final_strike').rooms.slice(0, 3).every((r) => !r.boss)).toBe(true);
  });

  it.each(ids)('%s loads, completes and unlocks the next mission', (id) => {
    const t = playThrough(mission(id));
    expect(t.mission.results.status).toBe('completed');
    const next = ids[ids.indexOf(id) + 1];
    expect(t.mission.results.unlocks).toEqual(next ? [next] : []);
  });

  it('unlocks sequentially', () => {
    expect(unlockedMissionIds([])).toEqual(['operation_blackout']);
    expect(unlockedMissionIds(['operation_blackout'])).toEqual(['operation_blackout', 'operation_iron_gate']);
    expect(unlockedMissionIds(['operation_blackout', 'operation_iron_gate'])).toEqual(ids);
  });

  it('spawns the configured boss in the final room, and the room cannot finish without killing it', () => {
    const def = mission('operation_final_strike');
    const t = start(def);
    for (let i = 0; i < 3; i++) {
      killAll(t);
      if (def.rooms[i].objectives[0].type === 'collect_item') {
        const m = t.room.compiled!.objectiveMarkers.find((x) => x.kind === 'item')!;
        t.events.emit('triggerEntered', {id: `pickup:${m.id}`});
      }
      t.enter(t.room.exitTriggerId!);
    }
    const boss = t.enemies.enemies.find((e) => e.isBoss)!;
    expect(boss).toBeDefined();
    expect(boss.def.id).toBe(BOSS.id);
    expect(boss.maxHealth).toBe(600);
    expect(t.mission.extractionActive).toBe(false);
    for (const e of t.enemies.enemies.filter((x) => !x.isBoss)) {
      t.combat.fire({weapon: {...STRONG_PISTOL, baseDamage: 9999}, originX: e.x - 1, originZ: e.z, aimX: 1, aimZ: 0});
    }
    expect(boss.alive).toBe(true);
    expect(t.mission.extractionActive).toBe(false);
    killAll(t);
    expect(t.mission.extractionActive).toBe(true);
  });

  it('reports a readable error for a boss override that is not a number', () => {
    const bad = JSON.parse(JSON.stringify(mission('operation_final_strike')));
    bad.rooms[3].boss.maxHealth = 'lots';
    expect(validateMission(bad).join('\n')).toContain('rooms[3].boss.maxHealth: must be a positive number');
  });
});
