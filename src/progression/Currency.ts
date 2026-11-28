import economyJson from './economy.json';

export interface ReplayRules {
  xpMultiplier: number;
  currencyMultiplier: number;
}

export const REPLAY_RULES: ReplayRules = economyJson.replay;

/** Currency paid for a mission; replays are scaled by the configured multiplier. */
export function currencyReward(base: number, replay: boolean, rules: ReplayRules = REPLAY_RULES): number {
  return Math.max(0, Math.round(base * (replay ? rules.currencyMultiplier : 1)));
}

export function xpReward(base: number, replay: boolean, rules: ReplayRules = REPLAY_RULES): number {
  return Math.max(0, Math.round(base * (replay ? rules.xpMultiplier : 1)));
}

export function canAfford(balance: number, cost: number): boolean {
  return Number.isFinite(cost) && cost >= 0 && balance >= cost;
}
