import {Color, type Object3D, Scene} from 'three';
import {disposeScene} from './disposeScene';
import type {RenderScene} from './types';

export class ThreeScene implements RenderScene {
  readonly scene = new Scene();

  constructor(background = 0x0b1220) {
    this.scene.background = new Color(background);
  }

  add(object: Object3D): void {
    this.scene.add(object);
  }

  remove(object: Object3D): void {
    this.scene.remove(object);
  }

  dispose(): void {
    disposeScene(this.scene);
    this.scene.clear();
  }
}
