import type {CombatSnapshot, MissionSnapshot} from '../../core/GameRuntime';
import type {GameSession} from '../../game/GameSession';
import type {AbilitySlotSnapshot} from '../../player/PlayerAbilities';
import type {GameSettings} from '../../save/GameSettings';
import {AbilityButton} from '../AbilityButton';
import {ActionButton} from '../ActionButton';
import {AimJoystick} from '../AimJoystick';
import {FireButton} from '../FireButton';
import {VirtualJoystick} from '../VirtualJoystick';
import {buttonStyle} from '../buttonLayout';
import {StatBar} from '../components';
import type {KillFeedEntry} from '../screens/GameplayScreen';

export interface HudData {
  health: {hp: number; max: number};
  /** Fraction of damage absorbed, 0..1. */
  armor: number;
  combat: CombatSnapshot | null;
  mission: MissionSnapshot | null;
  abilities: AbilitySlotSnapshot[];
  loadout: {name: string; active: boolean}[];
}

interface HudProps {
  session: GameSession;
  settings: GameSettings;
  data: HudData;
  elapsed: number;
  hitFlash: number;
  hitMarker: {id: number; crit: boolean} | null;
  killFeed: KillFeedEntry[];
  onPause: () => void;
}

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Native overlay: reads snapshots, and sends input only through the session's input store. */
export function Hud({session, settings, data, elapsed, hitFlash, hitMarker, killFeed, onPause}: HudProps) {
  const {health, armor, combat, mission, abilities, loadout} = data;
  const weapon = combat?.weapon;
  const reloading = weapon?.state === 'reloading';
  const lowHealth = health.max > 0 && health.hp / health.max <= 0.3;
  const lowAmmo = Boolean(weapon && !reloading && weapon.magazine <= Math.max(2, Math.ceil(weapon.magazineSize * 0.25)));

  return (
    <>
      {/* Touch controls */}
      <VirtualJoystick input={session.input} travelScale={settings.controlSensitivity} />
      {settings.aimMode === 'manual' && <AimJoystick input={session.input} travelScale={settings.controlSensitivity} />}
      <FireButton input={session.input} style={buttonStyle(settings, 'fire')} />
      <ActionButton
        label="R"
        className="absolute right-28 bottom-6 h-12 w-12 text-sm"
        style={buttonStyle(settings, 'reload')}
        onPress={() => session.input.pressAction('reload')}
      />
      {loadout.length > 1 && (
        <ActionButton
          label="⇄"
          className="absolute right-28 bottom-20 h-12 w-12 text-lg"
          style={buttonStyle(settings, 'swap')}
          onPress={() => session.input.pressAction('swap')}
        />
      )}
      {abilities.map((slot, i) => (
        <AbilityButton
          key={i}
          slot={slot}
          className={`absolute right-3 h-12 w-12 ${i === 0 ? 'top-14' : 'top-28'}`}
          style={buttonStyle(settings, i === 0 ? 'ability1' : 'ability2')}
          onPress={() => session.input.pressAction(i === 0 ? 'ability1' : 'ability2')}
        />
      ))}
      <ActionButton label="II" className="absolute right-3 top-2 h-9 w-9 text-xs" style={buttonStyle(settings, 'pause')} onPress={onPause} />

      {/* Low-health vignette & damage direction pulse (pointer-events-none, no canvas filter) */}
      {lowHealth && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-low-pulse bg-[radial-gradient(circle_at_center,transparent_52%,rgba(239,68,68,0.45)_100%)]"
        />
      )}
      {hitFlash > 0 && (
        <div
          key={hitFlash}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-[fadeOut_0.35s_ease-out_forwards] border-4 border-danger/70 bg-[radial-gradient(circle_at_center,transparent_55%,rgba(239,68,68,0.42)_100%)]"
        />
      )}

      <div
        className={`pointer-events-none absolute left-3 top-3 border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] clip-corner-sm ${
          combat?.aim.mode === 'auto'
            ? 'border-danger/50 bg-danger/10 text-danger-bright'
            : 'border-white/25 bg-panel/80 text-ink'
        }`}
      >
        AIM // {combat?.aim.mode === 'manual' ? 'MANUAL' : 'AUTO'}
      </div>

      {combat?.aim.mode === 'auto' && combat.aim.target && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-100 ease-linear"
          style={{left: `${combat.aim.target.screenX * 100}%`, top: `${combat.aim.target.screenY * 100}%`}}
        >
          <div
            className={`relative h-14 w-14 ${
              combat.aim.phase === 'locked' ? 'lock-reticle-locked text-danger-bright' : 'lock-reticle-acquiring text-white'
            }`}
          >
            <span className="absolute left-0 top-0 h-4 w-4 border-l-2 border-t-2 border-current" />
            <span className="absolute right-0 top-0 h-4 w-4 border-r-2 border-t-2 border-current" />
            <span className="absolute bottom-0 left-0 h-4 w-4 border-b-2 border-l-2 border-current" />
            <span className="absolute bottom-0 right-0 h-4 w-4 border-b-2 border-r-2 border-current" />
            <span className="absolute inset-3 rounded-full border border-current opacity-70" />
          </div>
          <div className="absolute left-1/2 top-full mt-1 w-28 -translate-x-1/2 border border-white/20 bg-panel/90 px-2 py-1 clip-corner-sm">
            <div className="truncate text-center font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-ink">
              {combat.aim.target.name}
            </div>
            <div className="mt-1 h-1 overflow-hidden bg-white/15">
              <div
                className="h-full bg-danger transition-[width] duration-100"
                style={{width: `${(combat.aim.target.health / combat.aim.target.maxHealth) * 100}%`}}
              />
            </div>
          </div>
        </div>
      )}

      {/* Center tactical crosshair & hit marker */}
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="relative h-7 w-7 opacity-65">
          <span className="absolute left-1/2 top-0 h-1.5 w-0.5 -translate-x-1/2 bg-accent" />
          <span className="absolute left-1/2 bottom-0 h-1.5 w-0.5 -translate-x-1/2 bg-accent" />
          <span className="absolute top-1/2 left-0 h-0.5 w-1.5 -translate-y-1/2 bg-accent" />
          <span className="absolute top-1/2 right-0 h-0.5 w-1.5 -translate-y-1/2 bg-accent" />
          <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-bright" />
        </div>
        {hitMarker && (
          <div key={hitMarker.id} className="absolute left-1/2 top-1/2 h-6 w-6 animate-hit-pop">
            <span className={`absolute left-1/2 top-0 h-2 w-0.5 -translate-x-1/2 rotate-45 ${hitMarker.crit ? 'bg-danger-bright' : 'bg-ink'}`} />
            <span className={`absolute left-1/2 bottom-0 h-2 w-0.5 -translate-x-1/2 rotate-45 ${hitMarker.crit ? 'bg-danger-bright' : 'bg-ink'}`} />
            <span className={`absolute left-1/2 top-0 h-2 w-0.5 -translate-x-1/2 -rotate-45 ${hitMarker.crit ? 'bg-danger-bright' : 'bg-ink'}`} />
            <span className={`absolute left-1/2 bottom-0 h-2 w-0.5 -translate-x-1/2 -rotate-45 ${hitMarker.crit ? 'bg-danger-bright' : 'bg-ink'}`} />
          </div>
        )}
      </div>

      {/* Top-center: Objective & Mission Timer + Target Health */}
      <div className="pointer-events-none absolute left-1/2 top-2 flex -translate-x-1/2 flex-col items-center gap-1.5">
        {mission && (
          <div className="flex items-center gap-3 border border-white/15 bg-panel/75 px-3.5 py-1.5 clip-corner-sm">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-accent">
              RM {mission.roomIndex + 1}/{mission.roomCount}
            </div>
            <div className="h-3 w-px bg-white/15" />
            <div className="flex items-center gap-2 font-mono text-[11px] text-ink">
              {mission.objectives.slice(0, 2).map((o) => (
                <span key={o.id} className={o.completed ? 'text-success line-through opacity-70' : ''}>
                  {o.description}
                  {o.required > 1 && <span className="ml-1 text-accent-bright tabular-nums">{o.current}/{o.required}</span>}
                </span>
              ))}
              {mission.exitOpen && (
                <span className="font-bold text-success">
                  {mission.extraction ? 'EXTRACT NOW' : 'EXIT OPEN'}
                </span>
              )}
            </div>
            <div className="h-3 w-px bg-white/15" />
            <div className="font-mono text-xs font-bold tabular-nums text-ink">{formatElapsed(elapsed)}</div>
          </div>
        )}

        {combat?.target && combat.aim.mode === 'manual' && (
          <div className="flex items-center gap-2 border border-danger/40 bg-panel/80 px-3 py-1 clip-corner-sm">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-danger-bright">Target</span>
            <div className="h-1.5 w-28 overflow-hidden bg-white/15">
              <div className="h-full bg-danger" style={{width: `${(combat.target.health / combat.target.maxHealth) * 100}%`}} />
            </div>
            <span className="font-mono text-[11px] tabular-nums text-ink">
              {combat.target.alive ? Math.ceil(combat.target.health) : 'DOWN'}
            </span>
          </div>
        )}
      </div>

      {/* Top-right: Kill Feed (offset left of pause/ability column) */}
      {killFeed.length > 0 && (
        <div className="pointer-events-none absolute right-16 top-2 flex flex-col items-end gap-1">
          {killFeed.map((entry) => (
            <div
              key={entry.id}
              className={`border-r-2 bg-panel/75 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.16em] ${
                entry.boss ? 'border-accent text-accent-bright' : 'border-danger text-ink'
              }`}
            >
              {entry.label}
            </div>
          ))}
        </div>
      )}

      {/* Bottom-left: Health & Armor */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex w-44 flex-col gap-1.5 border border-white/15 bg-panel/75 px-3 py-2 clip-corner-sm">
        <StatBar
          label="Vitality"
          value={health.hp}
          max={health.max}
          segments={10}
          tone="amber"
          critical={lowHealth}
        />
        <StatBar
          label="Armor"
          value={armor * 100}
          max={100}
          segments={8}
          tone="shield"
          displayValue={`${Math.round(armor * 100)}%`}
        />
      </div>

      {/* Bottom-right: Weapon & Ammo */}
      {weapon && (
        <div className="pointer-events-none absolute bottom-3 right-3 flex w-44 flex-col items-end gap-1 border border-white/15 bg-panel/75 px-3 py-2 text-right clip-corner-sm">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="truncate font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">{weapon.name}</span>
            {loadout.length > 1 && (
              <div className="flex gap-1">
                {loadout.map((w, i) => (
                  <span key={i} className={`h-1.5 w-3.5 ${w.active ? 'bg-accent' : 'bg-white/25'}`} title={w.name} />
                ))}
              </div>
            )}
          </div>
          {reloading ? (
            <div className="w-full">
              <div className="font-display text-sm font-bold uppercase tracking-[0.2em] text-accent-bright">Reloading</div>
              <div className="mt-1 h-1.5 w-full bg-white/15">
                <div className="h-full bg-accent" style={{width: `${Math.min(Math.max(weapon.progress, 0), 1) * 100}%`}} />
              </div>
            </div>
          ) : (
            <div className="flex items-baseline gap-1 font-display leading-none tabular-nums">
              <span className={`text-2xl font-bold ${lowAmmo ? 'animate-ammo-blink text-danger-bright text-glow-danger' : 'text-ink'}`}>
                {weapon.magazine}
              </span>
              <span className="font-mono text-xs text-ink-muted">/ {weapon.magazineSize}</span>
            </div>
          )}
        </div>
      )}
    </>
  );
}
