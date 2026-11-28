import type {MissionDefinition} from './MissionDefinition';

export interface EarnedRewards {
  experience: number;
  currency: number;
  unlocks: string[];
}

export const NO_REWARDS: EarnedRewards = Object.freeze({experience: 0, currency: 0, unlocks: Object.freeze([]) as unknown as string[]});

/** Rewards are paid only for a completed mission; failure earns nothing (§9.5). */
export function computeRewards(def: MissionDefinition, outcome: 'completed' | 'failed' | 'in_progress'): EarnedRewards {
  if (outcome !== 'completed') return NO_REWARDS;
  return {experience: def.rewards.experience, currency: def.rewards.currency, unlocks: [...(def.rewards.unlocks ?? [])]};
}
