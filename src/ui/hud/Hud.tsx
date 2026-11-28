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
  onPause: () => void;
}

/** Native overlay: reads snapshots, and sends input only through the session's input store. */
export function Hud({session, settings, data, onPause}: HudProps) {
  const {health, armor, combat, mission, abilities, loadout} = data;
  const weapon = combat?.weapon;
  const reloading = weapon?.state === 'reloading';
  return (
    <>
      <VirtualJoystick input={session.input} travelScale={settings.controlSensitivity} />
      <AimJoystick input={session.input} travelScale={settings.controlSensitivity} />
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

      <div className="pointer-events-none absolute left-3 top-2 flex flex-col gap-1 text-xs text-white">
        <div className="flex items-center gap-2">
          <span className="w-10 font-mono uppercase text-white/60">HP</span>
          <div className="h-2 w-32 overflow-hidden rounded bg-white/20">
            <div className="h-full bg-emerald-400" style={{width: `${(health.hp / health.max) * 100}%`}} />
          </div>
          <span className="font-mono tabular-nums">{Math.round(health.hp)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-10 font-mono uppercase text-white/60">Armor</span>
          <div className="h-2 w-32 overflow-hidden rounded bg-white/20">
            <div className="h-full bg-sky-400" style={{width: `${Math.min(armor, 1) * 100}%`}} />
          </div>
          <span className="font-mono tabular-nums">{Math.round(armor * 100)}%</span>
        </div>
      </div>

      {mission && (
        <div className="pointer-events-none absolute left-3 top-14 font-mono text-xs text-white">
          <div className="uppercase text-white/60">
            Room {mission.roomIndex + 1}/{mission.roomCount}
          </div>
          {mission.objectives.map((o) => (
            <div key={o.id} className={o.completed ? 'text-emerald-300 line-through' : ''}>
              {o.description}
              {o.required > 1 && ` ${o.current}/${o.required}`}
            </div>
          ))}
          {mission.exitOpen && (
            <div className="mt-1 font-bold text-emerald-300">
              {mission.extraction ? 'EXTRACTION OPEN: reach the green pad' : 'EXIT OPEN: go through the north door'}
            </div>
          )}
        </div>
      )}

      {combat?.target && (
        <div className="pointer-events-none absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-2 text-xs text-white">
          <span className="font-mono uppercase text-red-300">Target</span>
          <div className="h-2 w-32 overflow-hidden rounded bg-white/20">
            <div className="h-full bg-red-500" style={{width: `${(combat.target.health / combat.target.maxHealth) * 100}%`}} />
          </div>
          <span className="font-mono tabular-nums">{combat.target.alive ? Math.ceil(combat.target.health) : 'DOWN'}</span>
        </div>
      )}

      {weapon && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 w-32 -translate-x-1/2 text-center font-mono text-xs text-white">
          <div className="uppercase text-white/70">{weapon.name}</div>
          <div className="text-lg font-bold tabular-nums">{reloading ? 'RELOADING' : `${weapon.magazine} / ${weapon.magazineSize}`}</div>
          {reloading && (
            <div className="mx-auto h-1 w-24 overflow-hidden rounded bg-white/20">
              <div className="h-full bg-amber-400" style={{width: `${Math.min(Math.max(weapon.progress, 0), 1) * 100}%`}} />
            </div>
          )}
          {loadout.length > 1 && (
            <div className="mt-0.5 flex justify-center gap-1">
              {loadout.map((w, i) => (
                <span key={i} className={`h-1.5 w-5 rounded ${w.active ? 'bg-white' : 'bg-white/30'}`} title={w.name} />
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
