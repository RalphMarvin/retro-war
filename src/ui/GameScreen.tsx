import {useEffect, useRef, useState} from 'react';
import type {CombatSnapshot, MissionSnapshot} from '../core/GameRuntime';
import {GameState} from '../core/GameState';
import {GameSession} from '../game/GameSession';
import {ActionButton} from './ActionButton';
import type {AbilitySlotSnapshot} from '../player/PlayerAbilities';
import {AbilityButton} from './AbilityButton';
import {AimJoystick} from './AimJoystick';
import {FireButton} from './FireButton';
import {ResultsView} from './ResultsView';
import {VirtualJoystick} from './VirtualJoystick';

interface GameScreenProps {
  /** True while the device is in portrait; the game pauses. */
  suspended: boolean;
}

function sameCombat(a: CombatSnapshot | null, b: CombatSnapshot): boolean {
  if (!a) return false;
  const aw = a.weapon;
  const bw = b.weapon;
  const at = a.target;
  const bt = b.target;
  const weaponSame = aw === bw || (!!aw && !!bw && aw.name === bw.name && aw.magazine === bw.magazine && aw.magazineSize === bw.magazineSize && aw.state === bw.state);
  const targetSame = at === bt || (!!at && !!bt && at.health === bt.health && at.maxHealth === bt.maxHealth && at.alive === bt.alive);
  return weaponSame && targetSame;
}

export function GameScreen({suspended}: GameScreenProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [session, setSession] = useState<GameSession | null>(null);
  const [state, setState] = useState<GameState>(GameState.Boot);
  const [health, setHealth] = useState({hp: 100, max: 100});
  const [combat, setCombat] = useState<CombatSnapshot | null>(null);
  const [mission, setMission] = useState<MissionSnapshot | null>(null);
  const [abilities, setAbilities] = useState<AbilitySlotSnapshot[]>([]);
  const [loadout, setLoadout] = useState<{name: string; active: boolean}[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [runId, setRunId] = useState(0);
  const [hitFlash, setHitFlash] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // A fresh canvas per mount lets us fully release the old GL context on unmount.
    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.prepend(canvas);

    const cameraMode = new URLSearchParams(location.search).get('camera') === 'fit' ? 'fit' : 'follow';
    let s: GameSession;
    try {
      s = new GameSession(canvas, {cameraMode, missionId: new URLSearchParams(location.search).get('mission') ?? undefined});
      setError(null);
    } catch (e) {
      canvas.remove();
      setError((e as Error).message);
      return;
    }
    const offState = s.runtime.events.on('stateChanged', ({to}) => setState(to));
    const offHit = s.runtime.events.on('playerDamaged', () => setHitFlash((n) => n + 1));

    const fit = () => {
      const {clientWidth, clientHeight} = container;
      if (clientWidth && clientHeight) s.resize(clientWidth, clientHeight);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    fit();

    s.start();
    setSession(s);
    setState(s.runtime.state);

    const hud = window.setInterval(() => {
      const {player, combat: c, mission: m} = s.snapshot;
      setMission((prev) => (JSON.stringify(prev) === JSON.stringify(m) ? prev : m));
      setHealth((h) => (h.hp === player.health && h.max === player.maxHealth ? h : {hp: player.health, max: player.maxHealth}));
      setCombat((prev) => (sameCombat(prev, c) ? prev : c));
      const slots = s.abilitySlots();
      setAbilities((prev) => (JSON.stringify(prev) === JSON.stringify(slots) ? prev : slots));
      const weapons = s.weaponSlots();
      setLoadout((prev) => (JSON.stringify(prev) === JSON.stringify(weapons) ? prev : weapons));
    }, 100);

    return () => {
      window.clearInterval(hud);
      observer.disconnect();
      offState();
      offHit();
      s.dispose();
      canvas.remove();
      setSession(null);
    };
  }, [runId]);

  useEffect(() => {
    if (suspended) session?.runtime.pause();
  }, [suspended, session]);

  const paused = state === GameState.Paused;
  const dead = state === GameState.GameOver;
  const won = state === GameState.Completed;
  const restart = () => {
    setHitFlash(0);
    setRunId((n) => n + 1);
  };

  if (error) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-950 p-6">
        <pre className="max-w-full whitespace-pre-wrap font-mono text-sm text-red-300">{error}</pre>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-slate-950" onPointerDown={() => session?.unlockAudio()}>
      {session && (
        <>
          <VirtualJoystick input={session.input} />
          <AimJoystick input={session.input} />
          <FireButton input={session.input} />
          <ActionButton
            label="R"
            className="absolute right-28 bottom-6 h-12 w-12 text-sm"
            onPress={() => session.input.pressAction('reload')}
          />
          {loadout.length > 1 && (
            <ActionButton
              label="⇄"
              className="absolute right-28 bottom-20 h-12 w-12 text-lg"
              onPress={() => session.input.pressAction('swap')}
            />
          )}
          {abilities.map((slot, i) => (
            <AbilityButton
              key={i}
              slot={slot}
              className={`absolute right-3 h-12 w-12 ${i === 0 ? 'top-14' : 'top-28'}`}
              onPress={() => session.input.pressAction(i === 0 ? 'ability1' : 'ability2')}
            />
          ))}
        </>
      )}

      <div className="pointer-events-none absolute left-3 top-2 flex items-center gap-2 text-xs text-white">
        <div className="h-2 w-32 overflow-hidden rounded bg-white/20">
          <div className="h-full bg-emerald-400" style={{width: `${(health.hp / health.max) * 100}%`}} />
        </div>
        <span className="font-mono tabular-nums">{Math.round(health.hp)}</span>
      </div>

      {mission && (
        <div className="pointer-events-none absolute left-3 top-8 font-mono text-xs text-white">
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
            <div
              className="h-full bg-red-500"
              style={{width: `${(combat.target.health / combat.target.maxHealth) * 100}%`}}
            />
          </div>
          <span className="font-mono tabular-nums">{combat.target.alive ? Math.ceil(combat.target.health) : 'DOWN'}</span>
        </div>
      )}

      {combat?.weapon && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 text-center font-mono text-xs text-white">
          <div className="uppercase text-white/70">{combat.weapon.name}</div>
          <div className="text-lg font-bold tabular-nums">
            {combat.weapon.state === 'reloading' ? 'RELOADING' : `${combat.weapon.magazine} / ${combat.weapon.magazineSize}`}
          </div>
          {loadout.length > 1 && (
            <div className="mt-0.5 flex justify-center gap-1">
              {loadout.map((w, i) => (
                <span key={i} className={`h-1.5 w-5 rounded ${w.active ? 'bg-white' : 'bg-white/30'}`} title={w.name} />
              ))}
            </div>
          )}
        </div>
      )}

      <ActionButton
        label="II"
        className="absolute right-3 top-2 h-9 w-9 text-xs"
        onPress={() => session?.runtime.pause()}
      />

      {hitFlash > 0 && !dead && (
        <div
          key={hitFlash}
          className="pointer-events-none absolute inset-0 animate-[fadeOut_0.4s_ease-out_forwards] bg-red-600/30"
        />
      )}

      {(dead || won) && session && <ResultsView results={session.results} payout={session.payout} progress={session.progress} upgrades={session.upgrades} onRestart={restart} />}

      {paused && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/70">
          <button
            className="rounded-lg bg-emerald-500 px-8 py-3 text-lg font-bold text-black"
            onClick={() => {
              session?.input.reset();
              session?.runtime.resume();
            }}
          >
            RESUME
          </button>
        </div>
      )}
    </div>
  );
}
