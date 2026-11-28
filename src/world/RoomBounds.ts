import type {AABB} from './collisionMath';

export class RoomBounds {
  constructor(private current: AABB) {}

  get area(): AABB {
    return this.current;
  }

  setArea(area: AABB): void {
    this.current = area;
  }

  clampPoint(x: number, z: number, margin = 0): {x: number; z: number} {
    const a = this.area;
    return {
      x: Math.min(Math.max(x, a.minX + margin), a.maxX - margin),
      z: Math.min(Math.max(z, a.minZ + margin), a.maxZ - margin),
    };
  }

  /**
   * Clamps a view centre so a view of the given half extents stays inside the room.
   * When the view is larger than the room on an axis, it centres on that axis.
   */
  clampView(x: number, z: number, halfX: number, halfZ: number): {x: number; z: number} {
    const a = this.area;
    const clampAxis = (v: number, lo: number, hi: number, half: number) =>
      hi - lo <= half * 2 ? (lo + hi) / 2 : Math.min(Math.max(v, lo + half), hi - half);
    return {
      x: clampAxis(x, a.minX, a.maxX, halfX),
      z: clampAxis(z, a.minZ, a.maxZ, halfZ),
    };
  }
}
