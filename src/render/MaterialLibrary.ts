import {DataTexture, MeshToonMaterial, NearestFilter, RedFormat} from 'three';

/** Shared toon materials keyed by colour, all using one 3-step gradient map. */
export class MaterialLibrary {
  private readonly gradient: DataTexture;
  private readonly cache = new Map<number, MeshToonMaterial>();

  constructor() {
    this.gradient = new DataTexture(new Uint8Array([90, 170, 255]), 3, 1, RedFormat);
    this.gradient.minFilter = NearestFilter;
    this.gradient.magFilter = NearestFilter;
    this.gradient.generateMipmaps = false;
    this.gradient.needsUpdate = true;
  }

  toon(color: number): MeshToonMaterial {
    let m = this.cache.get(color);
    if (!m) {
      m = new MeshToonMaterial({color, gradientMap: this.gradient});
      this.cache.set(color, m);
    }
    return m;
  }

  dispose(): void {
    this.cache.forEach((m) => m.dispose());
    this.cache.clear();
    this.gradient.dispose();
  }
}

export const Palette = {
  floor: 0x3b4252,
  wall: 0x5b6577,
  skin: 0xe0b48f,
  armor: 0x3f6b4a,
  armorDark: 0x2c4a34,
  gun: 0x1f2937,
  accent: 0xd97706,
} as const;

/** Hostile colours sit in warm reds/purples/greys so they never read as the green player; shape carries the type. */
export const HostilePalette = {
  skin: 0xd8a47f,
  boots: 0x1f2937,
  steel: 0x94a3b8,
  gunmetal: 0x111827,
  rifleman: {body: 0x9f2f2f, cap: 0x5c1b1b, stock: 0x78350f},
  assault: {legs: 0x3a1c1c, torso: 0xb4443a, pads: 0x7f1d1d, helmet: 0x111827},
  heavy: {legs: 0x1f2937, torso: 0x4b5563, helmet: 0x374151, visor: 0xf59e0b, pads: 0x6b7280, ammo: 0x92400e},
  boss: {legs: 0x3b0764, torso: 0x6d28d9, pads: 0x4c1d95, crown: 0xfacc15, core: 0x7c3aed},
} as const;
