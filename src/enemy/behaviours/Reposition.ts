import type {Enemy} from '../Enemy';
import type {EnemyWorld} from '../EnemyWorld';
import {steer} from './Steering';

const BACK_OFF_BELOW = 0.75;
const STRAFE_SPEED = 0.45;

/** Ranged spacing: back off when too close, close in when too far, otherwise strafe. */
export function reposition(enemy: Enemy, world: EnemyWorld, dt: number): void {
  const s = enemy.state;
  const p = world.getPlayer();
  const dx = p.x - s.x;
  const dz = p.z - s.z;
  const dist = Math.hypot(dx, dz);
  const pref = s.def.preferredDistance;
  const speed = s.def.moveSpeed;

  let moved: number;
  if (!s.senses.lineOfSight || dist > pref) {
    moved = steer(s, world, dx, dz, speed, dt);
  } else if (dist < pref * BACK_OFF_BELOW) {
    moved = steer(s, world, -dx, -dz, speed, dt);
  } else {
    moved = steer(s, world, -dz * s.avoidSign, dx * s.avoidSign, speed * STRAFE_SPEED, dt);
  }
  if (moved < 0.2) s.avoidSign = s.avoidSign === 1 ? -1 : 1;
}
