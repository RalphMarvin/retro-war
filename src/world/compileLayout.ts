import {type AABB, aabbFromCenter} from './collisionMath';
import type {RoomLayout, TriggerDef} from './RoomLayout';
import {
  type DoorData,
  type ExitMarkerData,
  type ObjectiveMarkerData,
  PROP_SPECS,
  type PropData,
  type PropType,
  type RoomLayoutData,
  type SpawnPointData,
  validateLayoutData,
} from './RoomLayoutData';
import {GameConfig} from '../core/GameConfig';

export interface CompiledProp {
  type: PropType;
  /** World-space footprint after rotation; used for both collision and the visual. */
  x: number;
  z: number;
  rotationRad: number;
  sx: number;
  sy: number;
  sz: number;
  color: number;
  collider: AABB;
}

export interface CompiledDoor {
  id: string;
  role: DoorData['role'];
  /** The opening in the perimeter wall; the barrier fills it while sealed or locked. */
  barrier: AABB;
}

export interface CompiledExit extends ExitMarkerData {
  triggerId: string;
  area: AABB;
}

export interface CompiledRoom {
  id: string;
  data: RoomLayoutData;
  layout: RoomLayout;
  props: CompiledProp[];
  doors: CompiledDoor[];
  exits: CompiledExit[];
  playerSpawn: SpawnPointData;
  enemySpawns: ReadonlyMap<string, SpawnPointData[]>;
  objectiveMarkers: ObjectiveMarkerData[];
}

export function exitTriggerId(exitId: string): string {
  return `exit:${exitId}`;
}

function perimeter(hw: number, hd: number, t: number, data: RoomLayoutData): AABB[] {
  const walls: AABB[] = [];
  const segments = (side: DoorData['side']) => {
    const horizontal = side === 'north' || side === 'south';
    const half = horizontal ? hw : hd;
    const gaps = data.doors
      .filter((d) => d.side === side)
      .map((d) => [d.offset - d.width / 2, d.offset + d.width / 2] as const)
      .sort((a, b) => a[0] - b[0]);
    const out: [number, number][] = [];
    let cursor = -half - t;
    for (const [lo, hi] of gaps) {
      if (lo > cursor) out.push([cursor, lo]);
      cursor = hi;
    }
    if (cursor < half + t) out.push([cursor, half + t]);
    return out;
  };
  for (const [lo, hi] of segments('north')) walls.push({minX: lo, maxX: hi, minZ: -hd - t, maxZ: -hd});
  for (const [lo, hi] of segments('south')) walls.push({minX: lo, maxX: hi, minZ: hd, maxZ: hd + t});
  for (const [lo, hi] of segments('west')) walls.push({minX: -hw - t, maxX: -hw, minZ: lo, maxZ: hi});
  for (const [lo, hi] of segments('east')) walls.push({minX: hw, maxX: hw + t, minZ: lo, maxZ: hi});
  return walls;
}

function doorBarrier(d: DoorData, hw: number, hd: number, t: number): AABB {
  const lo = d.offset - d.width / 2;
  const hi = d.offset + d.width / 2;
  switch (d.side) {
    case 'north':
      return {minX: lo, maxX: hi, minZ: -hd - t, maxZ: -hd};
    case 'south':
      return {minX: lo, maxX: hi, minZ: hd, maxZ: hd + t};
    case 'west':
      return {minX: -hw - t, maxX: -hw, minZ: lo, maxZ: hi};
    case 'east':
      return {minX: hw, maxX: hw + t, minZ: lo, maxZ: hi};
  }
}

function compileProp(p: PropData): CompiledProp {
  const spec = PROP_SPECS[p.type];
  const k = p.scale ?? 1;
  const swap = Math.abs(p.rotationDeg / 90) % 2 === 1;
  const sx = spec.sx * k;
  const sz = spec.sz * k;
  // Rotations are multiples of 90°, so swapping the footprint axes is exact.
  const collider = aabbFromCenter(p.x, p.z, (swap ? sz : sx) / 2, (swap ? sx : sz) / 2);
  return {
    type: p.type,
    x: p.x,
    z: p.z,
    rotationRad: (p.rotationDeg * Math.PI) / 180,
    sx,
    sy: spec.sy * k,
    sz,
    color: spec.color,
    collider,
  };
}

/** Converts layout JSON into collision data plus the spawn/marker indexes. Throws on invalid data. */
export function compileLayout(data: RoomLayoutData): CompiledRoom {
  const errs = validateLayoutData(data);
  if (errs.length) throw new Error(`Invalid room layout:\n - ${errs.join('\n - ')}`);

  const hw = data.floor.width / 2;
  const hd = data.floor.depth / 2;
  const t = GameConfig.room.wallThickness;
  const doors: CompiledDoor[] = data.doors.map((d) => ({id: d.id, role: d.role, barrier: doorBarrier(d, hw, hd, t)}));

  const props = data.props.map(compileProp);
  const walls = [
    ...perimeter(hw, hd, t, data),
    ...(data.walls ?? []).map((w) => aabbFromCenter(w.cx, w.cz, w.width / 2, w.depth / 2)),
  ];
  const exits: CompiledExit[] = data.exitMarkers.map((e) => ({
    ...e,
    triggerId: exitTriggerId(e.id),
    area: aabbFromCenter(e.x, e.z, e.half, e.half),
  }));
  const triggers: TriggerDef[] = exits.map((e) => ({id: e.triggerId, area: e.area}));

  const enemySpawns = new Map<string, SpawnPointData[]>();
  for (const s of data.spawnPoints) {
    if (s.kind !== 'enemy' || !s.group) continue;
    const list = enemySpawns.get(s.group) ?? [];
    list.push(s);
    enemySpawns.set(s.group, list);
  }

  return {
    id: data.id,
    data,
    layout: {
      bounds: {minX: -hw, maxX: hw, minZ: -hd, maxZ: hd},
      walls,
      obstacles: props.map((p, i) => ({
        id: `${p.type}-${i}`,
        collider: p.collider,
        visual: {cx: p.x, cz: p.z, sx: p.sx, sy: p.sy, sz: p.sz, color: p.color},
      })),
      triggers,
    },
    props,
    doors,
    exits,
    playerSpawn: data.spawnPoints.find((s) => s.kind === 'player')!,
    enemySpawns,
    objectiveMarkers: data.objectiveMarkers,
  };
}
