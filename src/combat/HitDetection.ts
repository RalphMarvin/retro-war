import {type AABB, rayVsAabb} from '../world/collisionMath';
import type {Rng} from './Damage';

export interface ActorCircle {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface RayResult {
  kind: 'none' | 'wall' | 'actor';
  /** Distance travelled; equals `maxDistance` when nothing was hit. */
  distance: number;
  x: number;
  z: number;
  targetId?: string;
}

/** Entry distance of a ray (unit direction) into a circle; 0 if the origin is inside. */
export function rayVsCircle(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  cx: number,
  cz: number,
  r: number,
  maxDistance = Infinity,
): number | null {
  const mx = cx - ox;
  const mz = cz - oz;
  const along = mx * dx + mz * dz;
  const distSq = mx * mx + mz * mz;
  const c = distSq - r * r;
  if (c <= 0) return 0;
  if (along < 0) return null;
  const perpSq = distSq - along * along;
  if (perpSq > r * r) return null;
  const t = along - Math.sqrt(r * r - perpSq);
  return t <= maxDistance ? t : null;
}

/** Pure ray test: nearest of walls and actor circles. Direction need not be normalised. */
export function castRay(
  ox: number,
  oz: number,
  dirX: number,
  dirZ: number,
  maxDistance: number,
  actors: readonly ActorCircle[],
  walls: readonly AABB[],
): RayResult {
  const len = Math.hypot(dirX, dirZ);
  if (len === 0) return {kind: 'none', distance: 0, x: ox, z: oz};
  const ux = dirX / len;
  const uz = dirZ / len;

  let wallT = maxDistance;
  let wallHit = false;
  for (const w of walls) {
    const t = rayVsAabb(ox, oz, ux, uz, w, wallT);
    if (t !== null && t <= wallT) {
      wallT = t;
      wallHit = true;
    }
  }

  let actorT = wallT;
  let actorId: string | undefined;
  for (const a of actors) {
    const t = rayVsCircle(ox, oz, ux, uz, a.x, a.z, a.radius, actorT);
    if (t !== null && t < actorT) {
      actorT = t;
      actorId = a.id;
    }
  }

  if (actorId !== undefined) {
    return {kind: 'actor', distance: actorT, x: ox + ux * actorT, z: oz + uz * actorT, targetId: actorId};
  }
  return {kind: wallHit ? 'wall' : 'none', distance: wallT, x: ox + ux * wallT, z: oz + uz * wallT};
}

/**
 * Aim-relative ray directions within a cone of half-angle `spreadDeg`.
 * The cone is split into equal bins with one jittered ray per bin so multi-ray
 * weapons cover the whole cone evenly; a single ray is uniformly random.
 */
export function spreadDirections(
  aimX: number,
  aimZ: number,
  count: number,
  spreadDeg: number,
  rng: Rng,
): {x: number; z: number}[] {
  const len = Math.hypot(aimX, aimZ);
  if (len === 0) return [];
  const base = Math.atan2(aimX, aimZ);
  const half = (spreadDeg * Math.PI) / 180;
  const out: {x: number; z: number}[] = [];
  for (let i = 0; i < count; i++) {
    const lo = -half + (2 * half * i) / count;
    const offset = lo + (2 * half * rng()) / count;
    const a = base + offset;
    out.push({x: Math.sin(a), z: Math.cos(a)});
  }
  return out;
}
