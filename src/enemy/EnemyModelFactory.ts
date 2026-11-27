import {Group, Mesh} from 'three';
import type {GeometryLibrary} from '../render/GeometryLibrary';
import type {MaterialLibrary} from '../render/MaterialLibrary';
import type {EnemyDefinition} from './EnemyDefinition';

export interface EnemyModel {
  /** Faces +Z; the view rotates it to `facing`. */
  body: Group;
  /** Part that swings or raises during a wind-up. */
  weapon: Group;
  /** Rest and wind-up weapon pitch (radians about X). */
  weaponRest: number;
  weaponRaised: number;
  /** Total height, used to place the health bar. */
  height: number;
}

type Shape = 'box' | 'sphere' | 'cylinder';

/**
 * Builds a procedural model per enemy type. Silhouettes differ by proportion and gear,
 * not just colour: rifleman = tall, slim, long rifle; assault = wide, hunched, shield + blade;
 * heavy = huge and boxy with a barrel cluster.
 */
export function createEnemyModel(def: EnemyDefinition, geo: GeometryLibrary, mats: MaterialLibrary): EnemyModel {
  const part = (parent: Group, shape: Shape, color: number, sx: number, sy: number, sz: number, x: number, y: number, z = 0): Mesh => {
    const g = shape === 'box' ? geo.unitBox() : shape === 'sphere' ? geo.unitSphere() : geo.unitCylinder();
    const m = new Mesh(g, mats.toon(color));
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const body = new Group();
  const weapon = new Group();
  body.add(weapon);
  // Re-centres the weapon group on its pivot so it swings about the shoulder, not the feet.
  const pivot = (y: number): void => {
    weapon.position.y = y;
    weapon.children.forEach((c) => (c.position.y -= y));
  };

  switch (def.id) {
    case 'assault': {
      part(body, 'box', 0x3a1c1c, 0.34, 0.7, 0.34, -0.2, 0.35);
      part(body, 'box', 0x3a1c1c, 0.34, 0.7, 0.34, 0.2, 0.35);
      const torso = part(body, 'box', 0xb4443a, 1.0, 0.75, 0.55, 0, 1.0, 0.12);
      torso.rotation.x = 0.25; // hunched, leaning into the charge
      part(body, 'box', 0x7f1d1d, 0.42, 0.3, 0.42, -0.62, 1.4, 0.1); // shoulder pads
      part(body, 'box', 0x7f1d1d, 0.42, 0.3, 0.42, 0.62, 1.4, 0.1);
      part(body, 'sphere', 0xd8a47f, 0.34, 0.34, 0.34, 0, 1.55, 0.3);
      part(body, 'box', 0x111827, 0.4, 0.14, 0.4, 0, 1.76, 0.3); // helmet
      part(body, 'box', 0x94a3b8, 0.1, 0.9, 0.8, -0.65, 1.0, 0.5); // riot shield
      part(weapon, 'box', 0xcbd5e1, 0.1, 0.1, 0.7, 0.55, 1.0, 0.55); // blade
      pivot(1.0);
      return {body, weapon, weaponRest: 0, weaponRaised: -0.9, height: 2.05};
    }
    case 'heavy': {
      part(body, 'box', 0x1f2937, 0.5, 0.9, 0.5, -0.3, 0.45);
      part(body, 'box', 0x1f2937, 0.5, 0.9, 0.5, 0.3, 0.45);
      part(body, 'box', 0x4b5563, 1.3, 1.0, 0.8, 0, 1.4);
      part(body, 'box', 0x374151, 0.6, 0.3, 0.6, 0, 2.05);
      part(body, 'box', 0xf59e0b, 0.5, 0.1, 0.1, 0, 2.05, 0.28); // visor slit
      part(weapon, 'box', 0x111827, 0.3, 0.3, 0.5, 0.55, 1.4, 0.4);
      for (const dx of [-0.1, 0.1]) {
        for (const dy of [-0.1, 0.1]) part(weapon, 'cylinder', 0x374151, 0.09, 1.0, 0.09, 0.55 + dx, 1.4 + dy, 1.0).rotation.x = Math.PI / 2;
      }
      pivot(1.4);
      return {body, weapon, weaponRest: 0, weaponRaised: -0.25, height: 2.45};
    }
    default: {
      part(body, 'box', 0x1f2937, 0.2, 0.8, 0.22, -0.13, 0.4);
      part(body, 'box', 0x1f2937, 0.2, 0.8, 0.22, 0.13, 0.4);
      part(body, 'box', 0x9f2f2f, 0.45, 0.8, 0.3, 0, 1.2);
      part(body, 'sphere', 0xd8a47f, 0.28, 0.3, 0.28, 0, 1.8);
      part(body, 'box', 0x5c1b1b, 0.34, 0.1, 0.34, 0, 1.97); // cap
      part(weapon, 'box', 0x111827, 0.09, 0.12, 1.15, 0.25, 1.15, 0.6); // long rifle
      part(weapon, 'box', 0x78350f, 0.1, 0.14, 0.3, 0.25, 1.12, 0.1); // stock
      pivot(1.15);
      return {body, weapon, weaponRest: 0, weaponRaised: -0.35, height: 2.15};
    }
  }
}
