import {GameState} from '../core/GameState';

/** Application-level states (spec §19), plus the two menu screens the spec lists but does not name. */
export type AppState =
  | 'loading'
  | 'mainMenu'
  | 'missionSelection'
  | 'preparingMission'
  | 'inMission'
  | 'paused'
  | 'missionCompleted'
  | 'missionFailed'
  | 'upgrades'
  | 'weapons'
  | 'settings';

/** Which top-level screen is showing. Mission runtime state is tracked separately by `GameRuntime`. */
export type Screen = 'loading' | 'mainMenu' | 'missionSelection' | 'weapons' | 'upgrades' | 'settings' | 'gameplay';

/** Derives the app state; only the gameplay screen consults the mission runtime state. */
export function appStateFor(screen: Screen, runtime: GameState | null): AppState {
  if (screen !== 'gameplay') return screen;
  switch (runtime) {
    case GameState.Playing:
      return 'inMission';
    case GameState.Paused:
      return 'paused';
    case GameState.Completed:
      return 'missionCompleted';
    case GameState.GameOver:
      return 'missionFailed';
    default:
      return 'preparingMission';
  }
}
