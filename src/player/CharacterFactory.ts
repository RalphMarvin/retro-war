import {Group, Mesh} from 'three';
import type {GeometryLibrary} from '../render/GeometryLibrary';
import {type MaterialLibrary, Palette} from '../render/MaterialLibrary';

export interface CharacterRig {
  root: Group;
  body: Group;
  torso: Mesh;
  leftArm: Group;
  rightArm: Group;
  leftLeg: Group;
  rightLeg: Group;
  /** Attach point for the equipped weapon model (see WeaponModelFactory). */
  weaponMount: Group;
}

/** Primitive-based mercenary. Local forward is +Z; feet at y = 0. */
export function createMercenary(geo: GeometryLibrary, mats: MaterialLibrary): CharacterRig {
  const part = (
    g: 'box' | 'sphere',
    color: number,
    sx: number,
    sy: number,
    sz: number,
    x = 0,
    y = 0,
    z = 0,
  ): Mesh => {
    const m = new Mesh(g === 'box' ? geo.unitBox() : geo.unitSphere(), mats.toon(color));
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    return m;
  };

  const root = new Group();
  const body = new Group();
  root.add(body);

  const torso = part('box', Palette.armor, 0.6, 0.65, 0.35, 0, 1.1, 0);
  body.add(torso);
  body.add(part('sphere', Palette.skin, 0.34, 0.34, 0.34, 0, 1.62, 0));
  body.add(part('box', Palette.armorDark, 0.38, 0.14, 0.38, 0, 1.76, 0)); // helmet
  body.add(part('box', Palette.accent, 0.62, 0.08, 0.37, 0, 0.8, 0)); // belt

  const limb = (x: number, y: number, color: number, w: number, h: number): Group => {
    const pivot = new Group();
    pivot.position.set(x, y, 0);
    pivot.add(part('box', color, w, h, w, 0, -h / 2, 0));
    return pivot;
  };

  const leftArm = limb(-0.4, 1.38, Palette.armor, 0.18, 0.6);
  const rightArm = limb(0.4, 1.38, Palette.armor, 0.18, 0.6);
  const leftLeg = limb(-0.16, 0.78, Palette.armorDark, 0.22, 0.78);
  const rightLeg = limb(0.16, 0.78, Palette.armorDark, 0.22, 0.78);
  body.add(leftArm, rightArm, leftLeg, rightLeg);

  const weaponMount = new Group();
  weaponMount.position.set(0.12, 1.15, 0.45);
  body.add(weaponMount);

  return {root, body, torso, leftArm, rightArm, leftLeg, rightLeg, weaponMount};
}
