import {describe, expect, it} from 'vitest';
import {GameEvents} from '../src/core/GameEvents';
import {MissionProgressTracker} from '../src/progression/MissionProgressTracker';
import {Upgrades} from '../src/progression/Upgrades';
import {SETTING_RANGES, defaultSettings, sanitizeSettings} from '../src/save/GameSettings';
import {type KeyValueStorage, MemoryStorage} from '../src/save/KeyValueStorage';
import {CURRENT_SAVE_VERSION, SAVE_KEY, defaultSave, validateSave} from '../src/save/SaveData';
import {SaveService} from '../src/save/SaveService';
import {migrateSave, migrateV1toV2} from '../src/save/SaveMigrations';

const LEGACY_KEY = 'retro-war.progress.v1';

const v1Blob = () => ({
  version: 1,
  experience: 300,
  currency: 120,
  purchasedUpgrades: ['health'],
  unlockedWeapons: ['pistol', 'assaultRifle'],
  unlockedAbilities: [],
  completedMissions: ['operation_blackout'],
});

describe('settings', () => {
  it('defaults sit inside their ranges and audio channels are independent', () => {
    const s = defaultSettings();
    for (const k of ['musicVolume', 'sfxVolume', 'controlSensitivity'] as const) {
      expect(s[k]).toBeGreaterThanOrEqual(SETTING_RANGES[k].min);
      expect(s[k]).toBeLessThanOrEqual(SETTING_RANGES[k].max);
    }
    expect(s.aimMode).toBe('auto');
    expect(sanitizeSettings({...s, musicVolume: 0}).sfxVolume).toBe(s.sfxVolume);
  });

  it('clamps out-of-range values and replaces garbage with defaults', () => {
    const s = sanitizeSettings({musicVolume: 5, sfxVolume: 'loud', controlSensitivity: -1, aimMode: 'assisted', buttonPositions: {fire: {x: 9, y: 'a'}}, loadout: ['pistol', 3, 'pistol']});
    expect(s.musicVolume).toBe(SETTING_RANGES.musicVolume.max);
    expect(s.sfxVolume).toBe(SETTING_RANGES.sfxVolume.default);
    expect(s.controlSensitivity).toBe(SETTING_RANGES.controlSensitivity.min);
    expect(s.aimMode).toBe('auto');
    expect(s.buttonPositions.fire.x).toBeLessThanOrEqual(1);
    expect(s.buttonPositions.fire.y).toBe(0);
    expect(s.loadout).toEqual(['pistol']);
  });
});

describe('validateSave', () => {
  it('accepts the default save', () => {
    const r = validateSave(defaultSave());
    expect(r.ok).toBe(true);
  });

  it.each([null, 'x', 42, [], {}, {version: CURRENT_SAVE_VERSION}, {version: CURRENT_SAVE_VERSION, player: {experience: -1, currency: 0}}])('rejects %j', (raw) => {
    expect(validateSave(raw).ok).toBe(false);
  });

  it('rejects wrong version and wrongly typed lists', () => {
    expect(validateSave({...defaultSave(), version: 99}).ok).toBe(false);
    const bad = defaultSave();
    (bad.player as unknown as Record<string, unknown>).completedMissions = 'operation_blackout';
    expect(validateSave(bad).ok).toBe(false);
  });

  it('recomputes derived fields so they cannot disagree with the source data', () => {
    const save = defaultSave();
    save.player.experience = 250;
    save.player.level = 99;
    save.player.completedMissions = ['operation_blackout', 'operation_blackout'];
    save.player.unlockedMissions = [];
    const r = validateSave(save);
    expect(r.ok && r.save.player.level).toBe(3);
    expect(r.ok && r.save.player.unlockedMissions).toEqual(['operation_blackout', 'operation_iron_gate']);
    expect(r.ok && r.save.player.completedMissions).toEqual(['operation_blackout']);
  });

  it('fills settings when absent', () => {
    const {settings: _s, ...rest} = defaultSave();
    const r = validateSave(rest);
    expect(r.ok && r.save.settings).toEqual(defaultSettings());
  });
});

describe('migrations', () => {
  it('migrates a v1 save to v2 keeping progression and adding derived fields and settings', () => {
    const r = migrateSave(v1Blob());
    expect(r.ok && r.migrated).toBe(true);
    const v = validateSave(r.ok ? r.data : null);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.save.version).toBe(CURRENT_SAVE_VERSION);
    expect(v.save.player).toMatchObject({experience: 300, currency: 120, level: 3, purchasedUpgrades: ['health'], completedMissions: ['operation_blackout'], unlockedMissions: ['operation_blackout', 'operation_iron_gate']});
    expect(v.save.settings).toEqual(defaultSettings());
  });

  it('leaves current saves alone and rejects unversioned or newer data', () => {
    const r = migrateSave(defaultSave());
    expect(r.ok && r.migrated).toBe(false);
    expect(migrateSave({experience: 1}).ok).toBe(false);
    expect(migrateSave({version: CURRENT_SAVE_VERSION + 1}).ok).toBe(false);
    expect(migrateSave('nope').ok).toBe(false);
  });

  it('chains steps for future versions and fails on a missing step', () => {
    const steps = {1: migrateV1toV2, 2: (d: Record<string, unknown>) => ({...d, version: 3, extra: true})};
    const r = migrateSave(v1Blob(), steps, 3);
    expect(r.ok && (r.data as {extra: boolean}).extra).toBe(true);
    expect(migrateSave(v1Blob(), {}, 2).ok).toBe(false);
  });
});

describe('SaveService', () => {
  const newService = (storage: KeyValueStorage = new MemoryStorage()) => new SaveService(storage);

  it('starts fresh when nothing is stored', async () => {
    const svc = newService();
    expect(await svc.init()).toBe('created');
    expect(svc.progress.level).toBe(1);
    expect(svc.settings).toEqual(defaultSettings());
  });

  it('falls back to a default save and keeps the bad blob aside when corrupted', async () => {
    const bad = [
      '{not json',
      JSON.stringify({version: CURRENT_SAVE_VERSION, player: 'oops'}),
      JSON.stringify({version: CURRENT_SAVE_VERSION + 5, player: {}}),
      JSON.stringify([1, 2]),
    ];
    for (const blob of bad) {
      const storage = new MemoryStorage();
      storage.data.set(SAVE_KEY, blob);
      const svc = newService(storage);
      expect(await svc.init()).toBe('recovered');
      expect(svc.progress.experience).toBe(0);
      expect(storage.data.get(svc.corruptKey)).toBe(blob);
      expect(svc.lastError).toBeTruthy();
      // The next save replaces the bad data without touching the kept copy.
      svc.save();
      await svc.flush();
      expect(validateSave(JSON.parse(storage.data.get(SAVE_KEY)!)).ok).toBe(true);
      expect(storage.data.get(svc.corruptKey)).toBe(blob);
    }
  });

  it('survives a storage that throws on read or write', async () => {
    const broken: KeyValueStorage = {
      getItem: () => Promise.reject(new Error('denied')),
      setItem: () => Promise.reject(new Error('full')),
      removeItem: () => Promise.reject(new Error('denied')),
    };
    const svc = newService(broken);
    expect(await svc.init()).toBe('created');
    svc.progress.addCurrency(5);
    svc.save();
    await expect(svc.flush()).resolves.toBeUndefined();
    expect(svc.lastError).toContain('write failed');
  });

  it('migrates a legacy v1 progress key and rewrites it as the current version', async () => {
    const storage = new MemoryStorage();
    storage.data.set(LEGACY_KEY, JSON.stringify(v1Blob()));
    const svc = newService(storage);
    expect(await svc.init()).toBe('migrated');
    expect(svc.progress.experience).toBe(300);
    await svc.flush();
    expect(JSON.parse(storage.data.get(SAVE_KEY)!).version).toBe(CURRENT_SAVE_VERSION);
    expect(storage.data.has(LEGACY_KEY)).toBe(false);
  });

  it('preserves progression and settings across a restart (purchase, reward, settings)', async () => {
    const storage = new MemoryStorage();
    const first = newService(storage);
    await first.init();

    const events = new GameEvents();
    const tracker = new MissionProgressTracker(events, first.progress, first, {missionId: 'operation_blackout', experience: 300, currency: 400});
    events.emit('missionCompleted', {} as never);
    expect(tracker.payout).not.toBeNull();
    const upgrades = new Upgrades(first.progress, first);
    expect(upgrades.purchase('health').ok).toBe(true);
    first.updateSettings({musicVolume: 0.2, sfxVolume: 0.9, controlSensitivity: 1.5, aimMode: 'manual', loadout: ['pistol']});
    await first.flush();

    // "Restart": a brand new service over the same storage.
    const second = newService(storage);
    expect(await second.init()).toBe('loaded');
    expect(second.progress.toJSON()).toEqual(first.progress.toJSON());
    expect(second.progress.completedMissions).toEqual(['operation_blackout']);
    expect(second.progress.upgradeLevel('health')).toBe(1);
    expect(second.progress.level).toBeGreaterThan(1);
    expect(second.settings).toMatchObject({musicVolume: 0.2, sfxVolume: 0.9, controlSensitivity: 1.5, aimMode: 'manual', loadout: ['pistol']});
  });

  it('clamps settings updates and notifies subscribers', async () => {
    const svc = newService();
    await svc.init();
    let calls = 0;
    const off = svc.subscribe(() => calls++);
    expect(svc.updateSettings({musicVolume: 3}).musicVolume).toBe(1);
    expect(calls).toBe(1);
    off();
    svc.updateSettings({sfxVolume: 0});
    expect(calls).toBe(1);
  });
});
