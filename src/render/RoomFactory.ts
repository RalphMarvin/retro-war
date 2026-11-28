import {AmbientLight, DirectionalLight, Group, Mesh} from 'three';
import {GameConfig} from '../core/GameConfig';
import type {CompiledRoom} from '../world/compileLayout';
import type {GeometryLibrary} from './GeometryLibrary';
import {type MaterialLibrary, Palette} from './MaterialLibrary';
import {PropFactory} from './PropFactory';

const EXIT_LOCKED = 0xb91c1c;
const EXIT_OPEN = 0x16a34a;

export interface BuiltRoom {
  root: Group;
  setDoorLocked(doorId: string, locked: boolean): void;
  setExitActive(exitId: string, active: boolean): void;
}

/** Converts a compiled layout into Three.js objects. Geometry and materials stay in the shared libraries. */
export class RoomFactory {
  private readonly props: PropFactory;

  constructor(
    private readonly geo: GeometryLibrary,
    private readonly mats: MaterialLibrary,
  ) {
    this.props = new PropFactory(geo, mats);
  }

  build(room: CompiledRoom): BuiltRoom {
    const root = new Group();
    const {minX, maxX, minZ, maxZ} = room.layout.bounds;
    const wallH = GameConfig.room.wallHeight;

    const floor = new Mesh(this.geo.unitPlane(), this.mats.toon(Palette.floor));
    floor.scale.set(maxX - minX, 1, maxZ - minZ);
    floor.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    root.add(floor);

    for (const w of room.layout.walls) {
      const m = new Mesh(this.geo.unitBox(), this.mats.toon(Palette.wall));
      m.position.set((w.minX + w.maxX) / 2, wallH / 2, (w.minZ + w.maxZ) / 2);
      m.scale.set(w.maxX - w.minX, wallH, w.maxZ - w.minZ);
      root.add(m);
    }

    const doors = new Map<string, Group>();
    for (const d of room.doors) {
      const door = this.props.createDoor(d.barrier, wallH);
      doors.set(d.id, door);
      root.add(door);
    }
    for (const p of room.props) root.add(this.props.create(p));

    const pads = new Map<string, Mesh>();
    for (const e of room.exits) {
      const pad = new Mesh(this.geo.unitBox(), this.mats.toon(EXIT_LOCKED));
      pad.position.set(e.x, 0.02, e.z);
      pad.scale.set(e.half * 2, 0.04, e.half * 2);
      pads.set(e.id, pad);
      root.add(pad);
    }

    root.add(new AmbientLight(0xffffff, 1.2));
    const sun = new DirectionalLight(0xffffff, 2.6);
    sun.position.set(-8, 10, -3);
    root.add(sun);

    return {
      root,
      setDoorLocked: (id, locked) => {
        const d = doors.get(id);
        if (d) d.visible = locked;
      },
      setExitActive: (id, active) => {
        const pad = pads.get(id);
        if (pad) pad.material = this.mats.toon(active ? EXIT_OPEN : EXIT_LOCKED);
      },
    };
  }
}
