import {describe, expect, it} from 'vitest';
import {GameEvents} from '../src/core/GameEvents';
import {activeLoadoutIds, buildLoadout, isWeaponUnlocked, toggleLoadout} from '../src/combat/Loadout';
import {ASSAULT_RIFLE, PISTOL, SHOTGUN} from '../src/combat/WeaponCatalog';
import {WeaponController} from '../src/combat/WeaponController';
import {unlocksUpTo} from '../src/progression/Leveling';
import {AbilityVisuals} from '../src/render/AbilityVisuals';
import {createMercenary} from '../src/player/CharacterFactory';
import {GeometryLibrary} from '../src/render/GeometryLibrary';
import {MaterialLibrary} from '../src/render/MaterialLibrary';
import {WeaponModelSet, createWeaponModel} from '../src/render/WeaponModelFactory';

const ids = (level: number, start?: string) => buildLoadout(level, start).map((w) => w.id);

describe('weapon unlocks', () => {
  it('unlocks pistol at 1, rifle at 2, shotgun at 4', () => {
    expect(ids(1)).toEqual(['pistol']);
    expect(ids(2)).toEqual(['pistol', 'assaultRifle']);
    expect(ids(3)).toEqual(['pistol', 'assaultRifle']);
    expect(ids(4)).toEqual(['pistol', 'assaultRifle', 'shotgun']);
    expect(isWeaponUnlocked(SHOTGUN, 3)).toBe(false);
    expect(isWeaponUnlocked(SHOTGUN, 4)).toBe(true);
  });

  it('matches the level unlock table', () => {
    const fromTable = unlocksUpTo(10).filter((u) => u.type === 'weapon');
    for (const u of fromTable) {
      const w = [PISTOL, ASSAULT_RIFLE, SHOTGUN].find((d) => d.id === u.id)!;
      const level = w.unlock.type === 'none' ? 1 : w.unlock.value;
      expect(level).toBe(u.level);
    }
  });

  it('puts the mission starting weapon first without duplicating it', () => {
    expect(ids(4, 'shotgun')).toEqual(['shotgun', 'pistol', 'assaultRifle']);
  });
});

describe('weapons feel distinct', () => {
  const DT = 1 / 60;
  const shotsIn = (def: typeof PISTOL, seconds: number) => {
    const c = new WeaponController([{...def, magazineSize: 999}]);
    let n = 0;
    for (let i = 0; i < Math.round(seconds / DT); i++) if (c.update(DT, true)) n++;
    return n;
  };

  it('rifle fires automatically; pistol and shotgun need a fresh press', () => {
    expect(shotsIn(ASSAULT_RIFLE, 1)).toBeGreaterThan(5);
    expect(shotsIn(PISTOL, 1)).toBe(1);
    expect(shotsIn(SHOTGUN, 1)).toBe(1);
  });

  it('shotgun fires many pellets with wide spread and short range', () => {
    expect(SHOTGUN.projectilesPerShot).toBeGreaterThan(1);
    expect(PISTOL.projectilesPerShot).toBe(1);
    expect(SHOTGUN.spread).toBeGreaterThan(PISTOL.spread);
    expect(SHOTGUN.effectiveRange).toBeLessThan(PISTOL.effectiveRange);
    expect(ASSAULT_RIFLE.fireRate).toBeGreaterThan(PISTOL.fireRate);
    expect(SHOTGUN.fireRate).toBeLessThan(PISTOL.fireRate);
  });

  it('switching changes the equipped weapon', () => {
    const events = new GameEvents();
    const switched: string[] = [];
    events.on('weaponSwitched', (e) => switched.push(e.to));
    const c = new WeaponController(buildLoadout(4), events);
    c.switchNext();
    expect(c.weapon.id).toBe('assaultRifle');
    expect(switched).toEqual(['assaultRifle']);
  });
});

describe('weapon models', () => {
  const geo = new GeometryLibrary();
  const mats = new MaterialLibrary();

  it('builds a different mesh layout per weapon', () => {
    const sig = (id: string) => createWeaponModel(id, geo, mats).children.length;
    const counts = new Set(['pistol', 'assaultRifle', 'shotgun'].map(sig));
    expect(counts.size).toBeGreaterThan(1);
  });

  it('shows only the equipped weapon model', () => {
    const rig = createMercenary(geo, mats);
    const set = new WeaponModelSet(rig.weaponMount, geo, mats);
    set.show('pistol');
    set.show('shotgun');
    const visible = rig.weaponMount.children.filter((c) => c.visible).map((c) => c.name);
    expect(visible).toEqual(['weapon:shotgun']);
    set.show('pistol');
    expect(rig.weaponMount.children.filter((c) => c.visible).map((c) => c.name)).toEqual(['weapon:pistol']);
  });
});

describe('ability visuals', () => {
  it('shows the shield and ghosts the body only while active', () => {
    const geo = new GeometryLibrary();
    const mats = new MaterialLibrary();
    const rig = createMercenary(geo, mats);
    const events = new GameEvents();
    const v = new AbilityVisuals(rig, geo, events);
    events.emit('abilityActivated', {id: 'energyShield', duration: 5});
    expect(v.shieldVisible).toBe(true);
    events.emit('abilityEnded', {id: 'energyShield'});
    expect(v.shieldVisible).toBe(false);

    const shared = mats.toon(0x3f6b4a);
    events.emit('abilityActivated', {id: 'invisibility', duration: 5});
    expect(v.ghostActive).toBe(true);
    expect(shared.transparent).toBe(false);
    events.emit('abilityEnded', {id: 'invisibility'});
    expect(v.ghostActive).toBe(false);
    v.dispose();
  });
});

describe('chosen loadout', () => {
  it('honours the picked weapons, ignoring locked or unknown ids', () => {
    expect(buildLoadout(4, undefined, ['shotgun']).map((w) => w.id)).toEqual(['shotgun']);
    expect(buildLoadout(1, undefined, ['shotgun', 'nope']).map((w) => w.id)).toEqual(['pistol']);
    expect(buildLoadout(4, 'pistol', ['assaultRifle', 'shotgun']).map((w) => w.id)).toEqual(['assaultRifle', 'shotgun']);
  });

  it('toggles weapons, keeps at least one and never adds locked ones', () => {
    expect(toggleLoadout(4, [], 'shotgun')).toEqual(['pistol', 'assaultRifle']);
    expect(toggleLoadout(4, ['pistol', 'assaultRifle'], 'shotgun')).toEqual([]);
    expect(toggleLoadout(4, ['pistol'], 'pistol')).toEqual(['pistol']);
    expect(toggleLoadout(2, [], 'shotgun')).toEqual([]);
    expect(activeLoadoutIds(4, ['shotgun'])).toEqual(['shotgun']);
  });
});
