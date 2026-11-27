import type {Enemy} from '../Enemy';
import type {EnemyWorld} from '../EnemyWorld';

/** Detection = distance AND line of sight. Cheap distance check first, raycast only if close. */
export function sense(enemy: Enemy, world: EnemyWorld): void {
  const s = enemy.state;
  const p = world.getPlayer();
  const distance = Math.hypot(p.x - s.x, p.z - s.z);
  const lineOfSight = p.alive && distance <= s.def.detectionRadius * 1.5 && world.hasLineOfSight({x: s.x, z: s.z}, {x: p.x, z: p.z});
  s.senses = {
    distance,
    lineOfSight,
    detected: p.alive && lineOfSight && distance <= s.def.detectionRadius,
  };
}
