import assaultRifleJson from './weapons/assaultRifle.json';
import pistolJson from './weapons/pistol.json';
import shotgunJson from './weapons/shotgun.json';
import {type WeaponDefinition, validateWeapon} from './WeaponDefinition';

export const PISTOL = pistolJson as WeaponDefinition;
export const ASSAULT_RIFLE = assaultRifleJson as WeaponDefinition;
export const SHOTGUN = shotgunJson as WeaponDefinition;

export const WEAPON_CATALOG: readonly WeaponDefinition[] = [PISTOL, ASSAULT_RIFLE, SHOTGUN];
WEAPON_CATALOG.forEach(validateWeapon);

export function getWeapon(id: string): WeaponDefinition {
  const w = WEAPON_CATALOG.find((d) => d.id === id);
  if (!w) throw new Error(`Unknown weapon "${id}"`);
  return w;
}
