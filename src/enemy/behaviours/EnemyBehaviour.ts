import type {Enemy} from '../Enemy';
import {type AttackPlan, defaultPlan} from '../EnemyState';

/** Chooses what an enemy does when it starts an attack. The FSM in `EnemyAI` stays the same for every type. */
export interface EnemyBehaviour {
  /** Called every update while alive (phase tracking). */
  tick?(enemy: Enemy): void;
  /** Picks the attack for the state entry; may use player distance. */
  beginAttack(enemy: Enemy, playerDistance: number): AttackPlan;
  /** Seconds until the next attack may start, evaluated when an attack begins. */
  cooldown(enemy: Enemy): number;
  /** Length of the vulnerability window opened by `plan`, or 0. */
  vulnerableTime(enemy: Enemy, plan: AttackPlan): number;
}

export const DefaultBehaviour: EnemyBehaviour = {
  beginAttack: (enemy) => defaultPlan(enemy.def),
  cooldown: (enemy) => enemy.def.attackCooldown,
  vulnerableTime: () => 0,
};
