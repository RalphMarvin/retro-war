import {Group, Mesh} from 'three';
import type {GeometryLibrary} from './GeometryLibrary';
import {type MaterialLibrary, Palette} from './MaterialLibrary';

const WOOD = 0x6b4423;
const STEEL = 0x4b5563;

/** Primitive first-person-style weapon meshes. Local forward is +Z, origin at the grip. */
export function createWeaponModel(weaponId: string, geo: GeometryLibrary, mats: MaterialLibrary): Group {
  const g = new Group();
  g.name = `weapon:${weaponId}`;
  const box = (color: number, sx: number, sy: number, sz: number, x: number, y: number, z: number): Mesh => {
    const m = new Mesh(geo.unitBox(), mats.toon(color));
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const barrel = (color: number, radius: number, length: number, x: number, y: number, z: number): Mesh => {
    const m = new Mesh(geo.unitCylinder(), mats.toon(color));
    m.scale.set(radius * 2, length, radius * 2);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };

  switch (weaponId) {
    case 'assaultRifle':
      box(Palette.gun, 0.1, 0.15, 0.7, 0, 0, 0.3); // receiver
      barrel(STEEL, 0.025, 0.4, 0, 0.02, 0.8); // barrel
      box(Palette.gun, 0.09, 0.2, 0.12, 0, -0.16, 0.25).rotation.x = 0.25; // curved magazine
      box(Palette.gun, 0.09, 0.14, 0.3, 0, -0.02, -0.2); // stock
      box(Palette.accent, 0.04, 0.05, 0.12, 0, 0.1, 0.4); // optic
      break;
    case 'shotgun':
      barrel(STEEL, 0.04, 0.95, 0, 0.02, 0.5); // wide barrel
      barrel(STEEL, 0.03, 0.7, 0, -0.04, 0.4); // magazine tube
      box(WOOD, 0.12, 0.1, 0.22, 0, -0.05, 0.45); // pump grip
      box(Palette.gun, 0.1, 0.14, 0.25, 0, 0, 0); // receiver
      box(WOOD, 0.1, 0.16, 0.35, 0, -0.04, -0.28); // stock
      break;
    default:
      box(Palette.gun, 0.08, 0.1, 0.32, 0, 0.05, 0.1); // slide
      box(Palette.gun, 0.08, 0.2, 0.09, 0, -0.08, 0); // grip
      box(Palette.accent, 0.03, 0.03, 0.04, 0, 0.11, 0.24); // front sight
  }
  return g;
}

/** Holds one model per weapon on a mount and shows only the active one. */
export class WeaponModelSet {
  private readonly models = new Map<string, Group>();

  constructor(
    private readonly mount: Group,
    private readonly geo: GeometryLibrary,
    private readonly mats: MaterialLibrary,
  ) {}

  show(weaponId: string): void {
    this.models.forEach((m) => (m.visible = false));
    let model = this.models.get(weaponId);
    if (!model) {
      model = createWeaponModel(weaponId, this.geo, this.mats);
      this.models.set(weaponId, model);
      this.mount.add(model);
    }
    model.visible = true;
  }
}
