import {useCallback, useEffect, useState} from 'react';
import {audioLevels} from './audio/AudioHub';
import {music} from './audio/MusicPlayer';
import {installUiSounds} from './audio/UiSounds';
import {type Screen, appStateFor} from './app/AppState';
import type {GameState} from './core/GameState';
import {MISSION_JSON} from './mission/MissionCatalog';
import {nextMissionId} from './mission/MissionUnlocks';
import {WebStorageAdapter} from './save/KeyValueStorage';
import {SaveService} from './save/SaveService';
import {GameplayScreen} from './ui/screens/GameplayScreen';
import {MainMenuScreen} from './ui/screens/MainMenuScreen';
import {MissionSelectScreen} from './ui/screens/MissionSelectScreen';
import {SettingsScreen} from './ui/screens/SettingsScreen';
import {UpgradesScreen} from './ui/screens/UpgradesScreen';
import {WeaponsScreen} from './ui/screens/WeaponsScreen';

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    onChange();
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

function Message({title, body}: {title: string; body: string}) {
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-3 overflow-hidden bg-void p-8 text-center text-ink">
      <div className="bg-scanlines pointer-events-none absolute inset-0 opacity-50" />
      <div className="relative z-10 border border-accent/40 bg-panel/90 px-8 py-6 clip-corner shadow-glow-accent">
        <h1 className="font-display text-2xl font-bold uppercase tracking-[0.25em] text-accent-bright text-glow-accent">{title}</h1>
        <p className="mt-2 max-w-sm font-mono text-xs uppercase tracking-[0.14em] text-ink-muted">{body}</p>
      </div>
    </div>
  );
}

export default function App() {
  const isTouch = useMedia('(pointer: coarse)');
  const isPortrait = useMedia('(orientation: portrait)');
  const [save] = useState(() => new SaveService(new WebStorageAdapter()));
  const [screen, setScreen] = useState<Screen>('loading');
  const [missionId, setMissionId] = useState<string>('');
  const [runtimeState, setRuntimeState] = useState<GameState | null>(null);

  // Keeps the shared audio levels in step with the saved settings, for menus and missions alike.
  useEffect(() => {
    const apply = () => {
      audioLevels.sfx = save.settings.sfxVolume;
      audioLevels.music = save.settings.musicVolume;
      music.refreshVolume();
    };
    apply();
    const off = save.subscribe(apply);
    const offUi = installUiSounds();
    return () => {
      off();
      offUi();
    };
  }, [save, screen]);

  // Missions pick their own track; every other screen plays the menu theme.
  useEffect(() => {
    if (screen === 'gameplay') return;
    if (screen !== 'loading') music.play('menu');
  }, [screen]);

  useEffect(() => {
    let cancelled = false;
    void save.init().then(() => {
      if (cancelled) return;
      // Developer shortcut: ?mission=<id> jumps straight into a mission, bypassing unlocks.
      const dev = new URLSearchParams(location.search).get('mission');
      if (dev && dev in MISSION_JSON) {
        setMissionId(dev);
        setScreen('gameplay');
      } else {
        setScreen('mainMenu');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [save]);

  const start = useCallback((id: string) => {
    setMissionId(id);
    setRuntimeState(null);
    setScreen('gameplay');
  }, []);
  const toMenu = useCallback(() => setScreen('mainMenu'), []);
  const toMissions = useCallback(() => setScreen('missionSelection'), []);

  if (!isTouch) {
    return <Message title="RETRO WAR" body="This game is mobile only. Open this page on your phone." />;
  }

  let view;
  switch (screen) {
    case 'loading':
      view = <Message title="RETRO WAR" body="Loading…" />;
      break;
    case 'mainMenu':
      view = (
        <MainMenuScreen
          save={save}
          onPlay={() => start(nextMissionId(save.progress.completedMissions))}
          onMissions={toMissions}
          onWeapons={() => setScreen('weapons')}
          onUpgrades={() => setScreen('upgrades')}
          onSettings={() => setScreen('settings')}
        />
      );
      break;
    case 'missionSelection':
      view = <MissionSelectScreen save={save} onStart={start} onBack={toMenu} />;
      break;
    case 'weapons':
      view = <WeaponsScreen save={save} onBack={toMenu} />;
      break;
    case 'upgrades':
      view = <UpgradesScreen save={save} onBack={toMenu} />;
      break;
    case 'settings':
      view = <SettingsScreen save={save} onBack={toMenu} />;
      break;
    case 'gameplay':
      view = (
        <GameplayScreen
          save={save}
          missionId={missionId}
          suspended={isPortrait}
          onRuntimeState={setRuntimeState}
          onContinue={toMissions}
          onUpgrades={() => setScreen('upgrades')}
          onExit={toMenu}
        />
      );
      break;
  }

  return (
    <div className="relative h-full w-full" data-app-state={appStateFor(screen, runtimeState)}>
      {view}
      {isPortrait && (
        <div className="absolute inset-0 z-50">
          <Message title="Rotate your phone" body="Retro War is played in landscape." />
        </div>
      )}
    </div>
  );
}
