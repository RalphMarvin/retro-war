import {LEVEL_TABLE, type LevelTableData, type UnlockEntry} from './LevelTable';

export interface LevelUp {
  fromLevel: number;
  toLevel: number;
  levelsGained: number;
  /** Everything newly unlocked by the levels passed through. */
  unlocks: UnlockEntry[];
}

export function maxLevel(table: LevelTableData = LEVEL_TABLE): number {
  return table.xpThresholds.length;
}

/** Highest level whose threshold is <= xp (clamped to the cap). */
export function levelForXp(xp: number, table: LevelTableData = LEVEL_TABLE): number {
  let level = 1;
  for (let i = 1; i < table.xpThresholds.length; i++) {
    if (xp >= table.xpThresholds[i]) level = i + 1;
  }
  return level;
}

/** XP still needed for the next level; 0 at the cap. */
export function xpToNextLevel(xp: number, table: LevelTableData = LEVEL_TABLE): number {
  const level = levelForXp(xp, table);
  return level >= maxLevel(table) ? 0 : table.xpThresholds[level] - xp;
}

/** 0..1 progress through the current level; 1 at the cap. */
export function levelProgress(xp: number, table: LevelTableData = LEVEL_TABLE): number {
  const level = levelForXp(xp, table);
  if (level >= maxLevel(table)) return 1;
  const lo = table.xpThresholds[level - 1];
  const hi = table.xpThresholds[level];
  return (xp - lo) / (hi - lo);
}

export function unlocksForLevel(level: number, table: LevelTableData = LEVEL_TABLE): UnlockEntry[] {
  return table.unlocks.filter((u) => u.level === level);
}

export function unlocksUpTo(level: number, table: LevelTableData = LEVEL_TABLE): UnlockEntry[] {
  return table.unlocks.filter((u) => u.level <= level);
}

/** Detects level-ups when `gained` XP is added to `xp`. Returns null if the level is unchanged. */
export function detectLevelUp(xp: number, gained: number, table: LevelTableData = LEVEL_TABLE): LevelUp | null {
  const fromLevel = levelForXp(xp, table);
  const toLevel = levelForXp(xp + Math.max(0, gained), table);
  if (toLevel <= fromLevel) return null;
  const unlocks = table.unlocks.filter((u) => u.level > fromLevel && u.level <= toLevel);
  return {fromLevel, toLevel, levelsGained: toLevel - fromLevel, unlocks};
}
