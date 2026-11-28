import type {GameEvents} from '../core/GameEvents';
import type {RoomDef} from '../mission/MissionDefinition';
import {RoomRuntime, RoomState} from './RoomRuntime';

export interface TransitionHooks {
  /** Places the player (and snaps the camera) at the new room's spawn. */
  placePlayer(x: number, z: number): void;
  /** Called after a room is active, with its index in the mission. */
  roomEntered?(index: number, def: RoomDef): void;
}

/** Moves between the rooms of one mission scene: unload the finished room, load and activate the next. */
export class RoomTransitions {
  private _index = -1;
  private readonly off: () => void;

  constructor(
    events: GameEvents,
    private readonly room: RoomRuntime,
    private readonly rooms: readonly RoomDef[],
    private readonly hooks: TransitionHooks,
  ) {
    this.off = events.on('triggerEntered', ({id}) => this.onTrigger(id));
  }

  get index(): number {
    return this._index;
  }

  get isLastRoom(): boolean {
    return this._index >= this.rooms.length - 1;
  }

  enter(index: number): void {
    const def = this.rooms[index];
    if (!def) throw new Error(`Mission has no room at index ${index}`);
    this.room.unload();
    this._index = index;
    this.room.load(def);
    const {x, z} = this.room.playerSpawn;
    this.hooks.placePlayer(x, z);
    this.room.activate();
    this.hooks.roomEntered?.(index, def);
  }

  /** Moves to the next room; false when already in the last room or the current room is not complete. */
  advance(): boolean {
    if (this.room.state !== RoomState.Completed || this.isLastRoom) return false;
    this.enter(this._index + 1);
    return true;
  }

  private onTrigger(id: string): void {
    const def = this.room.def;
    if (!def?.exit || this.room.state !== RoomState.Completed) return;
    if (id === this.room.exitTriggerId) this.advance();
  }

  dispose(): void {
    this.off();
  }
}
