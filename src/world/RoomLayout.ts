import {GameConfig} from '../core/GameConfig';
import {type AABB, aabbFromCenter} from './collisionMath';

export interface ObstacleDef {
  id: string;
  /** Invisible collision shape; deliberately independent of the visual mesh. */
  collider: AABB;
  visual: {cx: number; cz: number; sx: number; sy: number; sz: number; color: number};
}

export interface TriggerDef {
  id: string;
  area: AABB;
}

export interface RoomLayout {
  /** Walkable floor area. */
  bounds: AABB;
  walls: AABB[];
  obstacles: ObstacleDef[];
  triggers: TriggerDef[];
}

function crate(id: string, cx: number, cz: number, size: number, color: number): ObstacleDef {
  const half = size / 2;
  return {
    id,
    collider: aabbFromCenter(cx, cz, half, half),
    visual: {cx, cz, sx: size, sy: size, sz: size, color},
  };
}

export function createTestRoom(): RoomLayout {
  const {width, depth, wallThickness: t} = GameConfig.room;
  const hw = width / 2;
  const hd = depth / 2;

  return {
    bounds: {minX: -hw, maxX: hw, minZ: -hd, maxZ: hd},
    walls: [
      {minX: -hw - t, maxX: hw + t, minZ: -hd - t, maxZ: -hd}, // north
      {minX: -hw - t, maxX: hw + t, minZ: hd, maxZ: hd + t}, // south
      {minX: -hw - t, maxX: -hw, minZ: -hd, maxZ: hd}, // west
      {minX: hw, maxX: hw + t, minZ: -hd, maxZ: hd}, // east
    ],
    obstacles: [
      crate('crate-a', -5, -2, 1.6, 0x8b5e34),
      crate('crate-b', -3.6, -2, 1.2, 0x9a6a3c),
      crate('crate-c', 5, 2.5, 2, 0x8b5e34),
      crate('pillar', 0, -1, 1.2, 0x64748b),
    ],
    triggers: [{id: 'test-zone', area: aabbFromCenter(7, -4, 1.5, 1.5)}],
  };
}
