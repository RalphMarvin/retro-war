import {unlockedMissionIds} from '../mission/MissionUnlocks';
import {levelForXp} from '../progression/Leveling';
import {defaultSettings} from './GameSettings';
import {CURRENT_SAVE_VERSION} from './SaveData';

type Blob = Record<string, unknown>;

/** Upgrades a blob of version `n` to version `n + 1`. Must not throw on odd data; validation runs afterwards. */
export type SaveMigration = (data: Blob) => Blob;

/**
 * v1 was progression only (the former `PlayerProgressData`, stored flat).
 * v2 nests it under `player`, adds `level` and `unlockedMissions`, and adds `settings`.
 */
export const migrateV1toV2: SaveMigration = (v1) => {
  const experience = typeof v1.experience === 'number' ? v1.experience : 0;
  const completed = Array.isArray(v1.completedMissions) ? v1.completedMissions : [];
  const {version: _version, ...progress} = v1;
  return {
    version: 2,
    player: {
      ...progress,
      level: levelForXp(experience),
      unlockedMissions: unlockedMissionIds(completed.filter((s): s is string => typeof s === 'string')),
    },
    settings: defaultSettings(),
  };
};

export const MIGRATIONS: Readonly<Record<number, SaveMigration>> = {1: migrateV1toV2};

export type MigrationResult = {ok: true; data: unknown; migrated: boolean} | {ok: false; error: string};

/** Runs each step from the blob's version up to `target`. Newer-than-known or unversioned data is rejected. */
export function migrateSave(raw: unknown, migrations: Readonly<Record<number, SaveMigration>> = MIGRATIONS, target: number = CURRENT_SAVE_VERSION): MigrationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {ok: false, error: 'save is not an object'};
  let data = raw as Blob;
  const version = data.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return {ok: false, error: 'save has no valid version'};
  if (version > target) return {ok: false, error: `save version ${version} is newer than supported ${target}`};
  const migrated = version < target;
  for (let v: number = version; v < target; v++) {
    const step = migrations[v];
    if (!step) return {ok: false, error: `no migration from version ${v}`};
    data = step(data);
    if (data.version !== v + 1) return {ok: false, error: `migration from ${v} produced version ${String(data.version)}`};
  }
  return {ok: true, data, migrated};
}
