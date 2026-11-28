import {campaignMissions} from '../../mission/MissionInfo';
import {type MissionStatus, missionStatus} from '../../mission/MissionUnlocks';
import type {SaveService} from '../../save/SaveService';
import {Badge, type BadgeTone, GameButton, Panel} from '../components';
import {useSave} from '../useSave';
import {MenuLayout, PlayerStats} from './MenuLayout';

const STATUS_LABEL: Record<MissionStatus, string> = {locked: 'Locked', available: 'Unlocked', completed: 'Completed'};
const STATUS_TONE: Record<MissionStatus, BadgeTone> = {
  locked: 'neutral',
  available: 'shield',
  completed: 'success',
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
            <Panel
              key={m.id}
              accent={status === 'available' ? 'amber' : 'none'}
              className={`flex flex-col gap-2.5 p-3.5 ${locked ? 'opacity-55' : ''}`}
            >
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-accent">OP // 0{m.number}</div>
              <h2 className="font-display text-lg font-bold uppercase tracking-wider text-ink">{m.name}</h2>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="amber">{m.difficulty}</Badge>
                <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
              </div>
              <p className="flex-1 text-xs leading-relaxed text-ink-muted">{m.description}</p>
              <GameButton
                variant={locked ? 'secondary' : 'primary'}
                size="sm"
                disabled={locked}
                onClick={() => onStart(m.id)}
              >
                {status === 'completed' ? 'Replay mission' : locked ? 'Locked' : 'Deploy'}
              </GameButton>
            </Panel>
          );
        })}
      </div>
    </MenuLayout>
  );
}
