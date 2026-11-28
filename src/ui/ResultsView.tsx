import {useState} from 'react';
import type {MissionResults} from '../mission/MissionRuntime';
import type {MissionPayout} from '../progression/MissionProgressTracker';
import type {PlayerProgress} from '../progression/PlayerProgress';
import {UPGRADE_CATALOG} from '../progression/UpgradeCatalog';
import {type PurchaseFailure, type Upgrades, nextCost} from '../progression/Upgrades';
import {levelProgress, xpToNextLevel} from '../progression/Leveling';

function formatTime(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const REASON: Record<PurchaseFailure, string> = {
  unknown: 'Unavailable',
  level_too_low: 'Locked',
  max_level: 'MAX',
  insufficient_funds: 'Not enough',
};

interface ResultsViewProps {
  results: MissionResults;
  payout: MissionPayout | null;
  progress: PlayerProgress;
  upgrades: Upgrades;
  onRestart: () => void;
}

/** End-of-mission summary (§9.4) with banked rewards, level progress and the upgrade shop (§10.4). */
export function ResultsView({results, payout, progress, upgrades, onRestart}: ResultsViewProps) {
  const [, refresh] = useState(0);
  const ok = results.status === 'completed';
  const rows: [string, string][] = [
    ['XP earned', `+${payout?.experience ?? results.experience}`],
    ['Currency earned', `+${payout?.currency ?? results.currency}`],
    ['Enemies defeated', String(results.enemiesDefeated)],
    ['Time', formatTime(results.timeSeconds)],
  ];
  const toNext = xpToNextLevel(progress.experience);
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-black/80 py-3 text-white">
      <div className="font-mono text-xs uppercase tracking-widest text-white/60">{results.missionName}</div>
      <div className={`font-mono text-3xl font-bold uppercase tracking-widest ${ok ? 'text-emerald-400' : 'text-red-400'}`}>
        {ok ? 'Mission complete' : 'Mission failed'}
      </div>
      <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 font-mono text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-white/60">{k}</dt>
            <dd className="text-right tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="w-56 font-mono text-xs">
        <div className="flex justify-between">
          <span>Level {progress.level}</span>
          <span className="text-white/60">{toNext > 0 ? `${toNext} XP to next` : 'MAX'}</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/20">
          <div className="h-full bg-amber-400" style={{width: `${levelProgress(progress.experience) * 100}%`}} />
        </div>
      </div>
      {payout?.levelUp && (
        <div className="font-mono text-sm font-bold text-amber-300">
          LEVEL UP! {payout.levelBefore} → {payout.levelAfter}
          {payout.unlocks.length > 0 && <span className="block text-xs font-normal">Unlocked: {payout.unlocks.map((u) => u.id).join(', ')}</span>}
        </div>
      )}
      {results.unlocks.length > 0 && <div className="font-mono text-xs text-amber-300">Unlocked: {results.unlocks.join(', ')}</div>}

      <div className="w-72 font-mono text-xs">
        <div className="mb-1 flex justify-between uppercase text-white/60">
          <span>Upgrades</span>
          <span className="tabular-nums text-emerald-300">${progress.currency}</span>
        </div>
        <div className="flex flex-col gap-1">
          {UPGRADE_CATALOG.map((u) => {
            const owned = upgrades.levelOf(u.id);
            const check = upgrades.check(u.id);
            const label = check.ok ? `$${check.cost}` : check.reason === 'level_too_low' ? `Lv ${u.requiredLevel}` : REASON[check.reason];
            return (
              <div key={u.id} className="flex items-center justify-between gap-2 rounded bg-white/10 px-2 py-1">
                <div>
                  <div>{u.name}</div>
                  <div className="text-[10px] text-white/50">
                    {owned}/{u.maxLevel}
                    {owned < u.maxLevel && check.ok === false && check.reason !== 'level_too_low' ? ` · next $${nextCost(u, owned)}` : ''}
                  </div>
                </div>
                <button
                  className="min-w-16 rounded bg-emerald-500 px-2 py-1 font-bold text-black disabled:bg-white/20 disabled:text-white/50"
                  disabled={!check.ok}
                  onClick={() => {
                    upgrades.purchase(u.id);
                    refresh((n) => n + 1);
                  }}
                >
                  {label}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <button className="mt-2 rounded-lg bg-emerald-500 px-8 py-3 text-lg font-bold text-black" onClick={onRestart}>
        {ok ? 'PLAY AGAIN' : 'RESTART'}
      </button>
    </div>
  );
}
