import type {Enemy} from '../Enemy';
import type {HeavySettings} from '../EnemyDefinition';
import {type AttackPlan, defaultPlan} from '../EnemyState';
import type {EnemyBehaviour} from './EnemyBehaviour';

/** Seconds a heavy has gone without taking damage (or since spawn, if never hit). */
export function uncheckedFor(enemy: Enemy): number {
  return Math.min(enemy.vitals.sinceHit, enemy.state.age);
}

function settings(enemy: Enemy): HeavySettings {
  const h = enemy.def.heavy;
  if (!h) throw new Error(`Enemy "${enemy.def.id}" uses heavy behaviour without a "heavy" block`);
  return h;
}

/** Extra rounds earned by being left alone, capped by `maxExtraRounds`. */
export function extraRounds(enemy: Enemy): number {
  const h = settings(enemy);
  return Math.min(h.maxExtraRounds, Math.floor(uncheckedFor(enemy) / h.escalateEvery));
}

/** 0..1 how far the heavy has escalated. */
function escalation(enemy: Enemy): number {
  const h = settings(enemy);
  return h.maxExtraRounds === 0 ? 0 : extraRounds(enemy) / h.maxExtraRounds;
}

/**
 * Slow, tanky suppressor: one long telegraph, then a burst of heavy rounds, then a long cooldown.
 * Left unchecked it fires longer bursts with a shorter cooldown; taking damage resets that.
 */
export const HeavyBehaviour: EnemyBehaviour = {
  beginAttack(enemy): AttackPlan {
    const h = settings(enemy);
    return {...defaultPlan(enemy.def), id: 'heavy_burst', major: true, shots: h.burstCount + extraRounds(enemy), shotInterval: h.burstInterval};
  },
  cooldown(enemy) {
    const h = settings(enemy);
    return enemy.def.attackCooldown * (1 - escalation(enemy) * (1 - h.minCooldownScale));
  },
  vulnerableTime: () => 0,
};
