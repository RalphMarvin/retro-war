import type {EnemyState} from '../EnemyState';
import type {EnemyWorld} from '../EnemyWorld';

const PROBE_ANGLES = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1];
const LOOKAHEAD = 0.9;

/** True when a body-wide corridor of length `dist` along (dx, dz) is free of blockers. */
function corridorClear(enemy: EnemyState, world: EnemyWorld, dx: number, dz: number, dist: number): boolean {
  const r = enemy.def.radius * 0.9;
  const px = -dz;
  const pz = dx;
  for (const side of [0, r, -r]) {
    if (world.raycast({x: enemy.x + px * side, z: enemy.z + pz * side}, dx, dz, dist)) return false;
  }
  return true;
}

/**
 * Moves along a desired direction, rotating it away from obstacles when the way is blocked.
 * Returns the fraction (0..1) of the intended distance actually travelled.
 */
export function steer(enemy: EnemyState, world: EnemyWorld, dirX: number, dirZ: number, speed: number, dt: number): number {
  const len = Math.hypot(dirX, dirZ);
  const step = speed * dt;
  if (len === 0 || step === 0) return 1;
  const ux = dirX / len;
  const uz = dirZ / len;
  const look = enemy.def.radius + LOOKAHEAD;

  let mx = ux;
  let mz = uz;
  for (const a of PROBE_ANGLES) {
    const angle = a * enemy.avoidSign;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const cx = ux * c - uz * s;
    const cz = ux * s + uz * c;
    if (corridorClear(enemy, world, cx, cz, look)) {
      mx = cx;
      mz = cz;
      break;
    }
  }

  const to = world.move({x: enemy.x, z: enemy.z}, mx * step, mz * step, enemy.def.radius);
  const moved = Math.hypot(to.x - enemy.x, to.z - enemy.z);
  enemy.x = to.x;
  enemy.z = to.z;
  return Math.min(moved / step, 1);
}
