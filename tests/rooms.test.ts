import {describe, expect, it} from 'vitest';
import {RoomState} from '../src/room/RoomRuntime';
import {NULL_VISUALS} from '../src/room/RoomVisuals';
import {RoomTransitions} from '../src/room/RoomTransitions';
import {ROOM_A, ROOM_B, killAll, setup} from './helpers/roomHarness';

describe('RoomRuntime', () => {
  it('walks through the lifecycle and emits state changes', () => {
    const s = setup();
    const seen: string[] = [];
    s.events.on('roomStateChanged', (e) => seen.push(e.to));
    expect(s.room.state).toBe(RoomState.Inactive);
    s.room.load(ROOM_A);
    expect(s.room.state).toBe(RoomState.Loading);
    s.room.activate();
    expect(s.room.state).toBe(RoomState.ObjectivesInProgress);
    expect(s.enemies.enemies).toHaveLength(2);
    killAll(s);
    expect(s.room.state).toBe(RoomState.Completed);
    s.room.unload();
    expect(s.room.state).toBe(RoomState.Inactive);
    expect(seen).toEqual(['loading', 'active', 'objectivesInProgress', 'completed', 'unloading', 'inactive']);
  });

  it('spawns enemies at the layout spawn points', () => {
    const s = setup();
    s.room.load(ROOM_A);
    s.room.activate();
    const pts = s.room.compiled!.enemySpawns.get('entrance_hostiles')!;
    s.enemies.enemies.forEach((e, i) => expect([e.x, e.z]).toEqual([pts[i].x, pts[i].z]));
  });

  it('keeps the exit door locked until the room is complete', () => {
    const s = setup();
    s.room.load(ROOM_A);
    s.room.activate();
    const door = s.room.compiled!.doors.find((d) => d.id === 'door_north')!;
    const cx = (door.barrier.minX + door.barrier.maxX) / 2;
    expect(s.world.move({x: cx, z: -7}, 0, -2, 0.4).z).toBeGreaterThan(-8.3);
    killAll(s);
    expect(s.world.move({x: cx, z: -7}, 0, -2, 0.4).z).toBeLessThan(-8.3);
  });

  it('fails loudly on a missing spawn group', () => {
    const s = setup();
    s.room.load({...ROOM_A, enemies: [{type: 'rifleman', count: 1, spawnGroup: 'nope'}]});
    expect(() => s.room.activate()).toThrow(/no spawn group "nope"/);
  });

  it('unload releases colliders, triggers, enemies and visuals', () => {
    const calls: string[] = [];
    const s = setup({...NULL_VISUALS, dispose: () => calls.push('dispose'), buildRoom: () => calls.push('build')});
    s.room.load(ROOM_B);
    s.room.activate();
    expect(s.world.blockerBoxes.length).toBeGreaterThan(0);
    s.room.unload();
    expect(s.world.blockerBoxes).toHaveLength(0);
    expect(s.enemies.enemies).toHaveLength(0);
    expect(s.world.updateTriggers({x: 9.5, z: -5, r: 0.4}).entered).toEqual([]);
    expect(calls).toEqual(['build', 'dispose']);
  });
});

describe('RoomTransitions', () => {
  it('clears room 1, unlocks the exit and moves into room 2', () => {
    const s = setup();
    const placed: [number, number][] = [];
    const entered: number[] = [];
    const t = new RoomTransitions(s.events, s.room, [ROOM_A, ROOM_B], {
      placePlayer: (x, z) => placed.push([x, z]),
      roomEntered: (i) => entered.push(i),
    });
    t.enter(0);
    // Exit trigger does nothing while the room is still hostile.
    const exit = s.room.compiled!.exits[0];
    s.events.emit('triggerEntered', {id: exit.triggerId});
    expect(t.index).toBe(0);

    killAll(s);
    expect(s.room.state).toBe(RoomState.Completed);
    s.events.emit('triggerEntered', {id: exit.triggerId});
    expect(t.index).toBe(1);
    expect(s.room.def?.id).toBe('room_b');
    expect(s.room.state).toBe(RoomState.ObjectivesInProgress);
    expect(entered).toEqual([0, 1]);
    expect(placed).toHaveLength(2);
    // Room 1 enemies are gone; room 2 has its own.
    expect(s.enemies.enemies).toHaveLength(1);
    expect(s.enemies.enemies[0].id).not.toBe('rifleman-1');
  });

  it('does not advance past the last room', () => {
    const s = setup();
    const t = new RoomTransitions(s.events, s.room, [ROOM_A], {placePlayer: () => {}});
    t.enter(0);
    killAll(s);
    expect(t.advance()).toBe(false);
  });
});
