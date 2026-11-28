import {canAfford} from './Currency';
import {type LevelUp, detectLevelUp, levelForXp, unlocksUpTo} from './Leveling';

/** Persistent progression (§14, §20.5). Never holds per-mission runtime state. */
export interface PlayerProgressData {
  version: 1;
  experience: number;
  currency: number;
  purchasedUpgrades: string[];
  unlockedWeapons: string[];
  unlockedAbilities: string[];
  completedMissions: string[];
}

export class PlayerProgress {
  experience = 0;
  currency = 0;
  /** One entry per purchased level: buying `health` twice stores `health` twice. */
  purchasedUpgrades: string[] = [];
  unlockedWeapons: string[] = [];
  unlockedAbilities: string[] = [];
  completedMissions: string[] = [];

  constructor() {
    this.syncUnlocks();
  }

  get level(): number {
    return levelForXp(this.experience);
  }

  /** Adds XP and returns the level-up it caused, if any. Unlocks are granted immediately. */
  addExperience(amount: number): LevelUp | null {
    if (!(amount > 0)) return null;
    const up = detectLevelUp(this.experience, amount);
    this.experience += amount;
    this.syncUnlocks();
    return up;
  }

  addCurrency(amount: number): void {
    if (amount > 0) this.currency += amount;
  }

  /** Returns false (and changes nothing) if the balance is too low. */
  spendCurrency(cost: number): boolean {
    if (!canAfford(this.currency, cost)) return false;
    this.currency -= cost;
    return true;
  }

  upgradeLevel(upgradeId: string): number {
    return this.purchasedUpgrades.filter((id) => id === upgradeId).length;
  }

  hasCompleted(missionId: string): boolean {
    return this.completedMissions.includes(missionId);
  }

  /** Re-derives level-based unlocks; safe to call repeatedly. */
  syncUnlocks(): void {
    for (const u of unlocksUpTo(this.level)) {
      if (u.type === 'weapon' && !this.unlockedWeapons.includes(u.id)) this.unlockedWeapons.push(u.id);
      if (u.type === 'ability' && !this.unlockedAbilities.includes(u.id)) this.unlockedAbilities.push(u.id);
    }
  }

  toJSON(): PlayerProgressData {
    return {
      version: 1,
      experience: this.experience,
      currency: this.currency,
      purchasedUpgrades: [...this.purchasedUpgrades],
      unlockedWeapons: [...this.unlockedWeapons],
      unlockedAbilities: [...this.unlockedAbilities],
      completedMissions: [...this.completedMissions],
    };
  }

  /** Tolerant of missing/garbled fields; anything unusable falls back to a fresh value. */
  static fromJSON(raw: unknown): PlayerProgress {
    const p = new PlayerProgress();
    if (!raw || typeof raw !== 'object') return p;
    const d = raw as Partial<PlayerProgressData>;
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
    const strs = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
    p.experience = num(d.experience);
    p.currency = num(d.currency);
    p.purchasedUpgrades = strs(d.purchasedUpgrades);
    p.unlockedWeapons = strs(d.unlockedWeapons);
    p.unlockedAbilities = strs(d.unlockedAbilities);
    p.completedMissions = strs(d.completedMissions);
    p.syncUnlocks();
    return p;
  }
}
