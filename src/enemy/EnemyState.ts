import type {AttackKind, EnemyDefinition} from './EnemyDefinition';

export enum EnemyAIState {
  Idle = 'idle',
  Detecting = 'detecting',
  Chasing = 'chasing',
  Repositioning = 'repositioning',
  Attacking = 'attacking',
  Recovering = 'recovering',
  Dead = 'dead',
}

/** What the enemy currently perceives; refreshed at the throttled AI rate. */
export interface Senses {
  distance: number;
  lineOfSight: boolean;
  /** Player is within detection radius and visible. */
  detected: boolean;
}

/** The attack currently (or most recently) being performed. Chosen by the enemy's behaviour. */
export interface AttackPlan {
  id: string;
  kind: AttackKind;
  /** Major attacks are the telegraphed set pieces; for bosses they open a vulnerability window. */
  major: boolean;
  telegraphTime: number;
  damage: number;
  recoverTime: number;
  shots: number;
  shotInterval: number;
  spread: number;
  /** Shot: tracer range. Melee: reach. Slam: disc radius. Shockwave: outer radius. */
  radius: number;
  /** Shockwave safe radius. */
  innerRadius: number;
}

/** Mutable runtime data for one enemy. Pure data, shared by AI, view and session. */
export class EnemyState {
  ai = EnemyAIState.Idle;
  /** Seconds in the current AI state. */
  stateTime = 0;
  /** Seconds until the next attack may start. */
  cooldown = 0;
  /** Seconds since the player was last seen. */
  unseenFor = 0;
  /** Heading in radians (atan2(x, z)), same convention as the player's yaw. */
  facing = 0;
  /** Which way to slide around obstacles / strafe: +1 or -1. */
  avoidSign: 1 | -1 = 1;
  senses: Senses = {distance: Infinity, lineOfSight: false, detected: false};
  /** Time left on the throttled sensing timer. */
  senseTimer = 0;
  /** Unit aim direction locked at the start of an attack wind-up. */
  aimX = 0;
  aimZ = 1;
  /** 0..1 progress through the attack wind-up (for the telegraph visual). */
  telegraph = 0;
  /** Seconds since spawn. */
  age = 0;
  plan: AttackPlan;
  /** Rounds already fired in the current attack. */
  shotsFired = 0;
  /** Ground point locked at wind-up start (slam target). */
  targetX = 0;
  targetZ = 0;
  /** Recovery duration for the current attack. */
  recoverFor = 0;
  /** True during a boss vulnerability window. */
  vulnerable = false;
  /** Boss phase, 1-based. */
  phase = 1;
  /** Attacks started so far; drives deterministic pattern rotation. */
  attackCount = 0;

  constructor(
    readonly def: EnemyDefinition,
    public x: number,
    public z: number,
  ) {
    this.plan = defaultPlan(def);
  }
}

export function defaultPlan(def: EnemyDefinition): AttackPlan {
  const melee = def.style === 'melee';
  return {
    id: 'basic',
    kind: melee ? 'melee' : 'shot',
    major: false,
    telegraphTime: def.telegraphTime,
    damage: def.damage,
    recoverTime: def.recoverTime,
    shots: 1,
    shotInterval: 0,
    spread: def.spread,
    radius: melee ? def.attackRange : def.attackRange * 1.5,
    innerRadius: 0,
  };
}
