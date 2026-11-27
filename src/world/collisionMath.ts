export interface Vec2 {
  x: number;
  z: number;
}

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Circle extends Vec2 {
  r: number;
}

export interface Contact {
  /** Unit normal pointing from the box towards the circle. */
  nx: number;
  nz: number;
  penetration: number;
}

export interface RayHit {
  distance: number;
  x: number;
  z: number;
}

export function aabbFromCenter(cx: number, cz: number, halfX: number, halfZ: number): AABB {
  return {minX: cx - halfX, maxX: cx + halfX, minZ: cz - halfZ, maxZ: cz + halfZ};
}

export function circleVsAabb(c: Circle, box: AABB): Contact | null {
  const px = Math.min(Math.max(c.x, box.minX), box.maxX);
  const pz = Math.min(Math.max(c.z, box.minZ), box.maxZ);
  const dx = c.x - px;
  const dz = c.z - pz;
  const distSq = dx * dx + dz * dz;

  if (distSq > 0) {
    if (distSq >= c.r * c.r) return null;
    const dist = Math.sqrt(distSq);
    return {nx: dx / dist, nz: dz / dist, penetration: c.r - dist};
  }

  // Centre is inside the box: push out through the nearest face.
  const left = c.x - box.minX;
  const right = box.maxX - c.x;
  const top = c.z - box.minZ;
  const bottom = box.maxZ - c.z;
  const min = Math.min(left, right, top, bottom);
  if (min === left) return {nx: -1, nz: 0, penetration: left + c.r};
  if (min === right) return {nx: 1, nz: 0, penetration: right + c.r};
  if (min === top) return {nx: 0, nz: -1, penetration: top + c.r};
  return {nx: 0, nz: 1, penetration: bottom + c.r};
}

/**
 * Moves a circle by `dx, dz` and pushes it out of every box, so motion slides along
 * surfaces. The move is substepped so fast movers cannot tunnel through thin walls.
 */
export function moveCircle(
  start: Vec2,
  dx: number,
  dz: number,
  radius: number,
  boxes: readonly AABB[],
): Vec2 {
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / (radius * 0.5)));
  const sx = dx / steps;
  const sz = dz / steps;
  let x = start.x;
  let z = start.z;

  for (let i = 0; i < steps; i++) {
    x += sx;
    z += sz;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const box of boxes) {
        const hit = circleVsAabb({x, z, r: radius}, box);
        if (hit) {
          x += hit.nx * hit.penetration;
          z += hit.nz * hit.penetration;
          moved = true;
        }
      }
      if (!moved) break;
    }
  }
  return {x, z};
}

/** Slab test. Returns the entry distance along the (unit) direction, or null. */
export function rayVsAabb(
  ox: number,
  oz: number,
  dirX: number,
  dirZ: number,
  box: AABB,
  maxDistance = Infinity,
): number | null {
  let tMin = 0;
  let tMax = maxDistance;

  const axes: [number, number, number, number][] = [
    [ox, dirX, box.minX, box.maxX],
    [oz, dirZ, box.minZ, box.maxZ],
  ];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-12) {
      if (o < lo || o > hi) return null;
      continue;
    }
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }
  return tMin;
}

export function pointInAabb(x: number, z: number, box: AABB): boolean {
  return x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
}
