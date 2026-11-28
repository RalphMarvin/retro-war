import type {Enemy} from '../Enemy';
import type {BossPattern, BossSettings} from '../EnemyDefinition';
import type {AttackPlan} from '../EnemyState';
import type {EnemyBehaviour} from './EnemyBehaviour';

function settings(enemy: Enemy): BossSettings {
  const b = enemy.def.boss;
  if (!b) throw new Error(`Enemy "${enemy.def.id}" uses boss behaviour without a "boss" block`);
  return b;
}

/** Phase 2 starts once health falls to `phaseTwoAt` of max and never reverts. */
export function bossPhase(enemy: Enemy): number {
  const b = settings(enemy);
  return enemy.state.phase >= 2 || enemy.health / enemy.maxHealth <= b.phaseTwoAt ? 2 : 1;
}

/** Patterns usable now: unlocked for the phase and in range. Falls back to every unlocked pattern. */
export function eligiblePatterns(enemy: Enemy, playerDistance: number): BossPattern[] {
  const b = settings(enemy);
  const unlocked = b.patterns.filter((p) => (p.minPhase ?? 1) <= enemy.state.phase);
  const inRange = unlocked.filter((p) => playerDistance <= p.triggerRange);
  return inRange.length > 0 ? inRange : unlocked;
}

function toPlan(p: BossPattern): AttackPlan {
  return {
    id: p.id,
    kind: p.kind,
    major: p.major,
    telegraphTime: p.telegraphTime,
    damage: p.damage,
    recoverTime: p.recoverTime,
    shots: p.shots ?? 1,
    shotInterval: p.shotInterval ?? 0,
    spread: p.spread ?? 0,
    radius: p.radius,
    innerRadius: p.innerRadius ?? 0,
  };
}

/**
 * Rotates through its configured patterns (deterministic, so players can learn the order).
 * Major patterns end in a vulnerability window; phase 2 unlocks more patterns and shortens cooldowns.
 */
export const BossBehaviour: EnemyBehaviour = {
  tick(enemy) {
    enemy.state.phase = bossPhase(enemy);
  },
  beginAttack(enemy, playerDistance): AttackPlan {
    const options = eligiblePatterns(enemy, playerDistance);
    const pick = options[enemy.state.attackCount % options.length];
    enemy.state.attackCount++;
    return toPlan(pick);
  },
  cooldown(enemy) {
    const b = settings(enemy);
    return enemy.def.attackCooldown * (enemy.state.phase >= 2 ? b.phaseTwoCooldownScale : 1);
  },
  vulnerableTime: (enemy, plan) => (plan.major ? settings(enemy).vulnerableTime : 0),
};
