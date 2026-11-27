export interface CritSettings {
  /** 0..1 probability per projectile. */
  chance: number;
  multiplier: number;
}

export type UnlockRequirement = {type: 'none'} | {type: 'level'; value: number};

/** Static weapon data (spec §5.2). Numbers are placeholders pending balance tuning. */
export interface WeaponDefinition {
  id: string;
  displayName: string;
  baseDamage: number;
  /** Shots per second. */
  fireRate: number;
  /** Holding the trigger keeps firing. */
  automatic: boolean;
  magazineSize: number;
  /** Seconds. */
  reloadDuration: number;
  /** Seconds to bring the weapon up. */
  switchDuration: number;
  /** World units; beyond this, damage falls off (see Damage.rangeFalloff). */
  effectiveRange: number;
  /** Cone half-angle in degrees. */
  spread: number;
  /** World units / second; only used for tracer visuals. */
  projectileSpeed: number;
  projectilesPerShot: number;
  crit: CritSettings;
  unlock: UnlockRequirement;
}

/** Basic upgrades from spec §5.4. All multipliers default to 1. */
export interface WeaponUpgrades {
  damageMultiplier: number;
  magazineMultiplier: number;
  /** >1 reloads faster. */
  reloadSpeedMultiplier: number;
  /** <1 tightens spread. */
  spreadMultiplier: number;
}

export const NO_UPGRADES: WeaponUpgrades = Object.freeze({
  damageMultiplier: 1,
  magazineMultiplier: 1,
  reloadSpeedMultiplier: 1,
  spreadMultiplier: 1,
});

export function validateWeapon(w: WeaponDefinition): void {
  const bad = (msg: string) => {
    throw new Error(`Invalid weapon "${w.id}": ${msg}`);
  };
  if (!w.id) bad('missing id');
  if (!(w.baseDamage > 0)) bad('baseDamage must be > 0');
  if (!(w.fireRate > 0)) bad('fireRate must be > 0');
  if (!Number.isInteger(w.magazineSize) || w.magazineSize < 1) bad('magazineSize must be a positive integer');
  if (!(w.reloadDuration >= 0)) bad('reloadDuration must be >= 0');
  if (!(w.switchDuration >= 0)) bad('switchDuration must be >= 0');
  if (!(w.effectiveRange > 0)) bad('effectiveRange must be > 0');
  if (!(w.spread >= 0)) bad('spread must be >= 0');
  if (!Number.isInteger(w.projectilesPerShot) || w.projectilesPerShot < 1) bad('projectilesPerShot must be >= 1');
  if (w.crit.chance < 0 || w.crit.chance > 1) bad('crit.chance must be within 0..1');
  if (!(w.crit.multiplier >= 1)) bad('crit.multiplier must be >= 1');
}

/** Definition with upgrades folded in; the controller and hit code use this. */
export function applyUpgrades(def: WeaponDefinition, up: WeaponUpgrades = NO_UPGRADES): WeaponDefinition {
  return {
    ...def,
    baseDamage: def.baseDamage * up.damageMultiplier,
    magazineSize: Math.max(1, Math.round(def.magazineSize * up.magazineMultiplier)),
    reloadDuration: def.reloadDuration / up.reloadSpeedMultiplier,
    spread: def.spread * up.spreadMultiplier,
  };
}
