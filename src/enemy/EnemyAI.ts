import {GameConfig} from '../core/GameConfig';
import {lockAim} from './behaviours/Attack';
import {charge} from './behaviours/Charge';
import {chase} from './behaviours/Chase';
import {sense} from './behaviours/Detection';
import {createBehaviour} from './behaviours/createBehaviour';
import type {EnemyBehaviour} from './behaviours/EnemyBehaviour';
import {reposition} from './behaviours/Reposition';
import type {Enemy} from './Enemy';
import {EnemyAIState} from './EnemyState';
import type {EnemyWorld} from './EnemyWorld';

export interface EnemyAIOptions {
  /** Called once per round when an attack's wind-up completes (bursts call it repeatedly). The caller resolves damage. */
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
  private readonly behaviour: EnemyBehaviour;

  constructor(
    private readonly enemy: Enemy,
    private readonly world: EnemyWorld,
    options: EnemyAIOptions,
  ) {
    this.onAttack = options.onAttack;
    this.behaviour = createBehaviour(enemy.def);
    this.tickInterval = 1 / (options.tickHz ?? GameConfig.enemy.aiTickHz);
  }

  update(dt: number): void {
    const e = this.enemy;
    const s = e.state;
    e.vitals.update(dt);

    if (!e.alive) {
      s.vulnerable = false;
      if (s.ai !== EnemyAIState.Dead) this.enter(EnemyAIState.Dead);
      return;
    }

    s.age += dt;
    s.stateTime += dt;
    this.behaviour.tick?.(e);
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
    const plan = s.plan;
    s.telegraph = plan.telegraphTime > 0 ? Math.min(1, s.stateTime / plan.telegraphTime) : 1;
    if (s.stateTime < plan.telegraphTime) return;
    // Rounds are paced from the end of the wind-up; the first lands as soon as the telegraph completes.
    while (s.shotsFired < plan.shots && s.stateTime >= plan.telegraphTime + s.shotsFired * plan.shotInterval) {
      s.shotsFired++;
      this.onAttack(this.enemy);
      if (!this.enemy.alive) return;
    }
    if (s.shotsFired >= plan.shots) this.enter(EnemyAIState.Recovering);
  }

  private recovering(): void {
    const s = this.enemy.state;
    if (s.stateTime < s.recoverFor) return;
    this.enter(this.world.getPlayer().alive ? EnemyAIState.Chasing : EnemyAIState.Idle);
  }

  private enter(next: EnemyAIState): void {
    const s = this.enemy.state;
    s.ai = next;
    s.stateTime = 0;
    s.telegraph = 0;
    s.vulnerable = false;
    if (next === EnemyAIState.Attacking) {
      s.plan = this.behaviour.beginAttack(this.enemy, s.senses.distance);
      s.shotsFired = 0;
      s.cooldown = this.behaviour.cooldown(this.enemy);
      lockAim(this.enemy, this.world.getPlayer());
    }
    if (next === EnemyAIState.Recovering) {
      const window = this.behaviour.vulnerableTime(this.enemy, s.plan);
      s.vulnerable = window > 0;
      s.recoverFor = s.vulnerable ? window : s.plan.recoverTime;
    }
    if (next === EnemyAIState.Chasing || next === EnemyAIState.Idle) s.unseenFor = 0;
  }

  private facePlayer(): void {
    const s = this.enemy.state;
    const p = this.world.getPlayer();
    s.facing = Math.atan2(p.x - s.x, p.z - s.z);
  }
}
