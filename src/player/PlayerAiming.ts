import {GameConfig} from '../core/GameConfig';
import type {InputState} from '../input/InputState';
import type {AimMode} from '../save/GameSettings';
import {stickToWorld} from './PlayerMovement';
import type {AutoAimCandidate, AutoAimController} from './AutoAim';
import type {PlayerState} from './PlayerState';

export function shortestAngle(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  return ((((to - from + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}

export class PlayerAiming<T extends AutoAimCandidate = AutoAimCandidate> {
  private mode: AimMode = 'manual';

  constructor(private readonly autoAim?: AutoAimController<T>) {}

  setMode(mode: AimMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.autoAim?.reset();
  }

  update(player: PlayerState, input: InputState, dt: number): void {
    if (this.mode === 'auto') {
      this.autoAim?.update(player, dt);
      const target = this.autoAim?.target;
      player.aiming = target !== null && target !== undefined;
      if (target && this.autoAim) {
        const delta = shortestAngle(player.yaw, this.autoAim.targetYaw);
        const maxTurn = GameConfig.autoAim.turnSpeed * dt;
        player.yaw += Math.max(-maxTurn, Math.min(maxTurn, delta));
        return;
      }
      this.faceMovement(player, input, dt);
      return;
    }

    this.autoAim?.reset();
    player.aiming = input.aim.active;
    let target: number | null = null;
    if (input.aim.active) {
      const d = stickToWorld(input.aim.x, input.aim.y);
      if (d.x !== 0 || d.z !== 0) target = Math.atan2(d.x, d.z);
    } else if (player.speed01 > 0.05) {
      const d = stickToWorld(input.move.x, input.move.y);
      target = Math.atan2(d.x, d.z);
    }
    if (target === null) return;

    const k = 1 - Math.exp(-GameConfig.player.turnRate * dt);
    player.yaw += shortestAngle(player.yaw, target) * k;
  }

  private faceMovement(player: PlayerState, input: InputState, dt: number): void {
    if (player.speed01 <= 0.05) return;
    const d = stickToWorld(input.move.x, input.move.y);
    const target = Math.atan2(d.x, d.z);
    const k = 1 - Math.exp(-GameConfig.player.turnRate * dt);
    player.yaw += shortestAngle(player.yaw, target) * k;
  }
}
