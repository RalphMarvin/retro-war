import {unlockedMissionIds} from '../mission/MissionUnlocks';
import {levelForXp} from '../progression/Leveling';
import {PlayerProgress} from '../progression/PlayerProgress';
import {type GameSettings, defaultSettings, sanitizeSettings} from './GameSettings';
import saveConfig from './saveConfig.json';

export const CURRENT_SAVE_VERSION: number = saveConfig.version;
export const SAVE_KEY: string = saveConfig.storageKey;
export const CORRUPT_SUFFIX: string = saveConfig.corruptSuffix;
export const LEGACY_SAVE_KEYS: readonly string[] = saveConfig.legacyKeys;

/** Persisted progression (spec `PlayerProgress`; renamed because the runtime class owns that name). */
export interface SavedPlayerProgress {
  level: number;
  experience: number;
  currency: number;
  unlockedMissions: string[];
  completedMissions: string[];
  unlockedWeapons: string[];
  purchasedUpgrades: string[];
  unlockedAbilities: string[];
}

export interface SaveGame {
  version: number;
  player: SavedPlayerProgress;
  settings: GameSettings;
}

export type SaveValidation = {ok: true; save: SaveGame} | {ok: false; error: string};

export function defaultSave(): SaveGame {
  return fromProgress(new PlayerProgress(), defaultSettings());
}

export function fromProgress(progress: PlayerProgress, settings: GameSettings): SaveGame {
  return {
    version: CURRENT_SAVE_VERSION,
    player: {
      level: progress.level,
      experience: progress.experience,
      currency: progress.currency,
      unlockedMissions: unlockedMissionIds(progress.completedMissions),
      completedMissions: [...progress.completedMissions],
      unlockedWeapons: [...progress.unlockedWeapons],
      purchasedUpgrades: [...progress.purchasedUpgrades],
      unlockedAbilities: [...progress.unlockedAbilities],
    },
    settings: structuredClone(settings),
  };
}

export function toProgress(save: SaveGame): PlayerProgress {
  const p = new PlayerProgress();
  p.experience = save.player.experience;
  p.currency = save.player.currency;
  p.purchasedUpgrades = [...save.player.purchasedUpgrades];
  p.unlockedWeapons = [...save.player.unlockedWeapons];
  p.unlockedAbilities = [...save.player.unlockedAbilities];
  p.completedMissions = [...save.player.completedMissions];
  p.syncUnlocks();
  return p;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');
const unique = (a: readonly string[]) => [...new Set(a)];

/**
 * Checks a current-version save. Structural problems (wrong types, missing player data) are
 * rejected; settings are clamped/defaulted. Derived fields (level, unlocked missions) are recomputed
 * so they can never disagree with the data they come from.
 */
export function validateSave(raw: unknown): SaveValidation {
  if (!isObject(raw)) return {ok: false, error: 'save is not an object'};
  if (raw.version !== CURRENT_SAVE_VERSION) return {ok: false, error: `unsupported version ${String(raw.version)}`};
  const p = raw.player;
  if (!isObject(p)) return {ok: false, error: 'player is missing'};
  if (!isCount(p.experience)) return {ok: false, error: 'player.experience must be a non-negative number'};
  if (!isCount(p.currency)) return {ok: false, error: 'player.currency must be a non-negative number'};
  for (const key of ['completedMissions', 'unlockedWeapons', 'purchasedUpgrades', 'unlockedAbilities'] as const) {
    if (!isStrings(p[key])) return {ok: false, error: `player.${key} must be a string array`};
  }
  if (p.unlockedMissions !== undefined && !isStrings(p.unlockedMissions)) return {ok: false, error: 'player.unlockedMissions must be a string array'};

  const completed = unique(p.completedMissions as string[]);
  const save: SaveGame = {
    version: CURRENT_SAVE_VERSION,
    player: {
      level: levelForXp(p.experience),
      experience: p.experience,
      currency: p.currency,
      unlockedMissions: unique([...unlockedMissionIds(completed), ...((p.unlockedMissions as string[] | undefined) ?? [])]),
      completedMissions: completed,
      unlockedWeapons: unique(p.unlockedWeapons as string[]),
      purchasedUpgrades: [...(p.purchasedUpgrades as string[])],
      unlockedAbilities: unique(p.unlockedAbilities as string[]),
    },
    settings: sanitizeSettings(raw.settings),
  };
  return {ok: true, save};
}
