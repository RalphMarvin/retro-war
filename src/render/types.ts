import type {Camera, Object3D} from 'three';

export interface RenderScene {
  add(object: Object3D): void;
  remove(object: Object3D): void;
  dispose(): void;
}

export interface Renderer {
  readonly running: boolean;
  setView(scene: RenderScene, camera: Camera): void;
  resize(width: number, height: number): void;
  start(onFrame: (dt: number) => void): void;
  pause(): void;
  resume(): void;
  stop(): void;
  dispose(): void;
}
