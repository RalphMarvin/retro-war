import {MISSION_JSON} from './MissionCatalog';
import type {MissionDefinition} from './MissionDefinition';
import {CAMPAIGN_ORDER, difficultyLabel} from './MissionUnlocks';

export interface MissionInfo {
  id: string;
  /** 1-based position in the campaign. */
  number: number;
  name: string;
  description: string;
  difficulty: string;
}

export function missionName(id: string): string {
  return (MISSION_JSON[id] as MissionDefinition | undefined)?.name ?? id;
}

export function campaignMissions(order: readonly string[] = CAMPAIGN_ORDER): MissionInfo[] {
  return order.map((id, i) => {
    const def = MISSION_JSON[id] as MissionDefinition;
    return {id, number: i + 1, name: def.name, description: def.description, difficulty: difficultyLabel(def.difficulty)};
  });
}

/** The mission a first-time completion of `id` unlocks, if any. */
export function missionUnlockedBy(id: string, order: readonly string[] = CAMPAIGN_ORDER): string | null {
  const i = order.indexOf(id);
  return i >= 0 && i + 1 < order.length ? order[i + 1] : null;
}
