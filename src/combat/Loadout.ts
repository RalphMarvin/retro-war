import {WEAPON_CATALOG, getWeapon} from './WeaponCatalog';
import type {WeaponDefinition} from './WeaponDefinition';

export function isWeaponUnlocked(def: WeaponDefinition, playerLevel: number): boolean {
  return def.unlock.type === 'none' || playerLevel >= def.unlock.value;
}

/** Weapons available at a level, in catalog order, with the mission's starting weapon first. */
export function buildLoadout(playerLevel: number, startingWeaponId?: string): WeaponDefinition[] {
  const unlocked = WEAPON_CATALOG.filter((w) => isWeaponUnlocked(w, playerLevel));
  const start = startingWeaponId ? getWeapon(startingWeaponId) : undefined;
  if (!start) return unlocked;
  return [start, ...unlocked.filter((w) => w.id !== start.id)];
}
