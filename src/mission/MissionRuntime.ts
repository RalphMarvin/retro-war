import type {GameEvents} from '../core/GameEvents';
import {RoomState, type RoomRuntime} from '../room/RoomRuntime';
import {RoomTransitions} from '../room/RoomTransitions';
import type {MissionDefinition} from './MissionDefinition';
import {computeRewards} from './MissionRewards';

/** Temporary per-attempt state (§20.4). Persistent progression lives elsewhere. */
export interface MissionRuntimeState {
  missionId: string;
  currentRoomIndex: number;
  completed: boolean;
  failed: boolean;
  startedAt: number;
  completedObjectiveIds: string[];
  enemiesDefeated: number;
  rewardsEarned: {experience: number; currency: number};
}

export interface MissionResults {
  missionName: string;
  status: 'completed' | 'failed' | 'in_progress';
  experience: number;
  currency: number;
  enemiesDefeated: number;
  timeSeconds: number;
  unlocks: string[];
}

export interface MissionDeps {
  events: GameEvents;
  room: RoomRuntime;
  placePlayer(x: number, z: number): void;
  /** Mission clock in seconds. */
  now(): number;
  isPlayerAlive(): boolean;
}

export class MissionRuntime {
  readonly state: MissionRuntimeState;
  private readonly transitions: RoomTransitions;
  private readonly offs: (() => void)[] = [];
  private finishedAt: number | null = null;
  private unlocks: string[] = [];

  constructor(
    readonly def: MissionDefinition,
    private readonly deps: MissionDeps,
  ) {
    this.state = {
      missionId: def.id,
      currentRoomIndex: -1,
      completed: false,
      failed: false,
      startedAt: 0,
      completedObjectiveIds: [],
      enemiesDefeated: 0,
      rewardsEarned: {experience: 0, currency: 0},
    };
    const {events} = deps;
    this.transitions = new RoomTransitions(events, deps.room, def.rooms, {
      placePlayer: deps.placePlayer,
      roomEntered: (i) => {
        this.state.currentRoomIndex = i;
      },
    });
    this.offs.push(
      events.on('objectiveCompleted', ({id}) => {
        if (!this.state.completedObjectiveIds.includes(id)) this.state.completedObjectiveIds.push(id);
      }),
      events.on('enemyDefeated', () => {
        this.state.enemiesDefeated++;
      }),
      events.on('triggerEntered', ({id}) => this.onTrigger(id)),
      events.on('playerDied', () => this.fail()),
    );
  }

  get over(): boolean {
    return this.state.completed || this.state.failed;
  }

  /** Extraction is live only once the last room's required objectives are done. */
  get extractionActive(): boolean {
    const room = this.deps.room;
    return !this.over && !!room.def?.extraction && room.state === RoomState.Completed;
  }

  /** Enters the first room and starts the clock. */
  start(): void {
    this.state.startedAt = this.deps.now();
    this.transitions.enter(0);
  }

  private onTrigger(id: string): void {
    if (!this.extractionActive || id !== this.deps.room.exitTriggerId) return;
    if (!this.deps.isPlayerAlive()) return;
    this.complete();
  }

  private complete(): void {
    if (this.over) return;
    this.finishedAt = this.deps.now();
    this.state.completed = true;
    const r = computeRewards(this.def, 'completed');
    this.state.rewardsEarned = {experience: r.experience, currency: r.currency};
    this.unlocks = r.unlocks;
    this.deps.events.emit('missionCompleted', {missionId: this.def.id});
  }

  private fail(): void {
    if (this.over) return;
    this.finishedAt = this.deps.now();
    this.state.failed = true;
    this.deps.events.emit('missionFailed', {missionId: this.def.id});
  }

  get results(): MissionResults {
    const s = this.state;
    const status = s.completed ? 'completed' : s.failed ? 'failed' : 'in_progress';
    const earned = computeRewards(this.def, status);
    return {
      missionName: this.def.name,
      status,
      experience: earned.experience,
      currency: earned.currency,
      enemiesDefeated: s.enemiesDefeated,
      timeSeconds: Math.max(0, (this.finishedAt ?? this.deps.now()) - s.startedAt),
      unlocks: s.completed ? this.unlocks : [],
    };
  }

  dispose(): void {
    this.offs.forEach((o) => o());
    this.offs.length = 0;
    this.transitions.dispose();
    this.deps.room.unload();
  }
}
