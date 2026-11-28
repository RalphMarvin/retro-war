import type {Rng} from '../../combat/Damage';
import {castRay} from '../../combat/HitDetection';
import type {ShotRay} from '../../core/GameEvents';
import type {AABB} from '../../world/collisionMath';
import type {Enemy} from '../Enemy';
import type {PlayerTarget} from '../EnemyWorld';

export interface AttackResult {
  hit: boolean;
  damage: number;
  /** Tracer for ranged attacks; empty for melee. */
  rays: ShotRay[];
}

/** Melee reach beyond `attackRange`, so a lunge isn't wasted by a pixel. */
export const MELEE_FORGIVENESS = 0.2;

/** Locks the aim direction at wind-up start so moving during the telegraph dodges the shot. */
export function lockAim(enemy: Enemy, player: PlayerTarget): void {
  const s = enemy.state;
  const dx = player.x - s.x;
  const dz = player.z - s.z;
  const len = Math.hypot(dx, dz) || 1;
  s.aimX = dx / len;
  s.aimZ = dz / len;
  s.targetX = player.x;
  s.targetZ = player.z;
}

/** Resolves one round of the current attack plan when its wind-up completes. */
export function resolveAttack(enemy: Enemy, player: PlayerTarget, walls: readonly AABB[], rng: Rng): AttackResult {
  const s = enemy.state;
  const plan = s.plan;
  if (!player.alive) return {hit: false, damage: 0, rays: []};
  const areaHit = (hit: boolean): AttackResult => ({hit, damage: hit ? plan.damage : 0, rays: []});

  switch (plan.kind) {
    case 'melee':
      return areaHit(Math.hypot(player.x - s.x, player.z - s.z) <= plan.radius + MELEE_FORGIVENESS);
    case 'slam':
      // Hits the ground point locked at wind-up start, so moving away during the telegraph dodges it.
      return areaHit(Math.hypot(player.x - s.targetX, player.z - s.targetZ) <= plan.radius + player.radius);
    case 'shockwave': {
      const dist = Math.hypot(player.x - s.x, player.z - s.z);
      return areaHit(dist <= plan.radius + player.radius && dist >= plan.innerRadius);
    }
    case 'shot': {
      const base = Math.atan2(s.aimX, s.aimZ);
      const a = base + (rng() * 2 - 1) * ((plan.spread * Math.PI) / 180);
      const dirX = Math.sin(a);
      const dirZ = Math.cos(a);
      const result = castRay(s.x, s.z, dirX, dirZ, plan.radius, [{id: 'player', x: player.x, z: player.z, radius: player.radius}], walls);
      const hit = result.kind === 'actor';
      return {hit, damage: hit ? plan.damage : 0, rays: [{endX: result.x, endZ: result.z, hit: result.kind}]};
    }
  }
}
