import {type Camera, Group, Mesh, MeshBasicMaterial} from 'three';
import type {GameEvents} from '../core/GameEvents';
import type {Enemy} from '../enemy/Enemy';
import {EnemyView} from '../enemy/EnemyView';
import type {RoomVisuals} from '../room/RoomVisuals';
import type {CompiledRoom} from '../world/compileLayout';
import type {DestructibleTarget} from '../world/DestructibleTarget';
import type {Pickup} from '../world/Pickup';
import type {GeometryLibrary} from './GeometryLibrary';
import type {MaterialLibrary} from './MaterialLibrary';
import {PropFactory} from './PropFactory';
import {type BuiltRoom, RoomFactory} from './RoomFactory';
import type {ThreeScene} from './ThreeScene';

const EXPLOSION_TIME = 0.45;

interface Blast {
  mesh: Mesh;
  mat: MeshBasicMaterial;
  radius: number;
  age: number;
}

/** Render-side implementation of `RoomVisuals`: room meshes, enemy views, pickups, targets and blasts. */
export class RoomPresenter implements RoomVisuals {
  private readonly factory: RoomFactory;
  private readonly props: PropFactory;
  private built: BuiltRoom | null = null;
  private readonly extras = new Group();
  private enemyViews: EnemyView[] = [];
  private pickups = new Map<string, Group>();
  private targets = new Map<string, Group>();
  private blasts: Blast[] = [];
  private time = 0;
  private readonly offExplosion: () => void;

  constructor(
    private readonly scene: ThreeScene,
    private readonly geo: GeometryLibrary,
    private readonly mats: MaterialLibrary,
    events: GameEvents,
  ) {
    this.factory = new RoomFactory(geo, mats);
    this.props = new PropFactory(geo, mats);
    this.scene.add(this.extras);
    this.offExplosion = events.on('explosion', (e) => this.blast(e.x, e.z, e.radius));
  }

  buildRoom(room: CompiledRoom): void {
    this.built = this.factory.build(room);
    this.scene.add(this.built.root);
  }

  addEnemy(enemy: Enemy): void {
    const view = new EnemyView(enemy, this.geo, this.mats);
    this.enemyViews.push(view);
    this.extras.add(view.root);
  }

  addPickup(p: Pickup): void {
    const g = this.props.createDrive();
    g.position.set(p.x, 0, p.z);
    this.pickups.set(p.id, g);
    this.extras.add(g);
  }

  removePickup(id: string): void {
    const g = this.pickups.get(id);
    if (g) this.extras.remove(g);
    this.pickups.delete(id);
  }

  addTarget(t: DestructibleTarget): void {
    const g = this.props.createTerminal(t.size);
    g.position.set(t.x, 0, t.z);
    this.targets.set(t.id, g);
    this.extras.add(g);
  }

  removeTarget(id: string): void {
    const g = this.targets.get(id);
    if (g) this.extras.remove(g);
    this.targets.delete(id);
  }

  setDoorLocked(doorId: string, locked: boolean): void {
    this.built?.setDoorLocked(doorId, locked);
  }

  setExitActive(exitId: string, active: boolean): void {
    this.built?.setExitActive(exitId, active);
  }

  private blast(x: number, z: number, radius: number): void {
    const mat = new MeshBasicMaterial({color: 0xffa23a, transparent: true, opacity: 0.9, depthWrite: false});
    const mesh = new Mesh(this.geo.unitSphere(), mat);
    mesh.position.set(x, 0.8, z);
    this.extras.add(mesh);
    this.blasts.push({mesh, mat, radius, age: 0});
  }

  /** Per-frame visual sync. */
  update(dt: number, camera: Camera): void {
    this.time += dt;
    for (const v of this.enemyViews) v.update(camera);
    for (const g of this.pickups.values()) {
      g.rotation.y = this.time * 2;
      g.position.y = 0.15 + Math.sin(this.time * 3) * 0.08;
    }
    this.blasts = this.blasts.filter((b) => {
      b.age += dt;
      const k = b.age / EXPLOSION_TIME;
      if (k >= 1) {
        this.extras.remove(b.mesh);
        b.mat.dispose();
        return false;
      }
      b.mesh.scale.setScalar(b.radius * (0.3 + 1.4 * k));
      b.mat.opacity = 0.9 * (1 - k);
      return true;
    });
  }

  /** Releases everything created for the current room; shared geometry and materials stay with their libraries. */
  dispose(): void {
    if (this.built) this.scene.remove(this.built.root);
    this.built = null;
    this.enemyViews.forEach((v) => {
      this.extras.remove(v.root);
      v.dispose();
    });
    this.enemyViews = [];
    this.pickups.forEach((g) => this.extras.remove(g));
    this.pickups.clear();
    this.targets.forEach((g) => this.extras.remove(g));
    this.targets.clear();
    this.blasts.forEach((b) => {
      this.extras.remove(b.mesh);
      b.mat.dispose();
    });
    this.blasts = [];
  }

  destroy(): void {
    this.dispose();
    this.offExplosion();
    this.scene.remove(this.extras);
  }
}
