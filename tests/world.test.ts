import {describe, expect, it} from 'vitest';
import {GameConfig} from '../src/core/GameConfig';
import {CollisionWorld} from '../src/world/CollisionWorld';
import {RoomBounds} from '../src/world/RoomBounds';
import {createTestRoom} from '../src/world/RoomLayout';
import {aabbFromCenter, circleVsAabb, moveCircle, rayVsAabb} from '../src/world/collisionMath';

const box = {minX: 0, maxX: 2, minZ: 0, maxZ: 2};

describe('circleVsAabb', () => {
  it('misses when apart', () => {
    expect(circleVsAabb({x: -2, z: 1, r: 0.5}, box)).toBeNull();
  });

  it('reports face contact', () => {
    const hit = circleVsAabb({x: -0.3, z: 1, r: 0.5}, box)!;
    expect(hit.nx).toBeCloseTo(-1);
    expect(hit.penetration).toBeCloseTo(0.2);
  });

  it('reports corner contact along the diagonal', () => {
    const hit = circleVsAabb({x: -0.2, z: -0.2, r: 0.5}, box)!;
    expect(hit.nx).toBeCloseTo(-Math.SQRT1_2);
    expect(hit.nz).toBeCloseTo(-Math.SQRT1_2);
    expect(hit.penetration).toBeCloseTo(0.5 - Math.hypot(0.2, 0.2));
  });

  it('pushes out through the nearest face when centre is inside', () => {
    const hit = circleVsAabb({x: 1.8, z: 1, r: 0.3}, box)!;
    expect(hit.nx).toBe(1);
    expect(hit.penetration).toBeCloseTo(0.5);
  });

  it('does not collide when only touching tangentially', () => {
    expect(circleVsAabb({x: -0.5, z: 1, r: 0.5}, box)).toBeNull();
  });
});

describe('moveCircle sliding', () => {
  it('stops at a wall face', () => {
    const p = moveCircle({x: -2, z: 1}, 4, 0, 0.5, [box]);
    expect(p.x).toBeCloseTo(-0.5);
    expect(p.z).toBeCloseTo(1);
  });

  it('slides along a wall when moving diagonally', () => {
    const p = moveCircle({x: -1, z: 0.5}, 1, 1, 0.5, [box]);
    expect(p.x).toBeCloseTo(-0.5);
    expect(p.z).toBeCloseTo(1.5);
  });

  it('does not tunnel through thin walls at high speed', () => {
    const thin = {minX: 0, maxX: 0.1, minZ: -5, maxZ: 5};
    const p = moveCircle({x: -1, z: 0}, 3, 0, 0.3, [thin]);
    expect(p.x).toBeLessThan(0);
  });
});

describe('rays and line of sight', () => {
  it('rayVsAabb returns entry distance or null', () => {
    expect(rayVsAabb(-3, 1, 1, 0, box)).toBeCloseTo(3);
    expect(rayVsAabb(-3, 5, 1, 0, box)).toBeNull();
    expect(rayVsAabb(-3, 1, -1, 0, box)).toBeNull();
    expect(rayVsAabb(-3, 1, 1, 0, box, 2)).toBeNull();
    expect(rayVsAabb(1, -3, 0, 1, box)).toBeCloseTo(3);
  });

  const layout = createTestRoom();
  layout.obstacles = [{id: 'o', collider: aabbFromCenter(0, 0, 1, 1), visual: {cx: 0, cz: 0, sx: 2, sy: 2, sz: 2, color: 0}}];
  const world = new CollisionWorld(layout);

  it('is blocked by obstacles and clear otherwise', () => {
    expect(world.hasLineOfSight({x: -4, z: 0}, {x: 4, z: 0})).toBe(false);
    expect(world.hasLineOfSight({x: -4, z: 3}, {x: 4, z: 3})).toBe(true);
    expect(world.raycast({x: -4, z: 0}, 1, 0, 20)!.distance).toBeCloseTo(3);
  });

  it('blocks sight out of the room through walls', () => {
    expect(world.hasLineOfSight({x: 0, z: 3}, {x: 0, z: 20})).toBe(false);
  });
});

describe('CollisionWorld', () => {
  const world = new CollisionWorld(createTestRoom());
  const {bounds} = createTestRoom();

  it('keeps the player inside the room', () => {
    const r = GameConfig.player.radius;
    const p = world.move({x: bounds.maxX - 1, z: 0}, 50, 0, r);
    expect(p.x).toBeLessThanOrEqual(bounds.maxX - r + 1e-6);
    const q = world.move({x: 0, z: bounds.minZ + 1}, 0, -50, r);
    expect(q.z).toBeGreaterThanOrEqual(bounds.minZ + r - 1e-6);
  });

  it('cannot pass through an obstacle', () => {
    const crate = createTestRoom().obstacles[3].collider;
    const cz = (crate.minZ + crate.maxZ) / 2;
    const p = world.move({x: crate.minX - 1, z: cz}, 4, 0, 0.4);
    expect(p.x).toBeLessThan(crate.minX);
  });

  it('reports trigger enter/exit once', () => {
    const t = createTestRoom().triggers[0].area;
    const cx = (t.minX + t.maxX) / 2;
    const cz = (t.minZ + t.maxZ) / 2;
    expect(world.updateTriggers({x: cx, z: cz, r: 0.4})).toEqual({entered: ['test-zone'], exited: []});
    expect(world.updateTriggers({x: cx, z: cz, r: 0.4})).toEqual({entered: [], exited: []});
    expect(world.updateTriggers({x: 0, z: 6, r: 0.4})).toEqual({entered: [], exited: ['test-zone']});
  });
});

describe('RoomBounds', () => {
  const b = new RoomBounds({minX: -10, maxX: 10, minZ: -5, maxZ: 5});

  it('clamps a view inside the room', () => {
    expect(b.clampView(-100, 100, 4, 2)).toEqual({x: -6, z: 3});
  });

  it('centres when the view is larger than the room', () => {
    expect(b.clampView(3, 3, 30, 2).x).toBe(0);
  });
});
