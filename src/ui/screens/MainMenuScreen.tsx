import type {SaveService} from '../../save/SaveService';
import {useSave} from '../useSave';
import {PlayerStats} from './MenuLayout';

interface MainMenuScreenProps {
  save: SaveService;
  onPlay: () => void;
  onMissions: () => void;
  onWeapons: () => void;
  onUpgrades: () => void;
  onSettings: () => void;
}

export function MainMenuScreen({save, onPlay, onMissions, onWeapons, onUpgrades, onSettings}: MainMenuScreenProps) {
  useSave(save);
  const items: [string, () => void, boolean?][] = [
    ['Play', onPlay, true],
    ['Missions', onMissions],
    ['Weapons', onWeapons],
    ['Upgrades', onUpgrades],
    ['Settings', onSettings],
  ];
  return (
    <div className="scrollable flex h-full w-full flex-col items-center justify-center gap-4 bg-slate-950 px-6 py-4 text-white">
      <div className="text-center">
        <h1 className="font-mono text-4xl font-bold uppercase tracking-[0.3em]">Retro War</h1>
        <div className="mt-1 font-mono text-xs text-white/60">
          <PlayerStats level={save.progress.level} currency={save.progress.currency} />
        </div>
      </div>
      <nav className="flex w-full max-w-sm flex-col gap-2">
        {items.map(([label, action, primary]) => (
          <button
            key={label}
            className={`rounded-lg px-6 py-2.5 text-lg font-bold uppercase tracking-wider ${primary ? 'bg-emerald-500 text-black' : 'bg-white/10'}`}
            onClick={action}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
