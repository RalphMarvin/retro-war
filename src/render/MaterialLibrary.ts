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
