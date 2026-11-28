import xpJson from './xpSources.json';

export interface XpSources {
  enemies: Readonly<Record<string, number>>;
  boss: number;
  objective: number;
}

export const XP_SOURCES: XpSources = xpJson as XpSources;

/** XP for one defeat (§10.2). Boss kills pay the boss amount regardless of type; unknown types pay 0. */
export function xpForEnemy(enemyType: string, boss = false, sources: XpSources = XP_SOURCES): number {
  if (boss) return sources.boss;
  return sources.enemies[enemyType] ?? 0;
}

export function xpForObjective(sources: XpSources = XP_SOURCES): number {
  return sources.objective;
}
