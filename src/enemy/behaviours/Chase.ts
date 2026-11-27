import type {Enemy} from '../Enemy';
import type {EnemyWorld} from '../EnemyWorld';
import {steer} from './Steering';

/** Close on the player's last known position at full speed. Used when out of range or sight. */
export function chase(enemy: Enemy, world: EnemyWorld, dt: number): void {
  const s = enemy.state;
  const p = world.getPlayer();
  const moved = steer(s, world, p.x - s.x, p.z - s.z, s.def.moveSpeed, dt);
  if (moved < 0.2) s.avoidSign = s.avoidSign === 1 ? -1 : 1;
}
