export type EnemyStyle = 'ranged' | 'melee';

/** Static enemy data (spec §7, §25). Only health is spec-sourced (illustrative); the rest are placeholders. */
export interface EnemyDefinition {
  id: string;
  displayName: string;
  /** Ranged enemies hold `preferredDistance`; melee enemies charge in. */
  style: EnemyStyle;
  maxHealth: number;
  /** Fraction of damage absorbed, 0..1. */
  armor: number;
  radius: number;
  /** World units / second. */
  moveSpeed: number;
  detectionRadius: number;
  attackRange: number;
  preferredDistance: number;
  /** Seconds between attack starts. */
  attackCooldown: number;
  /** Seconds of visible wind-up before damage lands. */
  telegraphTime: number;
  /** Seconds spent vulnerable after an attack. */
  recoverTime: number;
  /** Seconds between spotting the player and reacting. */
  reactionTime: number;
  /** Seconds the enemy keeps hunting after losing sight. */
  memoryTime: number;
  damage: number;
  /** Ranged cone half-angle in degrees. */
  spread: number;
}

export function validateEnemy(d: EnemyDefinition): void {
  const fail = (msg: string): never => {
    throw new Error(`Enemy "${d.id}": ${msg}`);
  };
  if (!d.id) throw new Error('Enemy definition missing id');
  if (d.style !== 'ranged' && d.style !== 'melee') fail('style must be ranged or melee');
  const positive: (keyof EnemyDefinition)[] = ['maxHealth', 'radius', 'moveSpeed', 'detectionRadius', 'attackRange', 'attackCooldown', 'damage'];
  for (const k of positive) if (!(typeof d[k] === 'number' && (d[k] as number) > 0)) fail(`${k} must be > 0`);
  const nonNegative: (keyof EnemyDefinition)[] = ['preferredDistance', 'telegraphTime', 'recoverTime', 'reactionTime', 'memoryTime', 'spread'];
  for (const k of nonNegative) if (!(typeof d[k] === 'number' && (d[k] as number) >= 0)) fail(`${k} must be >= 0`);
  if (d.armor < 0 || d.armor > 1) fail('armor must be within 0..1');
  if (d.attackRange > d.detectionRadius) fail('attackRange must not exceed detectionRadius');
}
