import type {Enemy} from '../enemy/Enemy';
import type {CompiledRoom} from '../world/compileLayout';
import type {DestructibleTarget} from '../world/DestructibleTarget';
import type {Pickup} from '../world/Pickup';

/** What the room runtime needs from the render layer. Keeps domain code free of Three.js (§17.3). */
export interface RoomVisuals {
  buildRoom(room: CompiledRoom): void;
  addEnemy(enemy: Enemy): void;
  addPickup(pickup: Pickup): void;
  removePickup(id: string): void;
  addTarget(target: DestructibleTarget): void;
  removeTarget(id: string): void;
  setDoorLocked(doorId: string, locked: boolean): void;
  setExitActive(exitId: string, active: boolean): void;
  /** Releases everything created for the current room. */
  dispose(): void;
}

export const NULL_VISUALS: RoomVisuals = {
  buildRoom: () => {},
  addEnemy: () => {},
  addPickup: () => {},
  removePickup: () => {},
  addTarget: () => {},
  removeTarget: () => {},
  setDoorLocked: () => {},
  setExitActive: () => {},
  dispose: () => {},
};
