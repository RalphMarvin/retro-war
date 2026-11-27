import {AmbientLight, DirectionalLight, Group, Mesh} from 'three';
import {GameConfig} from '../core/GameConfig';
import type {RoomLayout} from '../world/RoomLayout';
import type {AABB} from '../world/collisionMath';
import type {GeometryLibrary} from './GeometryLibrary';
import {type MaterialLibrary, Palette} from './MaterialLibrary';

function boxMesh(
  geo: GeometryLibrary,
  mats: MaterialLibrary,
  color: number,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
): Mesh {
  const m = new Mesh(geo.unitBox(), mats.toon(color));
  m.position.set(cx, cy, cz);
  m.scale.set(sx, sy, sz);
  return m;
}

/** Builds the visual room (floor, walls, props, two lights). Colliders live in the layout. */
export function buildRoom(layout: RoomLayout, geo: GeometryLibrary, mats: MaterialLibrary): Group {
  const group = new Group();
  const {minX, maxX, minZ, maxZ} = layout.bounds;
  const wallH = GameConfig.room.wallHeight;

  const floor = new Mesh(geo.unitPlane(), mats.toon(Palette.floor));
  floor.scale.set(maxX - minX, 1, maxZ - minZ);
  floor.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  group.add(floor);

  layout.walls.forEach((w: AABB) => {
    group.add(
      boxMesh(
        geo,
        mats,
        Palette.wall,
        (w.minX + w.maxX) / 2,
        wallH / 2,
        (w.minZ + w.maxZ) / 2,
        w.maxX - w.minX,
        wallH,
        w.maxZ - w.minZ,
      ),
    );
  });

  layout.obstacles.forEach(({visual: v}) => {
    group.add(boxMesh(geo, mats, v.color, v.cx, v.sy / 2, v.cz, v.sx, v.sy, v.sz));
  });

  group.add(new AmbientLight(0xffffff, 1.2));
  const sun = new DirectionalLight(0xffffff, 2.6);
  sun.position.set(-8, 10, -3);
  group.add(sun);

  return group;
}
