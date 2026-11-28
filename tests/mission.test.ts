import {describe, expect, it} from 'vitest';
import {PISTOL} from '../src/combat/WeaponCatalog';
import {MISSION_JSON, missionIds} from '../src/mission/MissionCatalog';
import {MissionLoadError, MissionLoader} from '../src/mission/MissionLoader';
import {computeRewards} from '../src/mission/MissionRewards';
import type {MissionDefinition} from '../src/mission/MissionDefinition';
import {validateMission} from '../src/mission/validateMission';
import {RoomState} from '../src/room/RoomRuntime';
import {killAll, setup} from './helpers/roomHarness';

const STRONG_PISTOL = {...PISTOL, baseDamage: 40, spread: 0};
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const slice = () => clone(MISSION_JSON.vertical_slice) as MissionDefinition;

function loaderFor(def: unknown, id = 'm') {
  return new MissionLoader({get: (i) => (i === id ? def : undefined)});
}

function start(def: MissionDefinition = slice()) {
  const s = setup();
  let clock = 0;
  let alive = true;
  const placed: [number, number][] = [];
  const mission = loaderFor(def, def.id).load(def.id, {
    events: s.events,
    room: s.room,
    placePlayer: (x, z) => placed.push([x, z]),
    now: () => clock,
    isPlayerAlive: () => alive,
  });
  return {
    ...s,
    mission,
    placed,
    tick: (dt: number) => (clock += dt),
    kill: () => {
      alive = false;
      s.events.emit('playerDied', {});
    },
    enter: (exitTriggerId: string) => s.events.emit('triggerEntered', {id: exitTriggerId}),
  };
}

describe('validateMission', () => {
  it('accepts every shipped mission', () => {
    expect(missionIds().length).toBeGreaterThanOrEqual(2);
    for (const id of missionIds()) expect(validateMission(MISSION_JSON[id]), id).toEqual([]);
  });

  it('reports path-prefixed, readable errors', () => {
    const bad = slice() as unknown as Record<string, any>;
    bad.startingWeapon = 'bazooka';
    bad.rewards.experience = -5;
    bad.rooms[0].layout = 'nowhere';
    bad.rooms[1].enemies[0].type = 'rifelman';
    bad.rooms[1].enemies[1].spawnGroup = 'ghosts';
    bad.rooms[1].objectives[0].target = 'golden_idol';
    bad.rooms[1].extraction = 'missing_pad';
    const errs = validateMission(bad);
    const text = errs.join('\n');
    expect(text).toContain('startingWeapon: unknown weapon "bazooka"');
    expect(text).toContain('rewards.experience: must be a number >= 0');
    expect(text).toContain('rooms[0].layout: unknown layout "nowhere"');
    expect(text).toContain('rooms[1].enemies[0].type: unknown enemy "rifelman"');
    expect(text).toContain('rooms[1].enemies[1].spawnGroup: layout "research_lab_a" has no spawn group "ghosts"');
    expect(text).toContain('rooms[1].objectives[0].target: layout "research_lab_a" has no item marker "golden_idol"');
    expect(text).toContain('rooms[1].extraction: layout "research_lab_a" has no exit marker "missing_pad"');
  });

  it.each([
    ['non-object', null, /must be an object/],
    ['no rooms', {...slice(), rooms: []}, /rooms: must be a non-empty array/],
  ])('rejects %s', (_n, def, re) => {
    expect(validateMission(def).join('\n')).toMatch(re);
  });

  it('enforces exit/extraction placement, id uniqueness and spawn capacity', () => {
    const def = slice();
    delete def.rooms[0].exit;
    def.rooms[1].exit = 'exit_north';
    def.rooms[1].objectives[0].id = 'clear_entrance';
    def.rooms[0].enemies[0].count = 50;
    const text = validateMission(def).join('\n');
    expect(text).toContain('rooms[0].exit: required to leave this room');
    expect(text).toContain('rooms[1].exit: the last room extracts');
    expect(text).toContain('duplicate objective id "clear_entrance"');
    expect(text).toContain('has 6 points but');
  });
});

describe('MissionLoader', () => {
  it('fails loudly with every issue listed', () => {
    const def = {...slice(), startingWeapon: 'nope', rooms: [{...slice().rooms[0], layout: 'nowhere'}]};
    try {
      loaderFor(def).load('m', {} as never);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(MissionLoadError);
      expect((e as Error).message).toContain('Mission "m" cannot be loaded');
      expect((e as Error).message).toContain('startingWeapon');
      expect((e as MissionLoadError).issues.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('rejects an unknown mission id', () => {
    expect(() => new MissionLoader().loadDefinition('nope')).toThrow(/no mission definition/);
  });

  it('starts in room 0 with the player placed and objectives live', () => {
    const t = start();
    expect(t.mission.state.currentRoomIndex).toBe(0);
    expect(t.placed).toHaveLength(1);
    expect(t.room.state).toBe(RoomState.ObjectivesInProgress);
    expect(t.room.objectiveStates.map((o) => o.id)).toEqual(['clear_entrance']);
    expect(t.enemies.enemies).toHaveLength(3);
  });
});

describe('mission flow', () => {
  it('advances rooms and tracks objectives and kills', () => {
    const t = start();
    killAll(t);
    expect(t.mission.state.completedObjectiveIds).toEqual(['clear_entrance']);
    t.enter(t.room.exitTriggerId!);
    expect(t.mission.state.currentRoomIndex).toBe(1);
    expect(t.mission.state.enemiesDefeated).toBe(3);
    expect(t.room.def?.id).toBe('research_lab');
    expect(t.mission.extractionActive).toBe(false);
  });

  it('extraction needs the objectives; reaching it completes with rewards', () => {
    const t = start();
    killAll(t);
    t.enter(t.room.exitTriggerId!);
    const extract = t.room.exitTriggerId!;
    t.enter(extract);
    expect(t.mission.state.completed).toBe(false);

    t.events.emit('itemCollected', {id: 'encrypted_drive', x: 0, z: 0});
    expect(t.mission.extractionActive).toBe(true);
    t.tick(42);
    t.enter(extract);
    expect(t.mission.state.completed).toBe(true);
    expect(t.mission.results).toMatchObject({status: 'completed', experience: 150, currency: 75, enemiesDefeated: 3, timeSeconds: 42});
    expect(t.mission.state.rewardsEarned).toEqual({experience: 150, currency: 75});
  });

  it('cannot extract after dying', () => {
    const t = start();
    killAll(t);
    t.enter(t.room.exitTriggerId!);
    t.events.emit('itemCollected', {id: 'encrypted_drive', x: 0, z: 0});
    t.kill();
    t.enter(t.room.exitTriggerId!);
    expect(t.mission.state.completed).toBe(false);
    expect(t.mission.state.failed).toBe(true);
  });

  it('failure awards no completion rewards, and a restart begins fresh', () => {
    const t = start();
    killAll(t);
    t.kill();
    const r = t.mission.results;
    expect(r).toMatchObject({status: 'failed', experience: 0, currency: 0, unlocks: []});
    expect(t.mission.state.rewardsEarned).toEqual({experience: 0, currency: 0});
    expect(computeRewards(slice(), 'failed')).toMatchObject({experience: 0, currency: 0});

    const again = start();
    expect(again.mission.state).toMatchObject({failed: false, completed: false, enemiesDefeated: 0, currentRoomIndex: 0});
  });

  it('plays Operation Blackout from the first room to extraction', () => {
    const def = clone(MISSION_JSON.operation_blackout) as MissionDefinition;
    const t = start(def);
    const marker = (kind: string) => t.room.compiled!.objectiveMarkers.find((m) => m.kind === kind)!;

    killAll(t); // security entrance
    t.enter(t.room.exitTriggerId!);
    const drive = marker('item'); // research lab
    t.events.emit('triggerEntered', {id: `pickup:${drive.id}`});
    t.enter(t.room.exitTriggerId!);
    for (let i = 0; i < 5 && t.mission.state.currentRoomIndex === 2 && t.room.state !== RoomState.Completed; i++) {
      t.combat.fire({weapon: STRONG_PISTOL, originX: 0, originZ: marker('target').z + 4, aimX: 0, aimZ: -1});
    }
    t.enter(t.room.exitTriggerId!);
    expect(t.mission.state.currentRoomIndex).toBe(3);
    killAll(t);
    expect(t.mission.extractionActive).toBe(true);
    t.enter(t.room.exitTriggerId!);
    expect(t.mission.results.status).toBe('completed');
    expect(t.mission.results.unlocks).toEqual(['operation_iron_gate']);
  });
});
