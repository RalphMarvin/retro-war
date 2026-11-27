import {GameConfig} from '../core/GameConfig';
import type {InputState} from '../input/InputState';
import type {RoomBounds} from '../world/RoomBounds';
import type {Vec2} from '../world/collisionMath';
import type {PlayerState} from './PlayerState';

export interface MoveResolver {
  move(from: Vec2, dx: number, dz: number, radius: number): Vec2;
}

/** Screen-up on the stick maps to -Z in the world (the camera looks down -Z). */
export function stickToWorld(x: number, y: number): Vec2 {
  return {x, z: -y};
}

export class PlayerMovement {
  constructor(
    private readonly resolver: MoveResolver,
    private readonly bounds: RoomBounds,
  ) {}

  update(player: PlayerState, input: InputState, dt: number): void {
    player.prevX = player.x;
    player.prevZ = player.z;

    const dir = stickToWorld(input.move.x, input.move.y);
    const len = Math.hypot(dir.x, dir.z);
    const scale = len > 1 ? 1 / len : 1;
    const speed = GameConfig.player.moveSpeed;
    const dx = dir.x * scale * speed * dt;
    const dz = dir.z * scale * speed * dt;

    if (dx === 0 && dz === 0) {
      player.speed01 = 0;
      return;
    }

    const moved = this.resolver.move({x: player.x, z: player.z}, dx, dz, player.radius);
    const safe = this.bounds.clampPoint(moved.x, moved.z, player.radius);
    player.x = safe.x;
    player.z = safe.z;
    const actual = Math.hypot(player.x - player.prevX, player.z - player.prevZ) / dt;
    player.speed01 = Math.min(actual / speed, 1);
  }
}
