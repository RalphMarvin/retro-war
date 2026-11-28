import {useMemo} from 'react';
import {computeAttributes} from '../../progression/PlayerAttributes';
import {UPGRADE_CATALOG, type UpgradeAttribute} from '../../progression/UpgradeCatalog';
import {type PurchaseFailure, Upgrades, nextCost} from '../../progression/Upgrades';
import {levelProgress, xpToNextLevel} from '../../progression/Leveling';
import type {SaveService} from '../../save/SaveService';
import {GameButton, Panel, StatBar} from '../components';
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
  const xpPct = levelProgress(progress.experience) * 100;

  return (
    <MenuLayout title="Upgrades" onBack={onBack} right={<PlayerStats level={progress.level} currency={progress.currency} />}>
      <Panel className="mb-3.5 max-w-xs p-3">
        <StatBar
          label={`Clearance LVL ${progress.level}`}
          value={xpPct}
          max={100}
          segments={10}
          tone="amber"
          displayValue={toNext > 0 ? `${toNext} XP` : 'MAX'}
        />
      </Panel>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {UPGRADE_CATALOG.map((u) => {
          const owned = upgrades.levelOf(u.id);
          const check = upgrades.check(u.id);
          const fmt = FORMAT[u.attribute];
          const current = attrs[u.attribute];
          const label = check.ok ? `Buy $${check.cost}` : check.reason === 'level_too_low' ? `LVL ${u.requiredLevel}` : REASON[check.reason];
          return (
            <Panel key={u.id} accent={check.ok ? 'amber' : 'none'} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0 text-sm">
                <div className="font-display font-bold uppercase tracking-wider text-ink">{u.name}</div>
                <div className="text-xs text-ink-muted">{u.description}</div>
                <div className="mt-1 font-mono text-xs text-ink">
                  LV {owned}/{u.maxLevel} · <span className="text-accent-bright">{fmt(current)}</span>
                  {owned < u.maxLevel && <span className="text-ink-muted"> → {fmt(current + u.value)}</span>}
                </div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                  Req LVL {u.requiredLevel}
                  {owned < u.maxLevel && ` · Next $${nextCost(u, owned)}`}
                </div>
              </div>
              <GameButton
                variant={check.ok ? 'primary' : 'secondary'}
                size="sm"
                className="min-w-24 shrink-0 justify-center"
                disabled={!check.ok}
                onClick={() => upgrades.purchase(u.id)}
              >
                {label}
              </GameButton>
            </Panel>
          );
        })}
      </div>
    </MenuLayout>
  );
}
