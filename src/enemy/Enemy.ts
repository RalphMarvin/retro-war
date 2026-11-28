import type {Combatant} from '../combat/CombatService';
import type {EnemyDefinition} from './EnemyDefinition';
import {EnemyHealth} from './EnemyHealth';
import {EnemyAIState, EnemyState} from './EnemyState';

/** One enemy: data (`state`), vitals and a `Combatant` face for shots. No rendering, no AI logic. */
export class Enemy implements Combatant {
  readonly state: EnemyState;
  readonly vitals: EnemyHealth;

  constructor(
    readonly id: string,
    readonly def: EnemyDefinition,
    x: number,
    z: number,
    readonly isBoss = false,
  ) {
    this.state = new EnemyState(def, x, z);
    this.vitals = new EnemyHealth(def.maxHealth, def.armor);
  }

  get x(): number {
    return this.state.x;
  }

  get z(): number {
    return this.state.z;
  }

  get radius(): number {
    return this.def.radius;
  }

  get health(): number {
    return this.vitals.health;
  }

  get maxHealth(): number {
    return this.vitals.maxHealth;
  }

  /** Drops to `boss.vulnerableArmor` during a vulnerability window. */
  get armor(): number {
    return this.state.vulnerable ? (this.def.boss?.vulnerableArmor ?? 0) : this.vitals.armor;
  }

  get alive(): boolean {
    return this.vitals.alive;
  }

  get typeId(): string {
    return this.def.id;
  }

  get position(): {x: number; z: number} {
    return {x: this.state.x, z: this.state.z};
  }

  get aiState(): EnemyAIState {
    return this.state.ai;
  }

  get attacking(): boolean {
    return this.state.ai === 'attacking';
  }

  applyDamage(amount: number): void {
    this.vitals.applyDamage(amount);
  }
}
