import {type Camera, WebGLRenderer} from 'three';
import {FrameLoop} from './FrameLoop';
import type {RenderScene, Renderer} from './types';
import type {ThreeScene} from './ThreeScene';

export interface RendererLifecycle {
  onBackground?: () => void;
  onForeground?: () => void;
}

export class ThreeRenderer implements Renderer {
  private readonly gl: WebGLRenderer;
  private readonly loop: FrameLoop;
  private scene: ThreeScene | null = null;
  private camera: Camera | null = null;
  private onFrame: ((dt: number) => void) | null = null;
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly lifecycle: RendererLifecycle = {},
    maxDelta = 0.05,
  ) {
    this.gl = new WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.loop = new FrameLoop((dt) => this.frame(dt), maxDelta);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  get running(): boolean {
    return this.loop.running;
  }

  setView(scene: RenderScene, camera: Camera): void {
    this.scene = scene as ThreeScene;
    this.camera = camera;
  }

  resize(width: number, height: number): void {
    this.gl.setSize(width, height, false);
  }

  start(onFrame: (dt: number) => void): void {
    if (this.disposed) return;
    this.onFrame = onFrame;
    this.loop.start();
  }

  pause(): void {
    this.loop.pause();
  }

  resume(): void {
    if (!this.disposed) this.loop.resume();
  }

  stop(): void {
    this.loop.stop();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loop.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.scene?.dispose();
    this.scene = null;
    this.camera = null;
    this.onFrame = null;
    this.gl.dispose();
    this.gl.forceContextLoss();
  }

  private frame(dt: number): void {
    this.onFrame?.(dt);
    if (this.scene && this.camera) this.gl.render(this.scene.scene, this.camera);
  }

  private onVisibility = (): void => {
    if (document.hidden) {
      this.pause();
      this.lifecycle.onBackground?.();
    } else {
      this.resume();
      this.lifecycle.onForeground?.();
    }
  };
}
