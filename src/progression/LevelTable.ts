import levelsJson from './levels.json';

export type UnlockType = 'weapon' | 'upgrade' | 'ability' | 'improvement' | 'slot';

export interface UnlockEntry {
  level: number;
  type: UnlockType;
  id: string;
}

export interface LevelTableData {
  /** Cumulative XP needed to reach level `index + 1`. Strictly increasing from 0. */
  xpThresholds: readonly number[];
  unlocks: readonly UnlockEntry[];
}

export function validateLevelTable(t: LevelTableData): void {
  const fail = (msg: string): never => {
    throw new Error(`Invalid level table: ${msg}`);
  };
  if (t.xpThresholds.length < 1 || t.xpThresholds[0] !== 0) fail('first threshold must be 0');
  for (let i = 1; i < t.xpThresholds.length; i++) {
    if (!(t.xpThresholds[i] > t.xpThresholds[i - 1])) fail(`threshold ${i + 1} must exceed the previous one`);
  }
  for (const u of t.unlocks) {
    if (!Number.isInteger(u.level) || u.level < 1 || u.level > t.xpThresholds.length) fail(`unlock "${u.id}" has level ${u.level} outside 1..${t.xpThresholds.length}`);
    if (!u.id) fail('unlock missing id');
  }
}

export const LEVEL_TABLE: LevelTableData = levelsJson as LevelTableData;
validateLevelTable(LEVEL_TABLE);

export const MAX_LEVEL = LEVEL_TABLE.xpThresholds.length;
