import {missionName, missionUnlockedBy} from '../../mission/MissionInfo';
import type {MissionResults} from '../../mission/MissionRuntime';
import {levelProgress, xpToNextLevel} from '../../progression/Leveling';
import type {MissionPayout} from '../../progression/MissionProgressTracker';
import type {PlayerProgress} from '../../progression/PlayerProgress';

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
    ['Currency earned', `+${ok ? (payout?.currency ?? 0) : 0}`],
    ['Enemies defeated', String(results.enemiesDefeated)],
    ['Mission time', formatTime(results.timeSeconds)],
  ];
  const toNext = xpToNextLevel(progress.experience);
  const newMission = ok && payout && !payout.replay ? missionUnlockedBy(missionId) : null;
  const unlocked = [...(newMission ? [`Mission: ${missionName(newMission)}`] : []), ...(payout?.unlocks.map((u) => `${u.type}: ${u.id}`) ?? [])];

  return (
    <div className="scrollable absolute inset-0 z-20 flex flex-col items-center gap-2 bg-black/85 px-4 py-3 text-white">
      <div className="font-mono text-xs uppercase tracking-widest text-white/60">{results.missionName}</div>
      <div className={`font-mono text-3xl font-bold uppercase tracking-widest ${ok ? 'text-emerald-400' : 'text-red-400'}`}>
        {ok ? 'Mission complete' : 'Mission failed'}
      </div>
      {!ok && <div className="text-xs text-white/60">No rewards on failure. Your weapons and progress are safe.</div>}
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
        </div>
      )}
      {unlocked.length > 0 && (
        <div className="text-center font-mono text-xs text-amber-300">
          <div className="uppercase text-white/60">Newly unlocked</div>
          {unlocked.map((u) => (
            <div key={u}>{u}</div>
          ))}
        </div>
      )}
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {ok && (
          <button className="rounded-lg bg-emerald-500 px-6 py-2.5 font-bold text-black" onClick={onContinue}>
            CONTINUE
          </button>
        )}
        <button className={`rounded-lg px-6 py-2.5 font-bold ${ok ? 'bg-white/10' : 'bg-emerald-500 text-black'}`} onClick={onReplay}>
          {ok ? 'REPLAY' : 'RESTART'}
        </button>
        <button className="rounded-lg bg-white/10 px-6 py-2.5 font-bold" onClick={onUpgrades}>
          UPGRADES
        </button>
        <button className="rounded-lg bg-white/10 px-6 py-2.5 font-bold" onClick={onMenu}>
          MENU
        </button>
      </div>
    </div>
  );
}
