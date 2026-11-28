import {WEAPON_CATALOG, getWeapon} from './WeaponCatalog';
import type {WeaponDefinition} from './WeaponDefinition';

export function isWeaponUnlocked(def: WeaponDefinition, playerLevel: number): boolean {
  return def.unlock.type === 'none' || playerLevel >= def.unlock.value;
}

/**
 * Weapons available at a level, in catalog order, with the mission's starting weapon first.
 * `chosen` is the player's picked loadout; locked or unknown picks are ignored, and an empty
 * result falls back to every unlocked weapon.
 */
export function buildLoadout(playerLevel: number, startingWeaponId?: string, chosen: readonly string[] = []): WeaponDefinition[] {
  const available = WEAPON_CATALOG.filter((w) => isWeaponUnlocked(w, playerLevel));
  const picked = available.filter((w) => chosen.includes(w.id));
  const unlocked = picked.length > 0 ? picked : available;
  const start = startingWeaponId ? getWeapon(startingWeaponId) : undefined;
  if (!start || (picked.length > 0 && !picked.some((w) => w.id === start.id))) return unlocked;
  return [start, ...unlocked.filter((w) => w.id !== start.id)];
}

/** Ids of the weapons the player will carry: their pick if any is valid, else everything unlocked. */
export function activeLoadoutIds(playerLevel: number, chosen: readonly string[]): string[] {
  return buildLoadout(playerLevel, undefined, chosen).map((w) => w.id);
}

/**
 * Adds or removes a weapon from the chosen loadout. Locked weapons can't be added and the last
 * remaining weapon can't be removed. Choosing every unlocked weapon is stored as `[]` (= all).
 */
export function toggleLoadout(playerLevel: number, chosen: readonly string[], id: string): string[] {
  const unlocked = WEAPON_CATALOG.filter((w) => isWeaponUnlocked(w, playerLevel)).map((w) => w.id);
  if (!unlocked.includes(id)) return [...chosen];
  const current = activeLoadoutIds(playerLevel, chosen);
  const next = current.includes(id) ? current.filter((w) => w !== id) : [...current, id];
  if (next.length === 0) return [...chosen];
  return unlocked.every((w) => next.includes(w)) ? [] : unlocked.filter((w) => next.includes(w));
}
