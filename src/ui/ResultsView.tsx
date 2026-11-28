import type {MissionResults} from '../mission/MissionRuntime';

function formatTime(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface ResultsViewProps {
  results: MissionResults;
  onRestart: () => void;
}

/** Basic end-of-mission summary (§9.4); the full results UI comes later. */
export function ResultsView({results, onRestart}: ResultsViewProps) {
  const ok = results.status === 'completed';
  const rows: [string, string][] = [
    ['XP earned', `+${results.experience}`],
    ['Currency earned', `+${results.currency}`],
    ['Enemies defeated', String(results.enemiesDefeated)],
    ['Time', formatTime(results.timeSeconds)],
  ];
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/80 text-white">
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
      {results.unlocks.length > 0 && (
        <div className="font-mono text-xs text-amber-300">Unlocked: {results.unlocks.join(', ')}</div>
      )}
      <button className="mt-2 rounded-lg bg-emerald-500 px-8 py-3 text-lg font-bold text-black" onClick={onRestart}>
        {ok ? 'PLAY AGAIN' : 'RESTART'}
      </button>
    </div>
  );
}
