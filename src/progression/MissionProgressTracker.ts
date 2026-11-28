import type {GameEvents} from '../core/GameEvents';
import {currencyReward, xpReward} from './Currency';
import {xpForEnemy, xpForObjective} from './Experience';
import type {UnlockEntry} from './LevelTable';
import type {PlayerProgress} from './PlayerProgress';
import type {ProgressStore} from './ProgressStore';

export interface MissionPayout {
  experience: number;
  currency: number;
  killXp: number;
  objectiveXp: number;
  missionXp: number;
  replay: boolean;
  levelBefore: number;
  levelAfter: number;
  levelUp: boolean;
  unlocks: UnlockEntry[];
}

export interface MissionRewardsInput {
  missionId: string;
  /** Completion bonus from the mission definition (§21), added on top of kill/objective XP. */
  experience: number;
  currency: number;
}

/**
 * Accumulates mission-scoped XP from events and commits it to persistent progress
 * only on completion. A failed or abandoned run is discarded and pays nothing (§9.5).
 */
export class MissionProgressTracker {
  killXp = 0;
  objectiveXp = 0;
  payout: MissionPayout | null = null;
  private readonly offs: (() => void)[];
  private readonly seenObjectives = new Set<string>();

  constructor(
    events: GameEvents,
    private readonly progress: PlayerProgress,
    private readonly store: ProgressStore,
    private readonly rewards: MissionRewardsInput,
  ) {
    this.offs = [
      events.on('enemyDefeated', (e) => {
        this.killXp += xpForEnemy(e.enemyType, !!e.boss);
      }),
      events.on('objectiveCompleted', ({id}) => {
        if (this.seenObjectives.has(id)) return;
        this.seenObjectives.add(id);
        this.objectiveXp += xpForObjective();
      }),
      events.on('missionCompleted', () => this.commit()),
    ];
  }

  private commit(): void {
    if (this.payout) return;
    const {missionId, experience, currency} = this.rewards;
    const replay = this.progress.hasCompleted(missionId);
    const xp = xpReward(this.killXp + this.objectiveXp + experience, replay);
    const cash = currencyReward(currency, replay);
    const levelBefore = this.progress.level;
    const up = this.progress.addExperience(xp);
    this.progress.addCurrency(cash);
    if (!replay) this.progress.completedMissions.push(missionId);
    this.store.save(this.progress);
    this.payout = {
      experience: xp,
      currency: cash,
      killXp: this.killXp,
      objectiveXp: this.objectiveXp,
      missionXp: experience,
      replay,
      levelBefore,
      levelAfter: this.progress.level,
      levelUp: !!up,
      unlocks: up?.unlocks ?? [],
    };
  }

  dispose(): void {
    this.offs.forEach((o) => o());
    this.offs.length = 0;
  }
}
