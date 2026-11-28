import {describe, expect, it} from 'vitest';
import {applyUpgrades} from '../src/combat/WeaponDefinition';
import {PISTOL} from '../src/combat/WeaponCatalog';
import {PlayerState} from '../src/player/PlayerState';
import {MAX_ARMOR, baseAttributes, computeAttributes, toWeaponUpgrades} from '../src/progression/PlayerAttributes';
import {PlayerProgress} from '../src/progression/PlayerProgress';
import {MemoryProgressStore} from '../src/progression/ProgressStore';
import {UPGRADE_CATALOG, type UpgradeDefinition, validateUpgrades} from '../src/progression/UpgradeCatalog';
import {Upgrades, nextCost} from '../src/progression/Upgrades';
import {LEVEL_TABLE} from '../src/progression/LevelTable';

const xpFor = (level: number) => LEVEL_TABLE.xpThresholds[level - 1];

function setup(level: number, currency: number) {
  const progress = new PlayerProgress();
  progress.addExperience(xpFor(level));
  progress.addCurrency(currency);
  const store = new MemoryProgressStore();
  return {progress, store, upgrades: new Upgrades(progress, store)};
}

describe('upgrade data (§10.4)', () => {
  it('defines health, armor, reload and damage gated at levels 3, 6, 7, 8', () => {
    const gates = Object.fromEntries(UPGRADE_CATALOG.map((u) => [u.id, u.requiredLevel]));
    expect(gates).toMatchObject({health: 3, armor: 6, reloadSpeed: 7, damage: 8});
    const byId = Object.fromEntries(UPGRADE_CATALOG.map((u) => [u.id, u.attribute]));
    expect(byId).toMatchObject({health: 'maxHealth', armor: 'armor', reloadSpeed: 'reloadMultiplier', damage: 'damageMultiplier'});
  });

  it('carries every §10.4 field', () => {
    for (const u of UPGRADE_CATALOG) {
      expect(u).toMatchObject({id: expect.any(String), name: expect.any(String), description: expect.any(String)});
      expect(u.cost).toBeGreaterThan(0);
      expect(u.maxLevel).toBeGreaterThan(0);
    }
  });

  it('rejects invalid definitions', () => {
    const ok = UPGRADE_CATALOG[0];
    expect(() => validateUpgrades([ok, ok])).toThrow(/duplicate/);
    expect(() => validateUpgrades([{...ok, maxLevel: 0}])).toThrow();
    expect(() => validateUpgrades([{...ok, attribute: 'speed' as UpgradeDefinition['attribute']}])).toThrow();
    expect(() => validateUpgrades([{...ok, value: 0}])).toThrow();
  });
});

describe('purchase rules', () => {
  it('rejects unknown upgrades', () => {
    expect(setup(10, 999).upgrades.purchase('nope')).toEqual({ok: false, reason: 'unknown'});
  });

  it('is gated by player level', () => {
    const {upgrades, progress} = setup(2, 999);
    expect(upgrades.purchase('health')).toEqual({ok: false, reason: 'level_too_low'});
    expect(progress.currency).toBe(999);
    progress.addExperience(xpFor(3) - progress.experience);
    expect(upgrades.purchase('health').ok).toBe(true);
    expect(upgrades.purchase('armor')).toEqual({ok: false, reason: 'level_too_low'});
  });

  it('needs enough currency and changes nothing when short', () => {
    const {upgrades, progress, store} = setup(3, 10);
    expect(upgrades.purchase('health')).toEqual({ok: false, reason: 'insufficient_funds'});
    expect(progress.currency).toBe(10);
    expect(progress.purchasedUpgrades).toEqual([]);
    expect(store.load().purchasedUpgrades).toEqual([]);
  });

  it('charges the cost, records the level and persists', () => {
    const {upgrades, progress, store} = setup(3, 100);
    const def = UPGRADE_CATALOG.find((u) => u.id === 'health')!;
    expect(upgrades.purchase('health')).toEqual({ok: true, cost: def.cost});
    expect(progress.currency).toBe(100 - def.cost);
    expect(upgrades.levelOf('health')).toBe(1);
    expect(store.load().purchasedUpgrades).toEqual(['health']);
  });

  it('raises the price with each owned level', () => {
    const def = UPGRADE_CATALOG.find((u) => u.id === 'health')!;
    expect(nextCost(def, 0)).toBe(def.cost);
    expect(nextCost(def, 2)).toBe(def.cost + 2 * (def.costStep ?? 0));
    expect(nextCost({...def, costStep: undefined}, 3)).toBe(def.cost);
  });

  it('stops at the maximum level', () => {
    const {upgrades, progress} = setup(10, 100000);
    const def = UPGRADE_CATALOG.find((u) => u.id === 'damage')!;
    for (let i = 0; i < def.maxLevel; i++) expect(upgrades.purchase('damage').ok).toBe(true);
    const before = progress.currency;
    expect(upgrades.purchase('damage')).toEqual({ok: false, reason: 'max_level'});
    expect(progress.currency).toBe(before);
    expect(upgrades.levelOf('damage')).toBe(def.maxLevel);
  });
});

describe('attribute effects (§4.2)', () => {
  it('starts from the configured base values', () => {
    expect(computeAttributes(new PlayerProgress())).toEqual(baseAttributes());
    expect(baseAttributes()).toMatchObject({maxHealth: 100, armor: 0, damageMultiplier: 1, reloadMultiplier: 1, critChance: 0.05});
  });

  it('adds each upgrade level to its attribute', () => {
    const {upgrades, progress} = setup(10, 100000);
    upgrades.purchase('health');
    upgrades.purchase('health');
    upgrades.purchase('armor');
    upgrades.purchase('reloadSpeed');
    upgrades.purchase('damage');
    const get = (id: string) => UPGRADE_CATALOG.find((u) => u.id === id)!;
    const a = computeAttributes(progress);
    expect(a.maxHealth).toBeCloseTo(100 + 2 * get('health').value);
    expect(a.armor).toBeCloseTo(get('armor').value);
    expect(a.reloadMultiplier).toBeCloseTo(1 + get('reloadSpeed').value);
    expect(a.damageMultiplier).toBeCloseTo(1 + get('damage').value);
  });

  it('caps armor', () => {
    const progress = new PlayerProgress();
    progress.purchasedUpgrades = Array(1000).fill('armor');
    const a = computeAttributes(progress, [{...UPGRADE_CATALOG[1], maxLevel: 1000, value: 0.5}]);
    expect(a.armor).toBe(MAX_ARMOR);
  });

  it('feeds weapon damage and reload speed', () => {
    const {upgrades, progress} = setup(10, 100000);
    upgrades.purchase('damage');
    upgrades.purchase('reloadSpeed');
    const w = applyUpgrades(PISTOL, toWeaponUpgrades(computeAttributes(progress)));
    expect(w.baseDamage).toBeGreaterThan(PISTOL.baseDamage);
    expect(w.reloadDuration).toBeLessThan(PISTOL.reloadDuration);
  });

  it('feeds weapon magazine size and accuracy (§5.4)', () => {
    const {upgrades, progress} = setup(10, 100000);
    upgrades.purchase('magazine');
    upgrades.purchase('accuracy');
    const w = applyUpgrades(PISTOL, toWeaponUpgrades(computeAttributes(progress)));
    expect(w.magazineSize).toBeGreaterThan(PISTOL.magazineSize);
    expect(w.spread).toBeLessThan(PISTOL.spread);
  });

  it('applies max health and armor to the player', () => {
    const {upgrades, progress} = setup(10, 100000);
    upgrades.purchase('health');
    upgrades.purchase('armor');
    const p = new PlayerState();
    p.applyAttributes(computeAttributes(progress));
    expect(p.maxHealth).toBeGreaterThan(100);
    expect(p.health).toBe(p.maxHealth);
    const taken = p.applyDamage(20);
    expect(taken).toBeCloseTo(20 * (1 - p.armor));
    expect(taken).toBeLessThan(20);
  });
});
