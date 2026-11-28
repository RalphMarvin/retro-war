import {Group, Mesh} from 'three';
import type {CompiledProp} from '../world/compileLayout';
import type {AABB} from '../world/collisionMath';
import type {GeometryLibrary} from './GeometryLibrary';
import type {MaterialLibrary} from './MaterialLibrary';

const DARK = 0x1f2937;
const ACCENT = 0xd97706;
const SCREEN = 0x38bdf8;

/** Builds prop visuals from shared primitives. Visual only; colliders come from the compiled layout. */
export class PropFactory {
  constructor(
    private readonly geo: GeometryLibrary,
    private readonly mats: MaterialLibrary,
  ) {}

  private box(parent: Group, color: number, x: number, y: number, z: number, sx: number, sy: number, sz: number): Mesh {
    const m = new Mesh(this.geo.unitBox(), this.mats.toon(color));
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    return m;
  }

  private cylinder(parent: Group, color: number, y: number, sx: number, sy: number, sz: number): Mesh {
    const m = new Mesh(this.geo.unitCylinder(), this.mats.toon(color));
    m.position.set(0, y, 0);
    m.scale.set(sx, sy, sz);
    parent.add(m);
    return m;
  }

  /** The prop is placed at its centre and rotated about Y, matching the collider footprint. */
  create(p: CompiledProp): Group {
    const g = new Group();
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.rotationRad;
    const {sx, sy, sz, color} = p;
    switch (p.type) {
      case 'crate':
        this.box(g, color, 0, sy / 2, 0, sx, sy, sz);
        this.box(g, DARK, 0, sy / 2, 0, sx * 1.02, sy * 0.12, sz * 1.02);
        break;
      case 'supplyBox':
        this.box(g, color, 0, sy / 2, 0, sx, sy, sz);
        this.box(g, ACCENT, 0, sy + 0.03, 0, sx * 0.9, 0.06, sz * 0.9);
        break;
      case 'barrel':
        this.cylinder(g, color, sy / 2, sx, sy, sz);
        this.cylinder(g, DARK, sy * 0.3, sx * 1.04, 0.08, sz * 1.04);
        this.cylinder(g, DARK, sy * 0.7, sx * 1.04, 0.08, sz * 1.04);
        break;
      case 'console':
        this.box(g, color, 0, sy * 0.4, 0, sx, sy * 0.8, sz);
        this.box(g, SCREEN, 0, sy * 0.9, -sz * 0.2, sx * 0.8, 0.3, 0.08).rotation.x = -0.5;
        break;
      case 'serverRack':
        this.box(g, color, 0, sy / 2, 0, sx, sy, sz);
        for (let i = 0; i < 5; i++) this.box(g, i % 2 ? 0x22c55e : SCREEN, sx * 0.25, 0.3 + i * 0.35, sz / 2 + 0.01, 0.12, 0.06, 0.02);
        break;
      case 'labTable':
        this.box(g, color, 0, sy - 0.06, 0, sx, 0.12, sz);
        this.box(g, DARK, 0, (sy - 0.12) / 2, 0, sx * 0.9, sy - 0.12, sz * 0.8);
        this.box(g, SCREEN, -sx * 0.25, sy + 0.05, 0, 0.5, 0.1, 0.35);
        break;
    }
    return g;
  }

  /** A sliding barrier filling a door opening. */
  createDoor(barrier: AABB, height: number): Group {
    const g = new Group();
    const w = barrier.maxX - barrier.minX;
    const d = barrier.maxZ - barrier.minZ;
    g.position.set((barrier.minX + barrier.maxX) / 2, 0, (barrier.minZ + barrier.maxZ) / 2);
    this.box(g, 0x475569, 0, height / 2, 0, w, height, d * 0.6);
    this.box(g, ACCENT, 0, height * 0.85, 0, w, 0.12, d * 0.7);
    return g;
  }

  createDrive(): Group {
    const g = new Group();
    this.box(g, 0x0f172a, 0, 0.45, 0, 0.5, 0.12, 0.34);
    this.box(g, 0x22d3ee, 0.12, 0.52, 0, 0.18, 0.02, 0.18);
    this.box(g, 0x22d3ee, 0, 0.05, 0, 0.7, 0.04, 0.7);
    return g;
  }

  /** Server terminal / weapons cache target. */
  createTerminal(size: number): Group {
    const g = new Group();
    this.box(g, 0x334155, 0, 0.7, 0, size, 1.4, size * 0.8);
    this.box(g, 0xef4444, 0, 1.0, size * 0.41, size * 0.7, 0.4, 0.04);
    this.box(g, ACCENT, 0, 1.45, 0, size * 1.05, 0.1, size * 0.85);
    return g;
  }
}
