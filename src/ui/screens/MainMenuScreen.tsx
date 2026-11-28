import type {SaveService} from '../../save/SaveService';
import {Badge, GameButton, Panel, useMenuNavigation} from '../components';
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
  const items: {label: string; code: string; action: () => void; primary?: boolean}[] = [
    {label: 'Deploy', code: '01', action: onPlay, primary: true},
    {label: 'Missions', code: '02', action: onMissions},
    {label: 'Armory', code: '03', action: onWeapons},
    {label: 'Upgrades', code: '04', action: onUpgrades},
    {label: 'Settings', code: '05', action: onSettings},
  ];
  const {bindItem} = useMenuNavigation({
    count: items.length,
    onSelect: (i) => items[i]?.action(),
  });

  return (
    <div className="scrollable relative h-full w-full overflow-x-hidden bg-void text-ink">
      {/* Layered tactical backdrop: radial glow, grid, scanlines, vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_78%_35%,rgba(245,158,11,0.14),transparent_55%),radial-gradient(circle_at_20%_80%,rgba(56,189,248,0.08),transparent_50%)]"
      />
      <div aria-hidden="true" className="bg-tactical-grid pointer-events-none absolute inset-0 opacity-60" />
      <div aria-hidden="true" className="bg-scanlines pointer-events-none absolute inset-0 opacity-55" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_45%,rgba(7,9,13,0.88)_100%)]"
      />

      <div className="relative z-10 flex min-h-full w-full items-center justify-between gap-8 px-6 py-5 sm:px-12">
        {/* Left-aligned command column */}
        <div className="flex w-full max-w-sm shrink-0 animate-screen-in flex-col gap-5">
          <header className="border-l-2 border-accent pl-4">
            <div className="flex items-center gap-2">
              <Badge tone="amber">Tactical Ops</Badge>
              <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-ink-muted">Sector 04 // Online</span>
            </div>
            <h1 className="mt-1.5 font-display text-4xl font-bold uppercase tracking-[0.24em] text-ink text-glow-accent sm:text-5xl">
              Retro War
            </h1>
            <div className="mt-1.5 font-mono text-xs text-ink-muted">
              <PlayerStats level={save.progress.level} currency={save.progress.currency} />
            </div>
          </header>

          <nav aria-label="Main menu" className="flex flex-col gap-2">
            {items.map((item, idx) => (
              <GameButton
                key={item.label}
                variant={item.primary ? 'primary' : 'secondary'}
                size="md"
                prefix={item.code}
                suffix={item.primary ? 'ENTER' : undefined}
                onClick={item.action}
                {...bindItem(idx)}
              >
                {item.label}
              </GameButton>
            ))}
          </nav>

          <div className="hidden items-center gap-4 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted sm:flex">
            <span>[W/S · ARROWS] Navigate</span>
            <span>[ENTER] Confirm</span>
          </div>
        </div>

        {/* Right-side tactical status card on wider landscape screens */}
        <Panel accent="none" className="hidden w-64 shrink-0 animate-panel-in flex-col gap-3 p-4 md:flex">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-accent">Operator Status</span>
            <span className="h-2 w-2 rounded-full bg-success shadow-[0_0_8px_rgba(34,197,94,0.8)]" />
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono text-xs">
            <div>
              <div className="text-[10px] uppercase text-ink-muted">Clearance</div>
              <div className="font-display text-lg font-bold tabular-nums text-ink">LVL {save.progress.level}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-ink-muted">Credits</div>
              <div className="font-display text-lg font-bold tabular-nums text-accent-bright">${save.progress.currency}</div>
            </div>
            <div className="col-span-2 border-t border-white/10 pt-2">
              <div className="text-[10px] uppercase text-ink-muted">Missions Cleared</div>
              <div className="font-display text-base font-bold tabular-nums text-ink">
                {save.progress.completedMissions.length}
              </div>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
