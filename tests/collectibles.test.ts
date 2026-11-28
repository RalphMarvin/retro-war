import {describe, expect, it} from 'vitest';
import {PISTOL} from '../src/combat/WeaponCatalog';
import type {RoomDef} from '../src/mission/MissionDefinition';
import {RoomState} from '../src/room/RoomRuntime';
import {setup} from './helpers/roomHarness';

const LAB: RoomDef = {
  id: 'lab',
  layout: 'research_lab_a',
  enemies: [],
  objectives: [{id: 'drive', type: 'collect_item', target: 'encrypted_drive'}],
  exit: 'exit_north',
};
const SERVER: RoomDef = {
  id: 'server',
  layout: 'server_room_a',
  enemies: [],
  objectives: [{id: 'terminal', type: 'destroy_target', target: 'server_terminal'}],
  exit: 'exit_north',
};

describe('collect_item in a test room', () => {
  it('completes when the player walks onto the drive', () => {
    const s = setup();
    const collected: string[] = [];
    s.events.on('itemCollected', (e) => collected.push(e.id));
    s.room.load(LAB);
    s.room.activate();
    expect(s.room.state).toBe(RoomState.ObjectivesInProgress);

    const marker = s.room.compiled!.objectiveMarkers[0];
    const hit = s.world.updateTriggers({x: marker.x, z: marker.z, r: 0.4});
    hit.entered.forEach((id) => s.events.emit('triggerEntered', {id}));
    expect(collected).toEqual(['encrypted_drive']);
    expect(s.room.state).toBe(RoomState.Completed);

    // Leaving and re-entering must not collect twice.
    s.events.emit('triggerEntered', {id: 'pickup:drive_spot'});
    expect(collected).toHaveLength(1);
  });
});

describe('destroy_target in a test room', () => {
  it('is destroyed by shots, explodes and completes the objective', () => {
    const s = setup();
    const explosions: number[] = [];
    const destroyed: string[] = [];
    let defeats = 0;
    s.events.on('explosion', (e) => explosions.push(e.radius));
    s.events.on('targetDestroyed', (e) => destroyed.push(e.id));
    s.events.on('enemyDefeated', () => defeats++);
    s.room.load(SERVER);
    s.room.activate();
    const m = s.room.compiled!.objectiveMarkers[0];
    const blockersBefore = s.world.blockerBoxes.length;

    const weapon = {...PISTOL, baseDamage: 40, spread: 0};
    for (let i = 0; i < 3 && s.room.state !== RoomState.Completed; i++) {
      s.combat.fire({weapon, originX: m.x, originZ: m.z + 4, aimX: 0, aimZ: -1});
    }
    expect(destroyed).toEqual(['server_terminal']);
    expect(explosions).toHaveLength(1);
    expect(defeats).toBe(0);
    expect(s.room.state).toBe(RoomState.Completed);
    // The terminal's collider and the now-unlocked exit door barrier are both gone.
    expect(s.world.blockerBoxes.length).toBe(blockersBefore - 2);
  });
});
