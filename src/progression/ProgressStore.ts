import {PlayerProgress} from './PlayerProgress';

export interface ProgressStore {
  load(): PlayerProgress;
  save(progress: PlayerProgress): void;
}

export class MemoryProgressStore implements ProgressStore {
  private data: string | null = null;

  load(): PlayerProgress {
    return this.data ? PlayerProgress.fromJSON(JSON.parse(this.data)) : new PlayerProgress();
  }

  save(progress: PlayerProgress): void {
    this.data = JSON.stringify(progress);
  }
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export const PROGRESS_KEY = 'retro-war.progress.v1';

/** Corrupt or unavailable storage degrades to fresh progress rather than crashing the game. */
export class LocalProgressStore implements ProgressStore {
  constructor(
    private readonly storage: StorageLike | null = typeof localStorage === 'undefined' ? null : localStorage,
    private readonly key = PROGRESS_KEY,
  ) {}

  load(): PlayerProgress {
    try {
      const raw = this.storage?.getItem(this.key);
      return raw ? PlayerProgress.fromJSON(JSON.parse(raw)) : new PlayerProgress();
    } catch {
      return new PlayerProgress();
    }
  }

  save(progress: PlayerProgress): void {
    try {
      this.storage?.setItem(this.key, JSON.stringify(progress));
    } catch {
      /* quota or privacy mode: progress simply isn't persisted */
    }
  }
}
