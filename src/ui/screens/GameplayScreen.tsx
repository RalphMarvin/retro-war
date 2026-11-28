import {useEffect, useRef, useState} from 'react';
import {GameState} from '../../core/GameState';
import {GameSession} from '../../game/GameSession';
import type {SaveService} from '../../save/SaveService';
import {Hud, type HudData} from '../hud/Hud';
import {PauseMenu} from '../hud/PauseMenu';
import {useSave} from '../useSave';
import {MenuLayout} from './MenuLayout';
import {ResultsScreen} from './ResultsScreen';
import {SettingsPanel} from './SettingsPanel';

interface GameplayScreenProps {
  save: SaveService;
  missionId: string;
  /** True while the device is in portrait; the game pauses. */
  suspended: boolean;
  onRuntimeState: (state: GameState | null) => void;
  onContinue: () => void;
  onUpgrades: () => void;
  onExit: () => void;
}

const EMPTY_HUD: HudData = {health: {hp: 100, max: 100}, armor: 0, combat: null, mission: null, abilities: [], loadout: []};

function sameJson<T>(a: T, b: T): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

export function GameplayScreen({save, missionId, suspended, onRuntimeState, onContinue, onUpgrades, onExit}: GameplayScreenProps) {
  useSave(save);
  const containerRef = useRef<HTMLDivElement>(null);
  const [session, setSession] = useState<GameSession | null>(null);
  const [state, setState] = useState<GameState>(GameState.Boot);
  const [hud, setHud] = useState<HudData>(EMPTY_HUD);
  const [error, setError] = useState<string | null>(null);
  const [runId, setRunId] = useState(0);
  const [hitFlash, setHitFlash] = useState(0);
  const [showSettings, setShowSettings] = useState(false);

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
      s = new GameSession(canvas, {cameraMode, missionId, save});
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

    const poll = window.setInterval(() => {
      const {player, combat, mission} = s.snapshot;
      const next: HudData = {
        health: {hp: player.health, max: player.maxHealth},
        armor: player.armor,
        combat,
        mission,
        abilities: s.abilitySlots(),
        loadout: s.weaponSlots(),
      };
      setHud((prev) => (sameJson(prev, next) ? prev : next));
    }, 100);

    return () => {
      window.clearInterval(poll);
      observer.disconnect();
      offState();
      offHit();
      s.dispose();
      canvas.remove();
      setSession(null);
    };
  }, [runId, missionId, save]);

  useEffect(() => {
    if (suspended) session?.runtime.pause();
  }, [suspended, session]);

  useEffect(() => {
    onRuntimeState(session ? state : null);
  }, [session, state, onRuntimeState]);

  const paused = state === GameState.Paused;
  const dead = state === GameState.GameOver;
  const won = state === GameState.Completed;

  // A restart rebuilds the session from saved progress, so nothing from the failed run carries over.
  const restart = () => {
    setHitFlash(0);
    setHud(EMPTY_HUD);
    setState(GameState.Boot);
    setShowSettings(false);
    setRunId((n) => n + 1);
  };

  const resume = () => {
    session?.input.reset();
    session?.runtime.resume();
  };

  if (error) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-slate-950 p-6">
        <pre className="max-w-full whitespace-pre-wrap font-mono text-sm text-red-300">{error}</pre>
        <button className="rounded bg-white/10 px-4 py-2 font-bold text-white" onClick={onExit}>
          Back to menu
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-slate-950" onPointerDown={() => session?.unlockAudio()}>
      {session && !dead && !won && <Hud session={session} settings={save.settings} data={hud} onPause={() => session.runtime.pause()} />}

      {hitFlash > 0 && !dead && <div key={hitFlash} className="pointer-events-none absolute inset-0 animate-[fadeOut_0.4s_ease-out_forwards] bg-red-600/30" />}

      {(dead || won) && session && (
        <ResultsScreen
          missionId={missionId}
          results={session.results}
          payout={session.payout}
          progress={session.progress}
          onContinue={onContinue}
          onReplay={restart}
          onUpgrades={onUpgrades}
          onMenu={onExit}
        />
      )}

      {paused && !showSettings && <PauseMenu onResume={resume} onRestart={restart} onSettings={() => setShowSettings(true)} onExit={onExit} />}
      {paused && showSettings && (
        <div className="absolute inset-0 z-10">
          <MenuLayout title="Settings" onBack={() => setShowSettings(false)}>
            <SettingsPanel save={save} />
          </MenuLayout>
        </div>
      )}
    </div>
  );
}
