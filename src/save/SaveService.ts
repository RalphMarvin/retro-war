import type {PlayerProgress} from '../progression/PlayerProgress';
import type {ProgressStore} from '../progression/ProgressStore';
import {type GameSettings, sanitizeSettings} from './GameSettings';
import type {KeyValueStorage} from './KeyValueStorage';
import {CORRUPT_SUFFIX, LEGACY_SAVE_KEYS, SAVE_KEY, type SaveGame, defaultSave, fromProgress, toProgress, validateSave} from './SaveData';
import {migrateSave} from './SaveMigrations';

export type LoadOutcome = 'loaded' | 'created' | 'migrated' | 'recovered';

export type SaveListener = () => void;

/**
 * Loads, validates, migrates and writes the save. Call `init()` once at boot; afterwards reads are
 * synchronous (an in-memory copy) and writes are queued so they land in order.
 * Persistent progress lives here; per-mission runtime state never does.
 * Implements `ProgressStore` so existing purchase/reward code saves through it unchanged.
 */
export class SaveService implements ProgressStore {
  /** Shared, live progress. UI and sessions all mutate this one instance, then call `save()`. */
  progress: PlayerProgress = toProgress(defaultSave());
  private _settings: GameSettings = defaultSave().settings;
  outcome: LoadOutcome = 'created';
  lastError: string | null = null;
  private queue: Promise<void> = Promise.resolve();
  private readonly listeners = new Set<SaveListener>();

  constructor(
    private readonly storage: KeyValueStorage,
    private readonly key: string = SAVE_KEY,
    private readonly legacyKeys: readonly string[] = LEGACY_SAVE_KEYS,
  ) {}

  get settings(): GameSettings {
    return this._settings;
  }

  get corruptKey(): string {
    return this.key + CORRUPT_SUFFIX;
  }

  /** Never rejects: any failure falls back to a fresh default save. */
  async init(): Promise<LoadOutcome> {
    let raw: string | null = null;
    let sourceKey = this.key;
    try {
      raw = await this.storage.getItem(this.key);
      for (const legacy of this.legacyKeys) {
        if (raw !== null) break;
        raw = await this.storage.getItem(legacy);
        sourceKey = legacy;
      }
    } catch (e) {
      this.lastError = `read failed: ${(e as Error).message}`;
      return this.adopt(defaultSave(), 'created');
    }
    if (raw === null) return this.adopt(defaultSave(), 'created');

    const result = this.parse(raw);
    if (result.ok) {
      const migrated = result.migrated || sourceKey !== this.key;
      this.adopt(result.save, migrated ? 'migrated' : 'loaded');
      if (migrated) this.persist();
      return this.outcome;
    }

    this.lastError = result.error;
    // Keep the unreadable blob so it can be inspected or restored; the player continues on a fresh save.
    try {
      await this.storage.setItem(this.corruptKey, raw);
    } catch {
      /* nothing more we can do */
    }
    return this.adopt(defaultSave(), 'recovered');
  }

  private parse(raw: string): {ok: true; save: SaveGame; migrated: boolean} | {ok: false; error: string} {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return {ok: false, error: 'save is not valid JSON'};
    }
    const migrated = migrateSave(json);
    if (!migrated.ok) return migrated;
    const valid = validateSave(migrated.data);
    return valid.ok ? {ok: true, save: valid.save, migrated: migrated.migrated} : valid;
  }

  private adopt(save: SaveGame, outcome: LoadOutcome): LoadOutcome {
    this.progress = toProgress(save);
    this._settings = save.settings;
    this.outcome = outcome;
    this.emit();
    return outcome;
  }

  /** ProgressStore: the shared progress instance. */
  load(): PlayerProgress {
    return this.progress;
  }

  /** Queues a write of the current progress and settings. Call after missions, purchases and unlocks. */
  save(progress: PlayerProgress = this.progress): void {
    this.progress = progress;
    this.persist();
    this.emit();
  }

  updateSettings(patch: Partial<GameSettings>): GameSettings {
    this._settings = sanitizeSettings({...this._settings, ...patch});
    this.persist();
    this.emit();
    return this._settings;
  }

  /** Resolves once every queued write has finished. */
  flush(): Promise<void> {
    return this.queue;
  }

  subscribe(listener: SaveListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }

  private persist(): void {
    const payload = JSON.stringify(fromProgress(this.progress, this._settings));
    this.queue = this.queue
      .then(() => this.storage.setItem(this.key, payload))
      .then(() => Promise.all(this.legacyKeys.map((k) => this.storage.removeItem(k))))
      .then(() => undefined)
      .catch((e: Error) => {
        this.lastError = `write failed: ${e.message}`;
      });
  }
}
