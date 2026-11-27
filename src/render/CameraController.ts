import {OrthographicCamera} from 'three';
import {GameConfig} from '../core/GameConfig';
import type {RoomBounds} from '../world/RoomBounds';

export type CameraMode = 'fit' | 'follow';

/** Fixed-angle orthographic camera looking at the XZ ground plane from the +Z side. */
export class CameraController {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  private aspect = 16 / 9;
  private viewHeight: number = GameConfig.camera.followViewHeight;
  private focus = {x: 0, z: 0};
  private readonly pitch = (GameConfig.camera.pitchDeg * Math.PI) / 180;

  constructor(
    private readonly bounds: RoomBounds,
    private mode: CameraMode = 'follow',
  ) {
    this.applyMode();
  }

  setMode(mode: CameraMode): void {
    this.mode = mode;
    this.applyMode();
  }

  setViewport(width: number, height: number): void {
    this.aspect = Math.max(width, 1) / Math.max(height, 1);
    this.applyMode();
  }

  /** Snap to a target instantly (e.g. on spawn). */
  snapTo(x: number, z: number): void {
    this.focus = this.clamp(x, z);
    this.place();
  }

  follow(x: number, z: number, dt: number): void {
    const target = this.clamp(x, z);
    const k = this.mode === 'fit' ? 1 : 1 - Math.exp(-GameConfig.camera.followSmoothing * dt);
    this.focus.x += (target.x - this.focus.x) * k;
    this.focus.z += (target.z - this.focus.z) * k;
    this.place();
  }

  private applyMode(): void {
    const area = this.bounds.area;
    if (this.mode === 'fit') {
      const roomW = area.maxX - area.minX;
      const roomD = area.maxZ - area.minZ;
      const projectedDepth =
        roomD * Math.sin(this.pitch) + GameConfig.room.wallHeight * Math.cos(this.pitch);
      this.viewHeight = Math.max(projectedDepth, roomW / this.aspect) * GameConfig.camera.fitMargin;
    } else {
      this.viewHeight = GameConfig.camera.followViewHeight;
    }

    const halfH = this.viewHeight / 2;
    const halfW = halfH * this.aspect;
    const cam = this.camera;
    cam.left = -halfW;
    cam.right = halfW;
    cam.top = halfH;
    cam.bottom = -halfH;
    cam.updateProjectionMatrix();
    this.focus = this.mode === 'fit' ? {x: (area.minX + area.maxX) / 2, z: (area.minZ + area.maxZ) / 2} : this.clamp(this.focus.x, this.focus.z);
    this.place();
  }

  private clamp(x: number, z: number): {x: number; z: number} {
    if (this.mode === 'fit') {
      const a = this.bounds.area;
      return {x: (a.minX + a.maxX) / 2, z: (a.minZ + a.maxZ) / 2};
    }
    const halfX = (this.viewHeight / 2) * this.aspect;
    // One screen unit vertically spans 1/sin(pitch) units on the ground.
    const halfZ = this.viewHeight / 2 / Math.sin(this.pitch);
    return this.bounds.clampView(x, z, halfX, halfZ);
  }

  private place(): void {
    const dist = 40;
    this.camera.position.set(
      this.focus.x,
      Math.sin(this.pitch) * dist,
      this.focus.z + Math.cos(this.pitch) * dist,
    );
    this.camera.lookAt(this.focus.x, 0, this.focus.z);
  }
}
