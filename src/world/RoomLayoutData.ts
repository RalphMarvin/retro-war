/**
 * JSON schema for a room layout (§22.2). Rooms are centred on the origin; +Z is south.
 * Perimeter walls are derived from `floor` and split around `doors`.
 */
export type PropType = 'crate' | 'barrel' | 'console' | 'serverRack' | 'labTable' | 'supplyBox';
export type Side = 'north' | 'south' | 'east' | 'west';

export interface DoorData {
  id: string;
  side: Side;
  /** Centre of the opening along the wall (x for north/south, z for east/west). */
  offset: number;
  width: number;
  /** `entry` doors stay sealed; `exit` doors are lockable by the room runtime. */
  role: 'entry' | 'exit';
}

export interface InteriorWallData {
  cx: number;
  cz: number;
  width: number;
  depth: number;
}

export interface PropData {
  type: PropType;
  x: number;
  z: number;
  /** Multiples of 90 only, so the collider matches the visual exactly. */
  rotationDeg: number;
  /** Optional uniform scale of the default footprint. */
  scale?: number;
}

export interface SpawnPointData {
  id: string;
  kind: 'player' | 'enemy';
  /** Enemy spawn group (§21); required for enemy points. */
  group?: string;
  x: number;
  z: number;
}

export interface ObjectiveMarkerData {
  id: string;
  kind: 'item' | 'target';
  /** Item or target id that objectives refer to, e.g. `encrypted_drive`. */
  ref: string;
  x: number;
  z: number;
}

export interface ExitMarkerData {
  id: string;
  x: number;
  z: number;
  /** Half extent of the square trigger area. */
  half: number;
  /** Door barrier that this exit locks and unlocks. */
  doorId?: string;
}

export interface RoomLayoutData {
  id: string;
  floor: {width: number; depth: number};
  walls?: InteriorWallData[];
  doors: DoorData[];
  props: PropData[];
  spawnPoints: SpawnPointData[];
  objectiveMarkers: ObjectiveMarkerData[];
  exitMarkers: ExitMarkerData[];
}

export interface PropSpec {
  /** Footprint (x, z) and height (y). */
  sx: number;
  sy: number;
  sz: number;
  color: number;
}

export const PROP_SPECS: Readonly<Record<PropType, PropSpec>> = {
  crate: {sx: 1.4, sy: 1.4, sz: 1.4, color: 0x8b5e34},
  supplyBox: {sx: 1.0, sy: 0.7, sz: 0.7, color: 0x4d6b3a},
  barrel: {sx: 0.8, sy: 1.1, sz: 0.8, color: 0xb45309},
  console: {sx: 1.8, sy: 1.1, sz: 0.8, color: 0x334155},
  serverRack: {sx: 1.0, sy: 2.0, sz: 0.9, color: 0x1e293b},
  labTable: {sx: 2.6, sy: 0.9, sz: 1.1, color: 0x94a3b8},
};

export const PROP_TYPES = Object.keys(PROP_SPECS) as PropType[];

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Returns human-readable problems; an empty array means the layout is valid. */
export function validateLayoutData(data: RoomLayoutData): string[] {
  const errs: string[] = [];
  const at = `layout "${data?.id ?? '?'}"`;
  if (!data || typeof data.id !== 'string' || !data.id) return ['layout: missing "id"'];
  if (!isNum(data.floor?.width) || !isNum(data.floor?.depth) || data.floor.width <= 0 || data.floor.depth <= 0) {
    errs.push(`${at}: "floor" needs positive width and depth`);
    return errs;
  }
  const hw = data.floor.width / 2;
  const hd = data.floor.depth / 2;
  const inside = (x: number, z: number) => isNum(x) && isNum(z) && Math.abs(x) <= hw && Math.abs(z) <= hd;

  for (const key of ['doors', 'props', 'spawnPoints', 'objectiveMarkers', 'exitMarkers'] as const) {
    if (!Array.isArray(data[key])) errs.push(`${at}: "${key}" must be an array`);
  }
  if (errs.length) return errs;

  const ids = new Set<string>();
  const unique = (kind: string, id: string) => {
    if (typeof id !== 'string' || !id) errs.push(`${at}: ${kind} is missing an id`);
    else if (ids.has(`${kind}:${id}`)) errs.push(`${at}: duplicate ${kind} id "${id}"`);
    else ids.add(`${kind}:${id}`);
  };

  data.doors.forEach((d) => {
    unique('door', d.id);
    if (!['north', 'south', 'east', 'west'].includes(d.side)) errs.push(`${at}: door "${d.id}" has invalid side "${d.side}"`);
    if (!isNum(d.offset) || !isNum(d.width) || d.width <= 0) errs.push(`${at}: door "${d.id}" needs numeric offset and positive width`);
    else {
      const half = d.side === 'north' || d.side === 'south' ? hw : hd;
      if (Math.abs(d.offset) + d.width / 2 > half) errs.push(`${at}: door "${d.id}" extends past its wall`);
    }
    if (d.role !== 'entry' && d.role !== 'exit') errs.push(`${at}: door "${d.id}" role must be "entry" or "exit"`);
  });
  data.props.forEach((p, i) => {
    if (!PROP_TYPES.includes(p.type)) errs.push(`${at}: props[${i}] has unknown type "${p.type}"`);
    if (!inside(p.x, p.z)) errs.push(`${at}: props[${i}] (${p.type}) is outside the floor`);
    if (!isNum(p.rotationDeg) || p.rotationDeg % 90 !== 0) errs.push(`${at}: props[${i}] rotationDeg must be a multiple of 90`);
  });
  data.spawnPoints.forEach((s) => {
    unique('spawn point', s.id);
    if (s.kind !== 'player' && s.kind !== 'enemy') errs.push(`${at}: spawn point "${s.id}" kind must be "player" or "enemy"`);
    if (s.kind === 'enemy' && !s.group) errs.push(`${at}: enemy spawn point "${s.id}" needs a "group"`);
    if (!inside(s.x, s.z)) errs.push(`${at}: spawn point "${s.id}" is outside the floor`);
  });
  data.objectiveMarkers.forEach((m) => {
    unique('objective marker', m.id);
    if (m.kind !== 'item' && m.kind !== 'target') errs.push(`${at}: objective marker "${m.id}" kind must be "item" or "target"`);
    if (!m.ref) errs.push(`${at}: objective marker "${m.id}" needs a "ref"`);
    if (!inside(m.x, m.z)) errs.push(`${at}: objective marker "${m.id}" is outside the floor`);
  });
  data.exitMarkers.forEach((e) => {
    unique('exit marker', e.id);
    if (!inside(e.x, e.z) || !isNum(e.half) || e.half <= 0) errs.push(`${at}: exit marker "${e.id}" needs a position inside the floor and positive half`);
    if (e.doorId && !data.doors.some((d) => d.id === e.doorId)) errs.push(`${at}: exit marker "${e.id}" references unknown door "${e.doorId}"`);
  });
  if (!data.spawnPoints.some((s) => s.kind === 'player')) errs.push(`${at}: needs a player spawn point`);
  return errs;
}
