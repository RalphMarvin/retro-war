import {
  type AABB,
  type Circle,
  type RayHit,
  type Vec2,
  circleVsAabb,
  moveCircle,
  rayVsAabb,
} from './collisionMath';
import type {RoomLayout} from './RoomLayout';

export interface TriggerEvents {
  entered: string[];
  exited: string[];
}

export class CollisionWorld {
  private readonly blockers: AABB[];
  private readonly triggers: {id: string; area: AABB}[];
  private inside = new Set<string>();

  constructor(layout: RoomLayout) {
    this.blockers = [...layout.walls, ...layout.obstacles.map((o) => o.collider)];
    this.triggers = layout.triggers.map((t) => ({id: t.id, area: t.area}));
  }

  /** Solid boxes bullets cannot pass through. */
  get blockerBoxes(): readonly AABB[] {
    return this.blockers;
  }

  move(from: Vec2, dx: number, dz: number, radius: number): Vec2 {
    return moveCircle(from, dx, dz, radius, this.blockers);
  }

  overlapsBlocker(c: Circle): boolean {
    return this.blockers.some((b) => circleVsAabb(c, b) !== null);
  }

  /** Reports triggers entered/exited since the previous call for this circle. */
  updateTriggers(c: Circle): TriggerEvents {
    const now = new Set<string>();
    for (const t of this.triggers) {
      if (circleVsAabb(c, t.area)) now.add(t.id);
    }
    const entered = [...now].filter((id) => !this.inside.has(id));
    const exited = [...this.inside].filter((id) => !now.has(id));
    this.inside = now;
    return {entered, exited};
  }

  raycast(origin: Vec2, dirX: number, dirZ: number, maxDistance: number): RayHit | null {
    const len = Math.hypot(dirX, dirZ);
    if (len === 0) return null;
    const ux = dirX / len;
    const uz = dirZ / len;
    let best: number | null = null;
    for (const b of this.blockers) {
      const t = rayVsAabb(origin.x, origin.z, ux, uz, b, maxDistance);
      if (t !== null && (best === null || t < best)) best = t;
    }
    return best === null ? null : {distance: best, x: origin.x + ux * best, z: origin.z + uz * best};
  }

  hasLineOfSight(a: Vec2, b: Vec2): boolean {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist === 0) return true;
    // Stop slightly short so a target hugging a wall is still visible.
    return this.raycast(a, dx, dz, dist - 1e-4) === null;
  }
}
