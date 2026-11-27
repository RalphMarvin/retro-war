import {GameConfig} from '../core/GameConfig';
import type {InputState} from '../input/InputState';
import {stickToWorld} from './PlayerMovement';
import type {AimAssist} from './AimAssist';
import type {PlayerState} from './PlayerState';

export function shortestAngle(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  return ((((to - from + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}

export class PlayerAiming {
  constructor(private readonly assist?: AimAssist) {}

  update(player: PlayerState, input: InputState, dt: number): void {
    player.aiming = input.aim.active;

    let target: number | null = null;
    let assisted = false;
    if (input.aim.active) {
      const d = stickToWorld(input.aim.x, input.aim.y);
      if (d.x !== 0 || d.z !== 0) {
        target = Math.atan2(d.x, d.z);
        assisted = true;
      }
    } else if (player.speed01 > 0.05) {
      const d = stickToWorld(input.move.x, input.move.y);
      target = Math.atan2(d.x, d.z);
    }
    // Holding fire without the aim stick lets assist track from the current facing (§11.3).
    if (input.fire && !input.aim.active) {
      target ??= player.yaw;
      assisted = true;
    }

    if (!assisted) this.assist?.reset();
    else if (this.assist && target !== null) target = this.assist.apply(player, target, dt);
    if (target === null) return;

    const k = 1 - Math.exp(-GameConfig.player.turnRate * dt);
    player.yaw += shortestAngle(player.yaw, target) * k;
  }
}
