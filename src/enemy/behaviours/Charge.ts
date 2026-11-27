import type {Enemy} from '../Enemy';
import type {EnemyWorld} from '../EnemyWorld';
import {steer} from './Steering';

/** Melee close-in: run straight at the player until inside `preferredDistance`. */
export function charge(enemy: Enemy, world: EnemyWorld, dt: number): void {
  const s = enemy.state;
  const p = world.getPlayer();
  const dx = p.x - s.x;
  const dz = p.z - s.z;
  if (Math.hypot(dx, dz) <= s.def.preferredDistance) return;
  const moved = steer(s, world, dx, dz, s.def.moveSpeed, dt);
  if (moved < 0.2) s.avoidSign = s.avoidSign === 1 ? -1 : 1;
}
