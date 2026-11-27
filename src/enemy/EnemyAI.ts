import {GameConfig} from '../core/GameConfig';
import {lockAim} from './behaviours/Attack';
import {charge} from './behaviours/Charge';
import {chase} from './behaviours/Chase';
import {sense} from './behaviours/Detection';
import {reposition} from './behaviours/Reposition';
import type {Enemy} from './Enemy';
import {EnemyAIState} from './EnemyState';
import type {EnemyWorld} from './EnemyWorld';

export interface EnemyAIOptions {
  /** Called once when an attack's wind-up completes. The caller resolves damage. */
  onAttack: (enemy: Enemy) => void;
  /** Sensing rate. Timers and movement still run every fixed step. */
  tickHz?: number;
}

/**
 * Finite state machine: idle → detecting → chasing ⇄ attacking → recovering → chasing, and any → dead.
 * Perception (distance + line of sight) is throttled; timers and movement run every step.
 */
export class EnemyAI {
  private readonly tickInterval: number;
  private readonly onAttack: (enemy: Enemy) => void;

  constructor(
    private readonly enemy: Enemy,
    private readonly world: EnemyWorld,
    options: EnemyAIOptions,
  ) {
    this.onAttack = options.onAttack;
    this.tickInterval = 1 / (options.tickHz ?? GameConfig.enemy.aiTickHz);
  }

  update(dt: number): void {
    const e = this.enemy;
    const s = e.state;
    e.vitals.update(dt);

    if (!e.alive) {
      if (s.ai !== EnemyAIState.Dead) this.enter(EnemyAIState.Dead);
      return;
    }

    s.stateTime += dt;
    s.cooldown = Math.max(0, s.cooldown - dt);

    s.senseTimer -= dt;
    if (s.senseTimer <= 0) {
      s.senseTimer = this.tickInterval;
      sense(e, this.world);
    }
    s.unseenFor = s.senses.lineOfSight ? 0 : s.unseenFor + dt;

    switch (s.ai) {
      case EnemyAIState.Idle:
        return this.idle();
      case EnemyAIState.Detecting:
        return this.detecting();
      case EnemyAIState.Chasing:
      case EnemyAIState.Repositioning:
        return this.pursuing(dt);
      case EnemyAIState.Attacking:
        return this.attacking();
      case EnemyAIState.Recovering:
        return this.recovering();
    }
  }

  private idle(): void {
    const s = this.enemy.state;
    if (s.senses.detected) this.enter(EnemyAIState.Detecting);
    else if (this.enemy.vitals.sinceHit <= s.stateTime && this.world.getPlayer().alive) this.enter(EnemyAIState.Chasing);
  }

  private detecting(): void {
    const s = this.enemy.state;
    this.facePlayer();
    if (!s.senses.detected) this.enter(EnemyAIState.Idle);
    else if (s.stateTime >= s.def.reactionTime) this.enter(EnemyAIState.Chasing);
  }

  /** Chasing (closing in / hunting) and Repositioning (ranged spacing under sight) share one body. */
  private pursuing(dt: number): void {
    const e = this.enemy;
    const s = e.state;
    if (!this.world.getPlayer().alive || s.unseenFor > s.def.memoryTime) return this.enter(EnemyAIState.Idle);

    if (s.senses.lineOfSight && s.senses.distance <= s.def.attackRange && s.cooldown === 0) {
      return this.enter(EnemyAIState.Attacking);
    }
    this.facePlayer();
    const spacing = s.def.style === 'ranged' && s.senses.lineOfSight;
    if (spacing && s.ai === EnemyAIState.Chasing) s.ai = EnemyAIState.Repositioning;
    else if (!spacing && s.ai === EnemyAIState.Repositioning) s.ai = EnemyAIState.Chasing;
    if (s.def.style === 'melee') charge(e, this.world, dt);
    else if (spacing) reposition(e, this.world, dt);
    else chase(e, this.world, dt);
  }

  private attacking(): void {
    const s = this.enemy.state;
    s.telegraph = s.def.telegraphTime > 0 ? Math.min(1, s.stateTime / s.def.telegraphTime) : 1;
    if (s.stateTime < s.def.telegraphTime) return;
    this.onAttack(this.enemy);
    this.enter(EnemyAIState.Recovering);
  }

  private recovering(): void {
    const s = this.enemy.state;
    if (s.stateTime < s.def.recoverTime) return;
    this.enter(this.world.getPlayer().alive ? EnemyAIState.Chasing : EnemyAIState.Idle);
  }

  private enter(next: EnemyAIState): void {
    const s = this.enemy.state;
    s.ai = next;
    s.stateTime = 0;
    s.telegraph = 0;
    if (next === EnemyAIState.Attacking) {
      s.cooldown = s.def.attackCooldown;
      lockAim(this.enemy, this.world.getPlayer());
    }
    if (next === EnemyAIState.Chasing || next === EnemyAIState.Idle) s.unseenFor = 0;
  }

  private facePlayer(): void {
    const s = this.enemy.state;
    const p = this.world.getPlayer();
    s.facing = Math.atan2(p.x - s.x, p.z - s.z);
  }
}
