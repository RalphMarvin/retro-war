import {describe, expect, it} from 'vitest';
import {GameEvents} from '../src/core/GameEvents';
import {ASSAULT_RIFLE, PISTOL, SHOTGUN, WEAPON_CATALOG} from '../src/combat/WeaponCatalog';
import {WeaponController, WeaponState} from '../src/combat/WeaponController';
import {NO_UPGRADES, applyUpgrades, validateWeapon} from '../src/combat/WeaponDefinition';

const DT = 1 / 60;

/** Ticks the controller for `seconds`, returning how many shots fired. */
function run(c: WeaponController, seconds: number, trigger: boolean): number {
  let shots = 0;
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) if (c.update(DT, trigger)) shots++;
  return shots;
}

describe('weapon data', () => {
  it('defines all three MVP weapons with valid data', () => {
    expect(WEAPON_CATALOG.map((w) => w.id)).toEqual(['pistol', 'assaultRifle', 'shotgun']);
    WEAPON_CATALOG.forEach(validateWeapon);
    expect(PISTOL.unlock.type).toBe('none');
    expect(ASSAULT_RIFLE.automatic).toBe(true);
    expect(SHOTGUN.projectilesPerShot).toBeGreaterThan(1);
  });

  it('rejects invalid data', () => {
    expect(() => validateWeapon({...PISTOL, fireRate: 0})).toThrow();
    expect(() => validateWeapon({...PISTOL, crit: {chance: 2, multiplier: 2}})).toThrow();
  });
});

describe('WeaponController', () => {
  it('enforces the fire cooldown', () => {
    const c = new WeaponController([PISTOL]);
    expect(c.update(DT, true)).toEqual(PISTOL);
    expect(c.state).toBe(WeaponState.Firing);
    // Pistol is semi-auto: release, then press again before cooldown ends.
    c.update(DT, false);
    expect(c.update(DT, true)).toBeNull();
    c.update(1 / PISTOL.fireRate, false);
    expect(c.state).toBe(WeaponState.Idle);
    expect(c.update(DT, true)).toEqual(PISTOL);
  });

  it('requires a new press for semi-auto but not for automatic weapons', () => {
    const pistol = new WeaponController([PISTOL]);
    expect(run(pistol, 2, true)).toBe(1);

    const rifle = new WeaponController([ASSAULT_RIFLE]);
    const shots = run(rifle, 1, true);
    expect(shots).toBeGreaterThanOrEqual(ASSAULT_RIFLE.fireRate - 1);
    expect(shots).toBeLessThanOrEqual(ASSAULT_RIFLE.fireRate + 1);
  });

  it('depletes the magazine and emits weaponFired', () => {
    const events = new GameEvents();
    const fired: number[] = [];
    events.on('weaponFired', (e) => fired.push(e.magazine));
    const c = new WeaponController([ASSAULT_RIFLE], events);
    expect(c.magazine).toBe(ASSAULT_RIFLE.magazineSize);
    run(c, 0.5, true);
    expect(fired.length).toBeGreaterThan(0);
    expect(c.magazine).toBe(ASSAULT_RIFLE.magazineSize - fired.length);
    expect(fired[0]).toBe(ASSAULT_RIFLE.magazineSize - 1);
  });

  it('auto-reloads when firing on an empty magazine', () => {
    const c = new WeaponController([ASSAULT_RIFLE]);
    run(c, 6, true);
    // Emptied, started reloading, and eventually refilled; never goes negative.
    expect(c.magazine).toBeGreaterThanOrEqual(0);
    const empty = new WeaponController([{...PISTOL, magazineSize: 1}]);
    empty.update(DT, true);
    empty.update(1, false);
    expect(empty.magazine).toBe(0);
    expect(empty.update(DT, true)).toBeNull();
    expect(empty.state).toBe(WeaponState.Reloading);
  });

  it('reloads over the reload duration and restores the magazine', () => {
    const events = new GameEvents();
    const log: string[] = [];
    events.on('weaponReloadStarted', () => log.push('start'));
    events.on('weaponReloaded', () => log.push('done'));
    const c = new WeaponController([PISTOL], events);
    c.update(DT, true);
    c.update(1, false);
    expect(c.reload()).toBe(true);
    expect(c.state).toBe(WeaponState.Reloading);
    run(c, PISTOL.reloadDuration - 0.1, false);
    expect(c.state).toBe(WeaponState.Reloading);
    expect(c.progress).toBeGreaterThan(0.5);
    run(c, 0.2, false);
    expect(c.state).toBe(WeaponState.Idle);
    expect(c.magazine).toBe(PISTOL.magazineSize);
    expect(log).toEqual(['start', 'done']);
  });

  it('does not reload a full magazine or reload twice', () => {
    const c = new WeaponController([PISTOL]);
    expect(c.reload()).toBe(false);
    c.update(DT, true);
    c.update(1, false);
    expect(c.reload()).toBe(true);
    expect(c.reload()).toBe(false);
  });

  it('applies the reload speed multiplier', () => {
    const fast = new WeaponController([PISTOL], undefined, {...NO_UPGRADES, reloadSpeedMultiplier: 2});
    fast.update(DT, true);
    fast.update(1, false);
    fast.reload();
    run(fast, PISTOL.reloadDuration / 2 + 0.05, false);
    expect(fast.state).toBe(WeaponState.Idle);
    expect(fast.magazine).toBe(PISTOL.magazineSize);

    const normal = new WeaponController([PISTOL]);
    normal.update(DT, true);
    normal.update(1, false);
    normal.reload();
    run(normal, PISTOL.reloadDuration / 2 + 0.05, false);
    expect(normal.state).toBe(WeaponState.Reloading);
  });

  it('blocks firing while reloading', () => {
    const c = new WeaponController([ASSAULT_RIFLE]);
    c.update(DT, true);
    c.update(1, false);
    c.reload();
    const before = c.magazine;
    expect(run(c, ASSAULT_RIFLE.reloadDuration - 0.2, true)).toBe(0);
    expect(c.magazine).toBe(before);
    expect(c.state).toBe(WeaponState.Reloading);
  });

  it('switches weapons, blocks firing while switching and keeps per-weapon ammo', () => {
    const events = new GameEvents();
    const switched: string[] = [];
    events.on('weaponSwitched', (e) => switched.push(`${e.from}>${e.to}`));
    const c = new WeaponController([PISTOL, SHOTGUN], events);
    c.update(DT, true);
    const pistolMag = c.magazine;

    c.update(1, false);
    expect(c.switchTo(1)).toBe(true);
    expect(c.state).toBe(WeaponState.Switching);
    expect(c.weapon.id).toBe('shotgun');
    expect(c.switchTo(0)).toBe(false);
    expect(run(c, SHOTGUN.switchDuration - 0.1, true)).toBe(0);
    run(c, 0.2, false);
    expect(c.state).toBe(WeaponState.Idle);
    expect(c.magazine).toBe(SHOTGUN.magazineSize);
    expect(c.magazineOf(0)).toBe(pistolMag);
    expect(switched).toEqual(['pistol>shotgun']);
    expect(c.switchTo(1)).toBe(false);
    expect(c.switchTo(5)).toBe(false);
  });

  it('cancels a reload when switching away', () => {
    const c = new WeaponController([PISTOL, SHOTGUN]);
    c.update(DT, true);
    c.update(1, false);
    c.reload();
    c.switchNext();
    run(c, 3, false);
    expect(c.weapon.id).toBe('shotgun');
    expect(c.magazineOf(0)).toBe(PISTOL.magazineSize - 1);
  });
});

describe('upgrades', () => {
  it('folds multipliers into effective stats', () => {
    const w = applyUpgrades(PISTOL, {damageMultiplier: 1.5, magazineMultiplier: 2, reloadSpeedMultiplier: 2, spreadMultiplier: 0.5});
    expect(w.baseDamage).toBeCloseTo(PISTOL.baseDamage * 1.5);
    expect(w.magazineSize).toBe(PISTOL.magazineSize * 2);
    expect(w.reloadDuration).toBeCloseTo(PISTOL.reloadDuration / 2);
    expect(w.spread).toBeCloseTo(PISTOL.spread / 2);
  });
});
