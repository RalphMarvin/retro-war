import {type AABB, aabbFromCenter} from './collisionMath';

export const PICKUP_HALF = 0.7;

/** A collectible item sitting on the floor. Collected when the player enters its trigger area. */
export class Pickup {
  collected = false;

  constructor(
    readonly id: string,
    /** Item id objectives refer to, e.g. `encrypted_drive`. */
    readonly itemId: string,
    readonly x: number,
    readonly z: number,
  ) {}

  get triggerId(): string {
    return `pickup:${this.id}`;
  }

  get area(): AABB {
    return aabbFromCenter(this.x, this.z, PICKUP_HALF, PICKUP_HALF);
  }
}
