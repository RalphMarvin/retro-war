import {GameConfig} from '../core/GameConfig';
import type {WeaponUpgrades} from '../combat/WeaponDefinition';
import type {PlayerProgress} from './PlayerProgress';
import {UPGRADE_CATALOG, type UpgradeDefinition} from './UpgradeCatalog';

/** Effective player stats (§4.2): configured base values plus purchased upgrades. */
export interface PlayerAttributes {
  maxHealth: number;
  /** Fraction of incoming damage absorbed, 0..MAX_ARMOR. */
  armor: number;
  damageMultiplier: number;
  reloadMultiplier: number;
  magazineMultiplier: number;
  /** Fraction of weapon spread removed, 0..MAX_ACCURACY. */
  accuracy: number;
  critChance: number;
}

export const MAX_ARMOR = 0.8;
export const MAX_ACCURACY = 0.5;

export function baseAttributes(): PlayerAttributes {
  const p = GameConfig.player;
  return {maxHealth: p.maxHealth, armor: p.armor, damageMultiplier: p.damageMultiplier, reloadMultiplier: p.reloadMultiplier, magazineMultiplier: p.magazineMultiplier, accuracy: p.accuracy, critChance: p.critChance};
}

export function computeAttributes(progress: Pick<PlayerProgress, 'upgradeLevel'>, catalog: readonly UpgradeDefinition[] = UPGRADE_CATALOG): PlayerAttributes {
  const a = baseAttributes();
  for (const u of catalog) a[u.attribute] += u.value * Math.min(progress.upgradeLevel(u.id), u.maxLevel);
  a.armor = Math.min(a.armor, MAX_ARMOR);
  a.accuracy = Math.min(a.accuracy, MAX_ACCURACY);
  return a;
}

/** Folds player attributes into the weapon-upgrade multipliers (§5.4). */
export function toWeaponUpgrades(a: PlayerAttributes): WeaponUpgrades {
  return {damageMultiplier: a.damageMultiplier, magazineMultiplier: a.magazineMultiplier, reloadSpeedMultiplier: a.reloadMultiplier, spreadMultiplier: 1 - a.accuracy};
}
