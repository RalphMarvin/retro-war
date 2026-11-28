import {GameConfig} from '../core/GameConfig';
import type {PlayerSnapshot} from '../core/GameRuntime';
import type {PlayerAttributes} from '../progression/PlayerAttributes';

export class PlayerState {
  x: number = GameConfig.player.spawn.x;
  z: number = GameConfig.player.spawn.z;
  prevX = this.x;
  prevZ = this.z;
  yaw = Math.PI; // faces away from the camera (-Z, "up" the screen)
  /** 0..1 fraction of max move speed actually achieved last step. */
  speed01 = 0;
  aiming = false;
  health: number = GameConfig.player.maxHealth;
  maxHealth: number = GameConfig.player.maxHealth;
  /** Fraction of incoming damage absorbed (armor upgrades). */
  armor: number = GameConfig.player.armor;
  /** Temporary damage scaling, e.g. 0.3 while the energy shield is up. */
  damageTakenMultiplier = 1;
  /** Scales enemy detection of this player; 1 normal, lower while invisible. */
  detectionMultiplier = 1;
  /** Id of the ability currently active, if any. */
  activeAbilityId: string | null = null;
  readonly radius: number = GameConfig.player.radius;

  get alive(): boolean {
    return this.health > 0;
  }

  /** Returns the damage actually taken (0 once dead). */
  applyDamage(amount: number): number {
    if (!this.alive || amount <= 0) return 0;
    const reduced = amount * (1 - Math.min(Math.max(this.armor, 0), 1)) * this.damageTakenMultiplier;
    const taken = Math.min(reduced, this.health);
    this.health -= taken;
    return taken;
  }

  /** Applies upgrade-derived stats; heals to the new maximum (called at mission start). */
  applyAttributes(a: PlayerAttributes): void {
    this.maxHealth = a.maxHealth;
    this.health = a.maxHealth;
    this.armor = a.armor;
  }

  toSnapshot(): PlayerSnapshot {
    return {x: this.x, z: this.z, yaw: this.yaw, health: this.health, maxHealth: this.maxHealth, armor: this.armor};
  }
}
