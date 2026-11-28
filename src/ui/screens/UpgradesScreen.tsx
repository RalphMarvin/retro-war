import {useMemo} from 'react';
import {computeAttributes} from '../../progression/PlayerAttributes';
import {UPGRADE_CATALOG, type UpgradeAttribute} from '../../progression/UpgradeCatalog';
import {type PurchaseFailure, Upgrades, nextCost} from '../../progression/Upgrades';
import {levelProgress, xpToNextLevel} from '../../progression/Leveling';
import type {SaveService} from '../../save/SaveService';
import {useSave} from '../useSave';
import {MenuLayout, PlayerStats} from './MenuLayout';

const REASON: Record<PurchaseFailure, string> = {
  unknown: 'Unavailable',
  level_too_low: 'Locked',
  max_level: 'MAX',
  insufficient_funds: 'Need $',
};

const pct = (v: number) => `${Math.round(v * 100)}%`;
const mult = (v: number) => `×${v.toFixed(2)}`;
const FORMAT: Record<UpgradeAttribute, (v: number) => string> = {
  maxHealth: (v) => `${Math.round(v)} HP`,
  armor: pct,
  reloadMultiplier: mult,
  damageMultiplier: mult,
  magazineMultiplier: mult,
  accuracy: pct,
};

export function UpgradesScreen({save, onBack}: {save: SaveService; onBack: () => void}) {
  useSave(save);
  const upgrades = useMemo(() => new Upgrades(save.progress, save), [save, save.progress]);
  const progress = save.progress;
  const attrs = computeAttributes(progress);
  const toNext = xpToNextLevel(progress.experience);
  return (
    <MenuLayout title="Upgrades" onBack={onBack} right={<PlayerStats level={progress.level} currency={progress.currency} />}>
      <div className="mb-3 max-w-xs font-mono text-xs">
        <div className="flex justify-between">
          <span>Level {progress.level}</span>
          <span className="text-white/60">{toNext > 0 ? `${toNext} XP to next` : 'MAX'}</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/20">
          <div className="h-full bg-amber-400" style={{width: `${levelProgress(progress.experience) * 100}%`}} />
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {UPGRADE_CATALOG.map((u) => {
          const owned = upgrades.levelOf(u.id);
          const check = upgrades.check(u.id);
          const fmt = FORMAT[u.attribute];
          const current = attrs[u.attribute];
          const label = check.ok ? `Buy $${check.cost}` : check.reason === 'level_too_low' ? `Level ${u.requiredLevel}` : REASON[check.reason];
          return (
            <div key={u.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/5 p-3">
              <div className="min-w-0 text-sm">
                <div className="font-bold">{u.name}</div>
                <div className="text-xs text-white/60">{u.description}</div>
                <div className="mt-1 font-mono text-xs text-white/80">
                  Lv {owned}/{u.maxLevel} · now {fmt(current)}
                  {owned < u.maxLevel && ` → ${fmt(current + u.value)}`}
                </div>
                <div className="font-mono text-[10px] text-white/50">
                  Requires level {u.requiredLevel}
                  {owned < u.maxLevel && ` · next $${nextCost(u, owned)}`}
                </div>
              </div>
              <button
                className="min-w-24 shrink-0 rounded bg-emerald-500 px-3 py-2 text-sm font-bold text-black disabled:bg-white/10 disabled:text-white/40"
                disabled={!check.ok}
                onClick={() => upgrades.purchase(u.id)}
              >
                {label}
              </button>
            </div>
          );
        })}
      </div>
    </MenuLayout>
  );
}
