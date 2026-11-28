import {GameConfig} from './GameConfig';
import {GameClock} from './GameClock';
import {GameEvents} from './GameEvents';
import {GameState} from './GameState';
import type {AimMode} from '../save/GameSettings';
import type {LockPhase} from '../player/AutoAim';

export enum UpdatePhase {
  Input = 0,
  Player = 1,
  Collision = 2,
  World = 3,
  Camera = 4,
}

export interface GameSystem {
  readonly id: string;
  readonly phase: UpdatePhase;
  /** The system only runs while the game is in one of these states. */
  readonly activeIn: readonly GameState[];
  /** Fixed-step simulation. */
  fixedUpdate?(dt: number): void;
  /** Once per rendered frame (camera, animation, visual sync). */
  frameUpdate?(dt: number, alpha: number): void;
}

export interface PlayerSnapshot {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly health: number;
  readonly maxHealth: number;
  /** Fraction of incoming damage absorbed, 0..1. */
  readonly armor: number;
}

export interface WeaponSnapshot {
  readonly name: string;
  readonly magazine: number;
  readonly magazineSize: number;
  readonly state: string;
  /** 0..1 through a reload or weapon switch. */
  readonly progress: number;
}

export interface TargetSnapshot {
  readonly health: number;
  readonly maxHealth: number;
  readonly alive: boolean;
}

export interface AimTargetSnapshot extends TargetSnapshot {
  readonly id: string;
  readonly name: string;
  /** Normalized viewport position, 0..1. */
  readonly screenX: number;
  readonly screenY: number;
}

export interface AimSnapshot {
  readonly mode: AimMode;
  readonly phase: LockPhase;
  readonly target: AimTargetSnapshot | null;
}

export interface CombatSnapshot {
  readonly weapon: WeaponSnapshot | null;
  readonly target: TargetSnapshot | null;
  readonly aim: AimSnapshot;
}

export interface ObjectiveSnapshot {
  readonly id: string;
  readonly description: string;
  readonly current: number;
  readonly required: number;
  readonly completed: boolean;
}

export interface MissionSnapshot {
  readonly name: string;
  readonly roomIndex: number;
  readonly roomCount: number;
  readonly objectives: readonly ObjectiveSnapshot[];
  /** The current room is cleared and its exit (or extraction point) is open. */
  readonly exitOpen: boolean;
  readonly extraction: boolean;
}

export interface GameSnapshot {
  readonly state: GameState;
  readonly mission: MissionSnapshot | null;
  readonly elapsed: number;
  readonly player: PlayerSnapshot;
  readonly combat: CombatSnapshot;
}

const NO_COMBAT: CombatSnapshot = Object.freeze({
  weapon: null,
  target: null,
  aim: Object.freeze({mode: 'auto', phase: 'none', target: null}),
});

export class GameRuntime {
  readonly clock = new GameClock(GameConfig.loop.fixedStep, GameConfig.loop.maxStepsPerFrame);
  readonly events = new GameEvents();
  private _state = GameState.Boot;
  private systems: GameSystem[] = [];

  constructor(
    private readonly playerSource: () => PlayerSnapshot,
    private readonly combatSource: () => CombatSnapshot = () => NO_COMBAT,
    private readonly missionSource: () => MissionSnapshot | null = () => null,
  ) {
    this.clock.pause();
  }

  get state(): GameState {
    return this._state;
  }

  registerSystem(system: GameSystem): void {
    this.systems.push(system);
    this.systems.sort((a, b) => a.phase - b.phase);
  }

  setState(next: GameState): void {
    if (next === this._state) return;
    const from = this._state;
    this._state = next;
    if (next === GameState.Playing) this.clock.resume();
    else this.clock.pause();
    this.events.emit('stateChanged', {from, to: next});
  }

  start(): void {
    this.setState(GameState.Playing);
  }

  pause(): void {
    if (this._state === GameState.Playing) this.setState(GameState.Paused);
  }

  resume(): void {
    if (this._state === GameState.Paused) this.setState(GameState.Playing);
  }

  /** Called once per rendered frame with the clamped frame delta. */
  update(frameDt: number): void {
    const steps = this.clock.advance(frameDt);
    const step = this.clock.fixedStep;
    for (let i = 0; i < steps; i++) {
      for (const s of this.systems) {
        if (s.fixedUpdate && s.activeIn.includes(this._state)) s.fixedUpdate(step);
      }
    }
    const alpha = this.clock.alpha;
    for (const s of this.systems) {
      if (s.frameUpdate && s.activeIn.includes(this._state)) s.frameUpdate(frameDt, alpha);
    }
  }

  getSnapshot(): GameSnapshot {
    return Object.freeze({
      state: this._state,
      mission: this.missionSource(),
      elapsed: this.clock.elapsed,
      player: Object.freeze({...this.playerSource()}),
      combat: Object.freeze({...this.combatSource()}),
    });
  }

  dispose(): void {
    this.events.clear();
    this.systems = [];
  }
}
