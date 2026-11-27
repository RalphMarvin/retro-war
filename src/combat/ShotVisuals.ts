import {Mesh, MeshBasicMaterial} from 'three';
import type {Object3D} from 'three';
import {GameConfig} from '../core/GameConfig';
import type {GameEvents} from '../core/GameEvents';
import type {GeometryLibrary} from '../render/GeometryLibrary';

interface Pooled {
  mesh: Mesh;
  life: number;
  total: number;
}

const TRACER_WIDTH = 0.05;
const FLASH_SIZE = 0.45;

/**
 * Muzzle flash and bullet tracers from `shotResolved` events.
 * Meshes are preallocated; when the pool is exhausted the oldest tracer is reused.
 */
export class ShotVisuals {
  private readonly tracers: Pooled[] = [];
  private readonly flash: Pooled;
  private readonly tracerMat = new MeshBasicMaterial({color: 0xfde68a, transparent: true, depthWrite: false});
  private readonly flashMat = new MeshBasicMaterial({color: 0xfff3b0, transparent: true, depthWrite: false});
  private next = 0;
  private readonly off: () => void;

  constructor(
    private readonly parent: Object3D,
    geo: GeometryLibrary,
    events: GameEvents,
  ) {
    for (let i = 0; i < GameConfig.combat.tracerPoolSize; i++) {
      const mesh = new Mesh(geo.unitBox(), this.tracerMat);
      mesh.visible = false;
      parent.add(mesh);
      this.tracers.push({mesh, life: 0, total: GameConfig.combat.tracerTime});
    }
    const flashMesh = new Mesh(geo.unitSphere(), this.flashMat);
    flashMesh.visible = false;
    parent.add(flashMesh);
    this.flash = {mesh: flashMesh, life: 0, total: GameConfig.combat.muzzleFlashTime};

    this.off = events.on('shotResolved', (e) => this.onShot(e.originX, e.originZ, e.rays));
  }

  private onShot(ox: number, oz: number, rays: {endX: number; endZ: number}[]): void {
    const {muzzleHeight, muzzleOffset} = GameConfig.combat;
    rays.forEach((r, i) => {
      const dx = r.endX - ox;
      const dz = r.endZ - oz;
      const len = Math.hypot(dx, dz);
      if (len < 1e-3) return;
      const ux = dx / len;
      const uz = dz / len;
      const start = Math.min(muzzleOffset, len);
      const length = len - start;

      if (i === 0) {
        const f = this.flash;
        f.mesh.position.set(ox + ux * start, muzzleHeight, oz + uz * start);
        f.mesh.scale.setScalar(FLASH_SIZE * (0.8 + Math.random() * 0.4));
        f.mesh.visible = true;
        f.life = f.total;
      }
      if (length < 0.05) return;

      const t = this.tracers[this.next];
      this.next = (this.next + 1) % this.tracers.length;
      const mid = start + length / 2;
      t.mesh.position.set(ox + ux * mid, muzzleHeight, oz + uz * mid);
      t.mesh.rotation.y = Math.atan2(ux, uz);
      t.mesh.scale.set(TRACER_WIDTH, TRACER_WIDTH, length);
      t.mesh.visible = true;
      t.life = t.total;
    });
  }

  update(dt: number): void {
    this.tick(this.flash, dt);
    for (const t of this.tracers) this.tick(t, dt);
  }

  private tick(p: Pooled, dt: number): void {
    if (p.life <= 0) return;
    p.life -= dt;
    if (p.life <= 0) p.mesh.visible = false;
  }

  dispose(): void {
    this.off();
    this.tracerMat.dispose();
    this.flashMat.dispose();
    this.parent.remove(this.flash.mesh);
    for (const t of this.tracers) this.parent.remove(t.mesh);
  }
}
