import type {CritSettings} from './WeaponDefinition';

/** Placeholder tuning (§6.2 numbers not yet confirmed). */
export const DamageConfig = {
  /** Beyond `effectiveRange`, damage falls linearly to zero at range × this factor. */
  maxRangeFactor: 2,
} as const;

export type Rng = () => number;

/** Small seedable PRNG so combat maths is deterministic in tests. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Furthest distance a shot from this weapon can travel. */
export function maxShotDistance(effectiveRange: number): number {
  return effectiveRange * DamageConfig.maxRangeFactor;
}

/** 1 inside effective range, then linear down to 0 at `maxShotDistance`. */
export function rangeFalloff(distance: number, effectiveRange: number): number {
  if (distance <= effectiveRange) return 1;
  const max = maxShotDistance(effectiveRange);
  if (distance >= max) return 0;
  return 1 - (distance - effectiveRange) / (max - effectiveRange);
}

export interface DamageInput {
  baseDamage: number;
  /** Situational multiplier (range falloff, buffs). */
  multiplier?: number;
  crit?: CritSettings;
  /** Fraction of damage absorbed, 0..1. */
  armor?: number;
  rng?: Rng;
}

export interface DamageResult {
  amount: number;
  critical: boolean;
}

/** finalDamage = base × multiplier × (critical ? critMultiplier : 1) × (1 − armor). */
export function computeDamage(input: DamageInput): DamageResult {
  const {baseDamage, multiplier = 1, crit, armor = 0, rng = Math.random} = input;
  const critical = !!crit && crit.chance > 0 && rng() < crit.chance;
  const raw = baseDamage * multiplier * (critical ? crit!.multiplier : 1);
  const absorbed = Math.min(Math.max(armor, 0), 1);
  return {amount: Math.max(0, raw * (1 - absorbed)), critical};
}
