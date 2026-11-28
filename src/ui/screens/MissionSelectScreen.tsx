import {campaignMissions} from '../../mission/MissionInfo';
import {type MissionStatus, missionStatus} from '../../mission/MissionUnlocks';
import type {SaveService} from '../../save/SaveService';
import {useSave} from '../useSave';
import {MenuLayout, PlayerStats} from './MenuLayout';

const STATUS_LABEL: Record<MissionStatus, string> = {locked: 'Locked', available: 'Unlocked', completed: 'Completed'};
const STATUS_STYLE: Record<MissionStatus, string> = {
  locked: 'bg-white/10 text-white/50',
  available: 'bg-sky-500/30 text-sky-200',
  completed: 'bg-emerald-500/30 text-emerald-200',
};

interface MissionSelectScreenProps {
  save: SaveService;
  onStart: (missionId: string) => void;
  onBack: () => void;
}

export function MissionSelectScreen({save, onStart, onBack}: MissionSelectScreenProps) {
  useSave(save);
  const completed = save.progress.completedMissions;
  return (
    <MenuLayout title="Missions" onBack={onBack} right={<PlayerStats level={save.progress.level} currency={save.progress.currency} />}>
      <div className="grid gap-3 sm:grid-cols-3">
        {campaignMissions().map((m) => {
          const status = missionStatus(m.id, completed);
          const locked = status === 'locked';
          return (
            <section key={m.id} className={`flex flex-col gap-2 rounded-lg border border-white/10 bg-white/5 p-3 ${locked ? 'opacity-60' : ''}`}>
              <div className="font-mono text-xs uppercase text-white/60">Mission {m.number}</div>
              <h2 className="text-lg font-bold">{m.name}</h2>
              <div className="flex flex-wrap gap-2 text-xs font-bold uppercase">
                <span className="rounded bg-amber-500/30 px-2 py-0.5 text-amber-200">{m.difficulty}</span>
                <span className={`rounded px-2 py-0.5 ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>
              </div>
              <p className="flex-1 text-sm text-white/70">{m.description}</p>
              <button
                className="rounded bg-emerald-500 px-4 py-2 font-bold text-black disabled:bg-white/10 disabled:text-white/40"
                disabled={locked}
                onClick={() => onStart(m.id)}
              >
                {status === 'completed' ? 'Replay mission' : locked ? 'Locked' : 'Start mission'}
              </button>
            </section>
          );
        })}
      </div>
    </MenuLayout>
  );
}
