import campaign from './campaign.json';

/** Campaign order: mission N+1 unlocks when mission N is completed. */
export const CAMPAIGN_ORDER: readonly string[] = campaign;

export const DIFFICULTY_LABELS: Readonly<Record<number, string>> = {1: 'Easy', 2: 'Medium', 3: 'Hard'};

export function difficultyLabel(difficulty: number): string {
  return DIFFICULTY_LABELS[difficulty] ?? `Level ${difficulty}`;
}

export type MissionStatus = 'locked' | 'available' | 'completed';

/** The first mission is always open; each later one needs its predecessor completed. */
export function unlockedMissionIds(completed: readonly string[], order: readonly string[] = CAMPAIGN_ORDER): string[] {
  const out: string[] = [];
  for (let i = 0; i < order.length; i++) {
    if (i === 0 || completed.includes(order[i - 1])) out.push(order[i]);
    else break;
  }
  return out;
}

export function isMissionUnlocked(id: string, completed: readonly string[], order: readonly string[] = CAMPAIGN_ORDER): boolean {
  return unlockedMissionIds(completed, order).includes(id);
}

export function missionStatus(id: string, completed: readonly string[], order: readonly string[] = CAMPAIGN_ORDER): MissionStatus {
  if (completed.includes(id)) return 'completed';
  return isMissionUnlocked(id, completed, order) ? 'available' : 'locked';
}

/** What "Play" starts: the first unlocked, uncompleted mission, else the last mission (replay). */
export function nextMissionId(completed: readonly string[], order: readonly string[] = CAMPAIGN_ORDER): string {
  return order.find((id) => missionStatus(id, completed, order) === 'available') ?? order[order.length - 1];
}
