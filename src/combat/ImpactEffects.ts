import {type Object3D, Mesh, MeshBasicMaterial} from 'three';
import {GameConfig} from '../core/GameConfig';
import type {GameEvents} from '../core/GameEvents';
import type {GeometryLibrary} from '../render/GeometryLibrary';

interface Pop {
  mesh: Mesh;
  mat: MeshBasicMaterial;
  life: number;
  total: number;
  size: number;
}

const IMPACT_SIZE = 0.35;

/**
 * Short cartoon pops where shots land and when enemies fall.
 * A fixed pool is preallocated; when it is exhausted the oldest pop is reused, so effects never grow unbounded.
 */
export class ImpactEffects {
  private readonly pops: Pop[] = [];
  private next = 0;
  private readonly offs: (() => void)[] = [];

  constructor(
    private readonly parent: Object3D,
    geo: GeometryLibrary,
    events: GameEvents,
  ) {
    const cfg = GameConfig.effects;
    for (let i = 0; i < cfg.impactPoolSize; i++) {
      const mat = new MeshBasicMaterial({color: cfg.wallImpactColor, transparent: true, depthWrite: false});
      const mesh = new Mesh(geo.unitSphere(), mat);
      mesh.visible = false;
      parent.add(mesh);
      this.pops.push({mesh, mat, life: 0, total: cfg.impactTime, size: IMPACT_SIZE});
    }
    this.offs.push(
      events.on('shotResolved', (e) => {
        for (const r of e.rays) if (r.hit !== 'none') this.spawn(r.endX, r.endZ, r.hit === 'actor' ? cfg.actorImpactColor : cfg.wallImpactColor, IMPACT_SIZE);
      }),
      events.on('enemyDefeated', (e) => this.spawn(e.x, e.z, cfg.deathBurstColor, IMPACT_SIZE * cfg.deathBurstScale * (e.boss ? 2.5 : 1))),
    );
  }

  /** Pops currently animating. */
  get activeCount(): number {
    return this.pops.filter((p) => p.life > 0).length;
  }

  get poolSize(): number {
    return this.pops.length;
  }

  spawn(x: number, z: number, color: number, size: number): void {
    const p = this.pops[this.next];
    this.next = (this.next + 1) % this.pops.length;
    p.life = p.total;
    p.size = size;
    p.mat.color.setHex(color);
    p.mesh.position.set(x, GameConfig.combat.muzzleHeight, z);
    p.mesh.visible = true;
  }

  update(dt: number): void {
    for (const p of this.pops) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.life = 0;
        p.mesh.visible = false;
        continue;
      }
      const k = 1 - p.life / p.total;
      p.mesh.scale.setScalar(p.size * (0.3 + 0.9 * k));
      p.mat.opacity = 1 - k;
    }
  }

  dispose(): void {
    this.offs.forEach((o) => o());
    this.offs.length = 0;
    for (const p of this.pops) {
      this.parent.remove(p.mesh);
      p.mat.dispose();
    }
    this.pops.length = 0;
  }
}
