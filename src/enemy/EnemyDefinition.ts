export type EnemyStyle = 'ranged' | 'melee';
export type BehaviourId = 'default' | 'heavy' | 'boss';
/** How an attack is delivered: aimed shots, a reach check, a ground disc at the locked target, or a ring around the enemy. */
export type AttackKind = 'shot' | 'melee' | 'slam' | 'shockwave';

/** Heavy gunner tuning: a burst per attack that grows while the player leaves it unchecked. */
export interface HeavySettings {
  burstCount: number;
  /** Seconds between rounds in a burst. */
  burstInterval: number;
  /** Seconds without taking damage before each extra round is added. */
  escalateEvery: number;
  maxExtraRounds: number;
  /** Cooldown multiplier at full escalation, 0..1. */
  minCooldownScale: number;
}

/** One boss attack pattern. Major patterns open a vulnerability window afterwards. */
export interface BossPattern {
  id: string;
  kind: Exclude<AttackKind, 'melee'>;
  major: boolean;
  telegraphTime: number;
  damage: number;
  /** Max player distance at which this pattern may be chosen. */
  triggerRange: number;
  /** Shots: tracer range. Slam: disc radius. Shockwave: outer radius. */
  radius: number;
  /** Shockwave only: the safe zone hugging the boss. */
  innerRadius?: number;
  shots?: number;
  shotInterval?: number;
  spread?: number;
  /** Recovery time after a non-major pattern. */
  recoverTime: number;
  /** Earliest boss phase (1-based) that may use this pattern. */
  minPhase?: number;
}

export interface BossSettings {
  /** Length of the vulnerability window after a major pattern. */
  vulnerableTime: number;
  /** Armor while vulnerable (normally lower than `armor`). */
  vulnerableArmor: number;
  /** Health fraction at or below which phase 2 starts. */
  phaseTwoAt: number;
  /** Cooldown multiplier in phase 2. */
  phaseTwoCooldownScale: number;
  patterns: BossPattern[];
}

/** Static enemy data. Only health is spec-sourced (illustrative); the rest are placeholders. */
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
  /** Attack logic. Omitted = the generic ranged/melee behaviour. */
  behaviour?: BehaviourId;
  heavy?: HeavySettings;
  boss?: BossSettings;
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
  if (d.behaviour !== undefined && !['default', 'heavy', 'boss'].includes(d.behaviour)) fail('behaviour must be default, heavy or boss');
  if (d.behaviour === 'heavy') validateHeavy(d, fail);
  if (d.behaviour === 'boss') validateBoss(d, fail);
}

function validateHeavy(d: EnemyDefinition, fail: (m: string) => never): void {
  const h = d.heavy;
  if (!h) return fail('heavy behaviour needs a "heavy" block');
  if (!Number.isInteger(h.burstCount) || h.burstCount < 1) fail('heavy.burstCount must be a positive integer');
  if (!(h.burstInterval >= 0)) fail('heavy.burstInterval must be >= 0');
  if (!(h.escalateEvery > 0)) fail('heavy.escalateEvery must be > 0');
  if (!Number.isInteger(h.maxExtraRounds) || h.maxExtraRounds < 0) fail('heavy.maxExtraRounds must be an integer >= 0');
  if (!(h.minCooldownScale > 0 && h.minCooldownScale <= 1)) fail('heavy.minCooldownScale must be within (0, 1]');
}

function validateBoss(d: EnemyDefinition, fail: (m: string) => never): void {
  const b = d.boss;
  if (!b) return fail('boss behaviour needs a "boss" block');
  if (!(b.vulnerableTime > 0)) fail('boss.vulnerableTime must be > 0');
  if (!(b.vulnerableArmor >= 0 && b.vulnerableArmor <= d.armor)) fail('boss.vulnerableArmor must be within 0..armor');
  if (!(b.phaseTwoAt > 0 && b.phaseTwoAt < 1)) fail('boss.phaseTwoAt must be within (0, 1)');
  if (!(b.phaseTwoCooldownScale > 0 && b.phaseTwoCooldownScale <= 1)) fail('boss.phaseTwoCooldownScale must be within (0, 1]');
  if (!Array.isArray(b.patterns) || b.patterns.length === 0) return fail('boss.patterns must be a non-empty array');
  const ids = new Set<string>();
  for (const p of b.patterns) {
    const at = `boss pattern "${p.id}"`;
    if (!p.id || ids.has(p.id)) fail(`${at}: id missing or duplicate`);
    ids.add(p.id);
    if (!['shot', 'slam', 'shockwave'].includes(p.kind)) fail(`${at}: kind must be shot, slam or shockwave`);
    if (!(p.telegraphTime > 0)) fail(`${at}: telegraphTime must be > 0 so the player can react`);
    if (!(p.damage > 0) || !(p.radius > 0) || !(p.triggerRange > 0)) fail(`${at}: damage, radius and triggerRange must be > 0`);
    if (!(p.recoverTime >= 0)) fail(`${at}: recoverTime must be >= 0`);
    if (p.kind === 'shot' && !(Number.isInteger(p.shots) && (p.shots as number) > 0)) fail(`${at}: shots must be a positive integer`);
    if (p.kind === 'shockwave' && !((p.innerRadius ?? 0) >= 0 && (p.innerRadius ?? 0) < p.radius)) fail(`${at}: innerRadius must be within 0..radius`);
  }
  if (!b.patterns.some((p) => (p.minPhase ?? 1) <= 1)) fail('boss needs at least one phase-1 pattern');
  if (!b.patterns.some((p) => p.major)) fail('boss needs at least one major pattern (it opens the vulnerability window)');
}
