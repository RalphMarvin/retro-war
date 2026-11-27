import {BoxGeometry, CylinderGeometry, type BufferGeometry, PlaneGeometry, SphereGeometry} from 'three';

/** Shared geometries, created lazily and disposed together. */
export class GeometryLibrary {
  private readonly cache = new Map<string, BufferGeometry>();

  private get<T extends BufferGeometry>(key: string, make: () => T): T {
    let g = this.cache.get(key) as T | undefined;
    if (!g) {
      g = make();
      this.cache.set(key, g);
    }
    return g;
  }

  /** Unit cube; scale meshes to size. */
  unitBox(): BoxGeometry {
    return this.get('box', () => new BoxGeometry(1, 1, 1));
  }

  unitPlane(): PlaneGeometry {
    return this.get('plane', () => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  }

  unitSphere(): SphereGeometry {
    return this.get('sphere', () => new SphereGeometry(0.5, 16, 12));
  }

  unitCylinder(): CylinderGeometry {
    return this.get('cylinder', () => new CylinderGeometry(0.5, 0.5, 1, 12));
  }

  dispose(): void {
    this.cache.forEach((g) => g.dispose());
    this.cache.clear();
  }
}
