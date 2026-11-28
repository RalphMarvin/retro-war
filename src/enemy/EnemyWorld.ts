import type {RayHit, Vec2} from '../world/collisionMath';

export interface PlayerTarget {
  x: number;
  z: number;
  radius: number;
  alive: boolean;
  /** Scales enemy detection range; <1 while the player is invisible. Defaults to 1. */
  detectionMultiplier?: number;
}

/** Everything enemy AI needs from the world. `CollisionWorld` covers the spatial half. */
export interface EnemyWorld {
  getPlayer(): PlayerTarget;
  hasLineOfSight(a: Vec2, b: Vec2): boolean;
  move(from: Vec2, dx: number, dz: number, radius: number): Vec2;
  raycast(origin: Vec2, dirX: number, dirZ: number, maxDistance: number): RayHit | null;
}
