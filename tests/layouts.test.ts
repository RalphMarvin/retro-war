import {describe, expect, it} from 'vitest';
import {compileLayout} from '../src/world/compileLayout';
import {CollisionWorld} from '../src/world/CollisionWorld';
import {LAYOUTS, compileLayoutById} from '../src/world/LayoutCatalog';
import {type RoomLayoutData, validateLayoutData} from '../src/world/RoomLayoutData';

describe('room layouts', () => {
  it('ships at least three valid layouts', () => {
    expect(LAYOUTS.length).toBeGreaterThanOrEqual(3);
    for (const l of LAYOUTS) expect(validateLayoutData(l)).toEqual([]);
  });

  it.each(LAYOUTS.map((l) => l.id))('%s: spawns and markers are clear of blockers', (id) => {
    const room = compileLayoutById(id);
    const world = new CollisionWorld(room.layout);
    room.doors.forEach((d) => world.addBlocker(d.barrier));
    const points = [room.playerSpawn, ...[...room.enemySpawns.values()].flat(), ...room.objectiveMarkers];
    for (const p of points) expect(world.overlapsBlocker({x: p.x, z: p.z, r: 0.5}), `${p.id}`).toBe(false);
    for (const e of room.exits) expect(world.overlapsBlocker({x: e.x, z: e.z, r: 0.3}), e.id).toBe(false);
  });

  it.each(LAYOUTS.map((l) => l.id))('%s: every prop collider matches its rotated visual footprint', (id) => {
    const room = compileLayoutById(id);
    room.props.forEach((p, i) => {
      const quarter = Math.abs(Math.round(p.rotationRad / (Math.PI / 2))) % 2 === 1;
      const w = quarter ? p.sz : p.sx;
      const d = quarter ? p.sx : p.sz;
      const c = p.collider;
      expect(c.maxX - c.minX).toBeCloseTo(w);
      expect(c.maxZ - c.minZ).toBeCloseTo(d);
      expect((c.minX + c.maxX) / 2).toBeCloseTo(p.x);
      expect((c.minZ + c.maxZ) / 2).toBeCloseTo(p.z);
      // The obstacle registered with the world is the very same collider.
      expect(room.layout.obstacles[i].collider).toBe(c);
    });
  });

  it('props block movement and rays at their visual edges', () => {
    const room = compileLayoutById('research_lab_a');
    const world = new CollisionWorld(room.layout);
    const table = room.props[0];
    const from = {x: table.x, z: table.collider.maxZ + 1};
    const end = world.move(from, 0, -3, 0.4);
    expect(end.z).toBeGreaterThanOrEqual(table.collider.maxZ + 0.4 - 1e-6);
    expect(world.hasLineOfSight({x: table.x, z: table.collider.maxZ + 1}, {x: table.x, z: table.collider.minZ - 1})).toBe(false);
  });

  it('door openings are passable until the barrier is added', () => {
    const room = compileLayoutById('facility_entrance_a');
    const world = new CollisionWorld(room.layout);
    const door = room.doors.find((d) => d.id === 'door_north')!;
    const cx = (door.barrier.minX + door.barrier.maxX) / 2;
    const open = world.move({x: cx, z: -7}, 0, -2, 0.4);
    expect(open.z).toBeLessThan(-8.3);
    const remove = world.addBlocker(door.barrier);
    expect(world.move({x: cx, z: -7}, 0, -2, 0.4).z).toBeGreaterThan(-8.3);
    remove();
    expect(world.move({x: cx, z: -7}, 0, -2, 0.4).z).toBeLessThan(-8.3);
  });

  it('exit markers become triggers', () => {
    const room = compileLayoutById('facility_entrance_a');
    const world = new CollisionWorld(room.layout);
    const e = room.exits[0];
    expect(world.updateTriggers({x: e.x, z: e.z, r: 0.4}).entered).toEqual([e.triggerId]);
  });

  it('reports useful validation errors', () => {
    const bad = {
      id: 'bad',
      floor: {width: 10, depth: 10},
      doors: [{id: 'd', side: 'up', offset: 9, width: 3, role: 'entry'}],
      props: [{type: 'sofa', x: 50, z: 0, rotationDeg: 45}],
      spawnPoints: [{id: 'e', kind: 'enemy', x: 0, z: 0}],
      objectiveMarkers: [],
      exitMarkers: [{id: 'x', x: 0, z: 0, half: 1, doorId: 'nope'}],
    } as unknown as RoomLayoutData;
    const errs = validateLayoutData(bad).join('\n');
    expect(errs).toContain('invalid side "up"');
    expect(errs).toContain('unknown type "sofa"');
    expect(errs).toContain('outside the floor');
    expect(errs).toContain('multiple of 90');
    expect(errs).toContain('needs a "group"');
    expect(errs).toContain('unknown door "nope"');
    expect(errs).toContain('needs a player spawn point');
    expect(() => compileLayout(bad)).toThrow(/Invalid room layout/);
  });
});
