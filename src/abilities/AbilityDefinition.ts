import abilitiesJson from './abilities.json';

export interface AbilityEffect {
  /** Scales enemy detection radius while active (<1 = harder to spot). */
  detectionMultiplier?: number;
  /** Scales damage the player takes while active (<1 = protected). */
  damageTakenMultiplier?: number;
}

export interface AbilityDefinition {
  id: string;
  name: string;
  /** Seconds the effect lasts. */
  duration: number;
  /** Seconds from activation until it can be used again. */
  cooldown: number;
  unlockLevel: number;
  effect: AbilityEffect;
}

export interface AbilityConfig {
  abilities: readonly AbilityDefinition[];
  /** Player level at which each ability slot opens. */
  slotUnlockLevels: readonly number[];
  /** Level-9 "ability improvement" (§4.3); its exact effect is unspecified, modelled as shorter cooldowns. */
  improvement: {level: number; cooldownMultiplier: number};
}

export function validateAbilityConfig(c: AbilityConfig): void {
  for (const a of c.abilities) {
    const bad = (msg: string): never => {
      throw new Error(`Invalid ability "${a.id}": ${msg}`);
    };
    if (!a.id) throw new Error('Ability missing id');
    if (!(a.duration > 0)) bad('duration must be > 0');
    if (!(a.cooldown >= a.duration)) bad('cooldown must be >= duration');
    if (!Number.isInteger(a.unlockLevel) || a.unlockLevel < 1) bad('unlockLevel must be a positive integer');
    const e = a.effect;
    if (e.detectionMultiplier !== undefined && !(e.detectionMultiplier >= 0 && e.detectionMultiplier <= 1)) bad('detectionMultiplier must be within 0..1');
    if (e.damageTakenMultiplier !== undefined && !(e.damageTakenMultiplier >= 0 && e.damageTakenMultiplier <= 1)) bad('damageTakenMultiplier must be within 0..1');
  }
  if (c.slotUnlockLevels.length < 1) throw new Error('At least one ability slot is required');
  if (!(c.improvement.cooldownMultiplier > 0 && c.improvement.cooldownMultiplier <= 1)) throw new Error('improvement.cooldownMultiplier must be within (0, 1]');
}

export const ABILITY_CONFIG: AbilityConfig = abilitiesJson as AbilityConfig;
validateAbilityConfig(ABILITY_CONFIG);

export function getAbility(id: string, config: AbilityConfig = ABILITY_CONFIG): AbilityDefinition | undefined {
  return config.abilities.find((a) => a.id === id);
}
