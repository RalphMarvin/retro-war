import {GameConfig} from '../core/GameConfig';
import type {PlayerSnapshot} from '../core/GameRuntime';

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
  readonly maxHealth: number = GameConfig.player.maxHealth;
  readonly radius: number = GameConfig.player.radius;

  get alive(): boolean {
    return this.health > 0;
  }

  /** Returns the damage actually taken (0 once dead). */
  applyDamage(amount: number): number {
    if (!this.alive || amount <= 0) return 0;
    const taken = Math.min(amount, this.health);
    this.health -= taken;
    return taken;
  }

  toSnapshot(): PlayerSnapshot {
    return {x: this.x, z: this.z, yaw: this.yaw, health: this.health, maxHealth: this.maxHealth};
  }
}
