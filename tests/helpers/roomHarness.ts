import {CombatService} from '../../src/combat/CombatService';
import {createRng} from '../../src/combat/Damage';
import {PISTOL} from '../../src/combat/WeaponCatalog';
import {GameEvents} from '../../src/core/GameEvents';
import {EnemyManager} from '../../src/enemy/EnemyManager';
import type {RoomDef} from '../../src/mission/MissionDefinition';
import {PlayerState} from '../../src/player/PlayerState';
import {RoomRuntime, RoomState} from '../../src/room/RoomRuntime';
import {NULL_VISUALS, type RoomVisuals} from '../../src/room/RoomVisuals';
import {RoomTransitions} from '../../src/room/RoomTransitions';
import {CollisionWorld} from '../../src/world/CollisionWorld';

export const ROOM_A: RoomDef = {
  id: 'room_a',
  layout: 'facility_entrance_a',
  enemies: [{type: 'rifleman', count: 2, spawnGroup: 'entrance_hostiles'}],
  objectives: [{id: 'clear', type: 'eliminate_all_enemies'}],
  exit: 'exit_north',
};
export const ROOM_B: RoomDef = {
  id: 'room_b',
  layout: 'research_lab_a',
  enemies: [{type: 'rifleman', count: 1, spawnGroup: 'lab_hostiles'}],
  objectives: [
    {id: 'clear', type: 'eliminate_all_enemies'},
    {id: 'drive', type: 'collect_item', target: 'encrypted_drive'},
  ],
  extraction: 'exit_north',
};

export function setup(visuals: RoomVisuals = NULL_VISUALS) {
  const events = new GameEvents();
  const world = new CollisionWorld();
  const player = new PlayerState();
  const combat = new CombatService(world.blockerBoxes, events, createRng(3));
  const enemies = new EnemyManager(
    {
      getPlayer: () => ({x: player.x, z: player.z, radius: player.radius, alive: player.alive}),
      hasLineOfSight: (a, b) => world.hasLineOfSight(a, b),
      move: (f, dx, dz, r) => world.move(f, dx, dz, r),
      raycast: (o, dx, dz, d) => world.raycast(o, dx, dz, d),
    },
    world.blockerBoxes,
    player,
    events,
    combat,
  );
  const room = new RoomRuntime({world, enemies, combat, events, visuals});
  return {events, world, player, combat, enemies, room};
}

export function killAll(s: ReturnType<typeof setup>) {
  for (const e of s.enemies.enemies) {
    if (!e.alive) continue;
    // Shoot point-blank so the real defeat event path is exercised.
    s.combat.fire({weapon: {...PISTOL, baseDamage: 9999, spread: 0}, originX: e.x - 1, originZ: e.z, aimX: 1, aimZ: 0});
  }
}
