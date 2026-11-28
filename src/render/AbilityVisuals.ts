import {Color, type Material, Mesh, MeshBasicMaterial, type Object3D} from 'three';
import type {GameEvents} from '../core/GameEvents';
import type {CharacterRig} from '../player/CharacterFactory';
import type {GeometryLibrary} from './GeometryLibrary';

const SHIELD_COLOR = 0x38bdf8;
const GHOST_OPACITY = 0.25;

/** Activation effects (§8): a pulsing shield bubble and a see-through ghosted operative. */
export class AbilityVisuals {
  private readonly shield: Mesh;
  private readonly shieldMat = new MeshBasicMaterial({color: new Color(SHIELD_COLOR), transparent: true, opacity: 0.3, depthWrite: false});
  private ghosted = new Map<Mesh, Material | Material[]>();
  private ghostClones: Material[] = [];
  private time = 0;
  private readonly offs: (() => void)[];

  constructor(
    private readonly rig: CharacterRig,
    geo: GeometryLibrary,
    events: Pick<GameEvents, 'on'>,
  ) {
    this.shield = new Mesh(geo.unitSphere(), this.shieldMat);
    this.shield.scale.set(1.9, 2.3, 1.9);
    this.shield.position.y = 1.0;
    this.shield.visible = false;
    rig.root.add(this.shield);
    this.offs = [
      events.on('abilityActivated', ({id}) => this.start(id)),
      events.on('abilityEnded', ({id}) => this.stop(id)),
    ];
  }

  get shieldVisible(): boolean {
    return this.shield.visible;
  }

  get ghostActive(): boolean {
    return this.ghosted.size > 0;
  }

  update(dt: number): void {
    if (!this.shield.visible) return;
    this.time += dt;
    this.shieldMat.opacity = 0.28 + 0.1 * Math.sin(this.time * 10);
  }

  private start(id: string): void {
    if (id === 'energyShield') this.shield.visible = true;
    if (id === 'invisibility') this.ghost(true);
  }

  private stop(id: string): void {
    if (id === 'energyShield') this.shield.visible = false;
    if (id === 'invisibility') this.ghost(false);
  }

  private ghost(on: boolean): void {
    if (on && this.ghosted.size === 0) {
      this.rig.body.traverse((o: Object3D) => {
        const m = o as Mesh;
        if (!m.isMesh || Array.isArray(m.material)) return;
        this.ghosted.set(m, m.material);
        const clone = m.material.clone();
        clone.transparent = true;
        clone.opacity = GHOST_OPACITY;
        clone.depthWrite = false;
        this.ghostClones.push(clone);
        m.material = clone;
      });
    } else if (!on) {
      this.ghosted.forEach((orig, mesh) => (mesh.material = orig));
      this.ghosted.clear();
      this.ghostClones.forEach((c) => c.dispose());
      this.ghostClones = [];
    }
  }

  dispose(): void {
    this.ghost(false);
    this.offs.forEach((o) => o());
    this.rig.root.remove(this.shield);
    this.shieldMat.dispose();
  }
}
