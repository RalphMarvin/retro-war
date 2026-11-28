import type {PlayerProgress} from './PlayerProgress';
import type {ProgressStore} from './ProgressStore';
import {UPGRADE_CATALOG, type UpgradeDefinition, getUpgrade} from './UpgradeCatalog';

export type PurchaseFailure = 'unknown' | 'level_too_low' | 'max_level' | 'insufficient_funds';

export type PurchaseCheck = {ok: true; cost: number} | {ok: false; reason: PurchaseFailure};

/** Price of the next level of `def` given how many levels are already owned. */
export function nextCost(def: UpgradeDefinition, owned: number): number {
  return def.cost + (def.costStep ?? 0) * owned;
}

/** Purchase rules (§10.4). Upgrades persist: every successful purchase is saved. */
export class Upgrades {
  constructor(
    private readonly progress: PlayerProgress,
    private readonly store: ProgressStore,
    private readonly catalog: readonly UpgradeDefinition[] = UPGRADE_CATALOG,
  ) {}

  levelOf(id: string): number {
    return this.progress.upgradeLevel(id);
  }

  check(id: string): PurchaseCheck {
    const def = getUpgrade(id, this.catalog);
    if (!def) return {ok: false, reason: 'unknown'};
    if (this.progress.level < def.requiredLevel) return {ok: false, reason: 'level_too_low'};
    const owned = this.levelOf(id);
    if (owned >= def.maxLevel) return {ok: false, reason: 'max_level'};
    const cost = nextCost(def, owned);
    if (this.progress.currency < cost) return {ok: false, reason: 'insufficient_funds'};
    return {ok: true, cost};
  }

  /** Validates, charges and records one level. Nothing changes on failure. */
  purchase(id: string): PurchaseCheck {
    const result = this.check(id);
    if (!result.ok) return result;
    this.progress.spendCurrency(result.cost);
    this.progress.purchasedUpgrades.push(id);
    this.store.save(this.progress);
    return result;
  }
}
