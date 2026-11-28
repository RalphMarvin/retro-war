import type {Combatant} from '../combat/CombatService';
import type {GameEvents} from '../core/GameEvents';
import {type AABB, aabbFromCenter} from './collisionMath';

/** A destroyable objective (server terminal, weapons cache). Shots damage it like any combatant. */
export class DestructibleTarget implements Combatant {
  readonly isObject = true;
  readonly armor = 0;
  /** The hit circle fully covers the solid box, so shots are caught before the wall test. */
  readonly radius: number;
  readonly collider: AABB;
  health: number;
  destroyed = false;

  constructor(
    readonly id: string,
    /** Target id objectives refer to, e.g. `server_terminal`. */
    readonly targetId: string,
    readonly x: number,
    readonly z: number,
    readonly maxHealth: number,
    private readonly events: GameEvents,
    readonly size = 1.2,
    readonly blastRadius = 3,
  ) {
    this.health = maxHealth;
    this.radius = size * 0.6;
    this.collider = aabbFromCenter(x, z, size * 0.4, size * 0.4);
  }

  get alive(): boolean {
    return !this.destroyed;
  }

  applyDamage(amount: number): void {
    if (this.destroyed || amount <= 0) return;
    this.health = Math.max(0, this.health - amount);
    if (this.health > 0) return;
    this.destroyed = true;
    this.events.emit('explosion', {x: this.x, z: this.z, radius: this.blastRadius});
    this.events.emit('targetDestroyed', {id: this.targetId, x: this.x, z: this.z});
  }
}
