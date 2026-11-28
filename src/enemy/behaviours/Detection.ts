import type {Enemy} from '../Enemy';
import type {EnemyWorld} from '../EnemyWorld';

/** Detection = distance AND line of sight. Cheap distance check first, raycast only if close. */
export function sense(enemy: Enemy, world: EnemyWorld): void {
  const s = enemy.state;
  const p = world.getPlayer();
  const distance = Math.hypot(p.x - s.x, p.z - s.z);
  const radius = s.def.detectionRadius * (p.detectionMultiplier ?? 1);
  const lineOfSight = p.alive && distance <= radius * 1.5 && world.hasLineOfSight({x: s.x, z: s.z}, {x: p.x, z: p.z});
  s.senses = {
    distance,
    lineOfSight,
    detected: p.alive && lineOfSight && distance <= radius,
  };
}
