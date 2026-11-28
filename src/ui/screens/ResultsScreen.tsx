import {missionName, missionUnlockedBy} from '../../mission/MissionInfo';
import type {MissionResults} from '../../mission/MissionRuntime';
import {levelProgress, xpToNextLevel} from '../../progression/Leveling';
import type {MissionPayout} from '../../progression/MissionProgressTracker';
import type {PlayerProgress} from '../../progression/PlayerProgress';
import {Badge, GameButton, Panel, StatBar, useMenuNavigation} from '../components';

function formatTime(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface ResultsScreenProps {
  missionId: string;
  results: MissionResults;
  /** Rewards actually banked; null on failure, which pays nothing. */
  payout: MissionPayout | null;
  progress: PlayerProgress;
  onContinue: () => void;
  onReplay: () => void;
  onUpgrades: () => void;
  onMenu: () => void;
}

export function ResultsScreen({missionId, results, payout, progress, onContinue, onReplay, onUpgrades, onMenu}: ResultsScreenProps) {
  const ok = results.status === 'completed';
  const rows: [string, string][] = [
    ['XP earned', `+${ok ? (payout?.experience ?? 0) : 0}`],
    ['Credits earned', `+${ok ? (payout?.currency ?? 0) : 0}`],
    ['Hostiles neutralized', String(results.enemiesDefeated)],
    ['Mission time', formatTime(results.timeSeconds)],
  ];
  const toNext = xpToNextLevel(progress.experience);
  const newMission = ok && payout && !payout.replay ? missionUnlockedBy(missionId) : null;
  const unlocked = [...(newMission ? [`Mission: ${missionName(newMission)}`] : []), ...(payout?.unlocks.map((u) => `${u.type}: ${u.id}`) ?? [])];

  const actions: {label: string; action: () => void; primary?: boolean}[] = [
    ...(ok ? [{label: 'Continue', action: onContinue, primary: true}] : []),
    {label: ok ? 'Replay' : 'Restart', action: onReplay, primary: !ok},
    {label: 'Upgrades', action: onUpgrades},
    {label: 'Menu', action: onMenu},
  ];
  const {bindItem} = useMenuNavigation({
    count: actions.length,
    onSelect: (i) => actions[i]?.action(),
    onBack: onMenu,
  });

  return (
    <div className="scrollable absolute inset-0 z-20 flex items-center justify-center bg-void/90 p-4 text-ink backdrop-blur-xs">
      <div aria-hidden="true" className="bg-scanlines pointer-events-none absolute inset-0 opacity-50" />
      <Panel accent={ok ? 'amber' : 'danger'} className="relative z-10 flex w-full max-w-md animate-panel-in flex-col items-center gap-3 p-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-ink-muted">{results.missionName}</div>
        <h2
          className={`font-display text-3xl font-bold uppercase tracking-[0.22em] ${
            ok ? 'text-accent-bright text-glow-accent' : 'text-danger-bright text-glow-danger'
          }`}
        >
          {ok ? 'Mission Complete' : 'Mission Failed'}
        </h2>
        {!ok && <div className="font-mono text-xs text-ink-muted">No rewards banked. Loadout & progress preserved.</div>}

        <dl className="grid w-full grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-y border-white/15 py-2.5 font-mono text-xs">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="uppercase text-ink-muted">{k}</dt>
              <dd className="text-right font-bold tabular-nums text-ink">{v}</dd>
            </div>
          ))}
        </dl>

        <StatBar
          className="w-full"
          label={`Clearance LVL ${progress.level}`}
          value={levelProgress(progress.experience) * 100}
          max={100}
          segments={10}
          tone="amber"
          displayValue={toNext > 0 ? `${toNext} XP TO NEXT` : 'MAX'}
        />

        {payout?.levelUp && (
          <Badge tone="amber">
            LEVEL UP // {payout.levelBefore} → {payout.levelAfter}
          </Badge>
        )}

        {unlocked.length > 0 && (
          <div className="w-full border border-accent/35 bg-accent/10 p-2 text-center font-mono text-xs text-accent-bright clip-corner-sm">
            <div className="text-[10px] uppercase tracking-[0.2em] text-ink-muted">Unlocked</div>
            {unlocked.map((u) => (
              <div key={u}>{u}</div>
            ))}
          </div>
        )}

        <div className="mt-1 flex w-full flex-wrap justify-center gap-2">
          {actions.map((item, idx) => (
            <GameButton
              key={item.label}
              variant={item.primary ? 'primary' : 'secondary'}
              size="sm"
              onClick={item.action}
              {...bindItem(idx)}
            >
              {item.label}
            </GameButton>
          ))}
        </div>
      </Panel>
    </div>
  );
}
