import {describe, expect, it} from 'vitest';
import {CombatService} from '../src/combat/CombatService';
import {createRng} from '../src/combat/Damage';
import {PISTOL} from '../src/combat/WeaponCatalog';
import {GameEvents} from '../src/core/GameEvents';
import {ASSAULT, RIFLEMAN} from '../src/enemy/EnemyCatalog';
import {EnemyManager, type EnemySpawn} from '../src/enemy/EnemyManager';
import {EnemyAIState} from '../src/enemy/EnemyState';
import {PlayerState} from '../src/player/PlayerState';
import {CollisionWorld} from '../src/world/CollisionWorld';
import {createTestRoom} from '../src/world/RoomLayout';

const DT = 1 / 60;

function arena(spawns: readonly EnemySpawn[]) {
  const layout = createTestRoom();
  const world = new CollisionWorld(layout);
  const events = new GameEvents();
  const player = new PlayerState();
  const combat = new CombatService(world.blockerBoxes, events, createRng(7));
  const manager = new EnemyManager(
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
    createRng(3),
  );
  manager.spawn(spawns);
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      manager.update(DT);
      each?.();
    }
  };
  return {world, events, player, combat, manager, run};
}

describe('enemy combat', () => {
  it('a mixed group can kill an idle player and fires playerDied once', () => {
    const {player, events, manager, run} = arena([
      {def: RIFLEMAN, x: -6, z: -2},
      {def: ASSAULT, x: 4, z: -4},
    ]);
    const died: unknown[] = [];
    const damaged: number[] = [];
    events.on('playerDied', () => died.push(1));
    events.on('playerDamaged', (e) => damaged.push(e.amount));
    run(60);
    expect(player.alive).toBe(false);
    expect(player.health).toBe(0);
    expect(died).toHaveLength(1);
    expect(damaged.length).toBeGreaterThan(2);
    expect(manager.enemies.some((e) => e.aiState === EnemyAIState.Idle)).toBe(true);
  });

  it('assault enemies close in and deal melee damage', () => {
    const {player, run} = arena([{def: ASSAULT, x: 3, z: -6}]);
    run(6);
    expect(player.health).toBeLessThan(player.maxHealth);
  });

  it('player damage is clamped and ignored once dead', () => {
    const p = new PlayerState();
    expect(p.applyDamage(500)).toBe(p.maxHealth);
    expect(p.alive).toBe(false);
    expect(p.applyDamage(10)).toBe(0);
  });

  it('the player can kill every enemy, and dead enemies stop attacking', () => {
    const {player, combat, manager, run} = arena([
      {def: RIFLEMAN, x: -3, z: -6},
      {def: ASSAULT, x: 6, z: -6},
    ]);
    player.health = 1e6;
    let ticks = 0;
    run(30, () => {
      if (++ticks % 12 !== 0) return;
      const target = manager.enemies.find((e) => e.alive);
      if (!target) return;
      const dx = target.x - player.x;
      const dz = target.z - player.z;
      combat.fire({weapon: {...PISTOL, spread: 0, baseDamage: 40}, originX: player.x, originZ: player.z, aimX: dx, aimZ: dz});
    });
    expect(manager.enemies.every((e) => !e.alive)).toBe(true);
    expect(manager.enemies.every((e) => e.aiState === EnemyAIState.Dead)).toBe(true);
    const hp = player.health;
    run(5);
    expect(player.health).toBe(hp);
  });

  it('does not tunnel through obstacles while chasing around them', () => {
    // Pillar at (0, -1) with half-size 0.6; the assault enemy starts directly behind it.
    const {world, player, manager, run} = arena([{def: ASSAULT, x: 0, z: -4}]);
    player.x = 0;
    player.z = 2;
    const enemy = manager.enemies[0];
    enemy.applyDamage(1); // alerts the enemy even though the pillar blocks sight
    let penetrated = false;
    run(6, () => {
      const c = {x: enemy.x, z: enemy.z, r: enemy.radius - 0.01}; // tolerance for float error when resting against a surface
      if (world.overlapsBlocker(c)) penetrated = true;
    });
    expect(penetrated).toBe(false);
    expect(Math.hypot(enemy.x - player.x, enemy.z - player.z)).toBeLessThan(3);
  });

  it('enemies do not stack on top of each other', () => {
    const {manager, run} = arena([
      {def: ASSAULT, x: -1, z: -6},
      {def: ASSAULT, x: -1.1, z: -6},
    ]);
    run(1);
    const [a, b] = manager.enemies;
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.5);
  });
});
