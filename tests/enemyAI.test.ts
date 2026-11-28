import {describe, expect, it} from 'vitest';
import {createRng} from '../src/combat/Damage';
import {resolveAttack} from '../src/enemy/behaviours/Attack';
import {Enemy} from '../src/enemy/Enemy';
import {ASSAULT, ENEMY_CATALOG, HEAVY, RIFLEMAN, getEnemyDef} from '../src/enemy/EnemyCatalog';
import {type EnemyDefinition, validateEnemy} from '../src/enemy/EnemyDefinition';
import {EnemyAI} from '../src/enemy/EnemyAI';
import {EnemyHealth} from '../src/enemy/EnemyHealth';
import {EnemyAIState as S} from '../src/enemy/EnemyState';
import type {EnemyWorld, PlayerTarget} from '../src/enemy/EnemyWorld';
import type {AABB, RayHit, Vec2} from '../src/world/collisionMath';

const DT = 1 / 60;

class MockWorld implements EnemyWorld {
  player: PlayerTarget = {x: 0, z: 0, radius: 0.4, alive: true};
  los = true;
  blocked = false;
  getPlayer() {
    return this.player;
  }
  hasLineOfSight(): boolean {
    return this.los;
  }
  move(from: Vec2, dx: number, dz: number): Vec2 {
    return {x: from.x + dx, z: from.z + dz};
  }
  raycast(): RayHit | null {
    return this.blocked ? {distance: 0.1, x: 0, z: 0} : null;
  }
}

function setup(def: EnemyDefinition, enemyX: number, playerX = 0) {
  const world = new MockWorld();
  world.player.x = playerX;
  const enemy = new Enemy('e', def, enemyX, 0);
  const attacks: Enemy[] = [];
  const ai = new EnemyAI(enemy, world, {onAttack: (e) => attacks.push(e), tickHz: 10});
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) ai.update(DT);
  };
  return {world, enemy, ai, attacks, run};
}

// Inside detection radius (14) but outside rifleman attack range (11).
const FAR = 13;

describe('enemy data', () => {
  it('defines rifleman, assault, heavy and boss with valid data', () => {
    expect(ENEMY_CATALOG.map((d) => d.id)).toEqual(['rifleman', 'assault', 'heavy', 'boss']);
    ENEMY_CATALOG.forEach(validateEnemy);
    expect(getEnemyDef('assault')).toBe(ASSAULT);
    expect(RIFLEMAN.style).toBe('ranged');
    expect(ASSAULT.style).toBe('melee');
    expect(HEAVY.maxHealth).toBeGreaterThan(RIFLEMAN.maxHealth);
  });

  it('rejects invalid data', () => {
    expect(() => validateEnemy({...RIFLEMAN, moveSpeed: 0})).toThrow();
    expect(() => validateEnemy({...RIFLEMAN, armor: 2})).toThrow();
    expect(() => validateEnemy({...RIFLEMAN, attackRange: 99})).toThrow();
    expect(() => getEnemyDef('nope')).toThrow();
  });
});

describe('spec alignment', () => {
  it('uses the spec health values and type ordering', () => {
    expect([RIFLEMAN.maxHealth, ASSAULT.maxHealth, HEAVY.maxHealth]).toEqual([60, 75, 180]);
    expect(ASSAULT.moveSpeed).toBeGreaterThan(RIFLEMAN.moveSpeed);
    expect(HEAVY.moveSpeed).toBeLessThan(RIFLEMAN.moveSpeed);
    expect(HEAVY.attackCooldown).toBeGreaterThan(Math.max(RIFLEMAN.attackCooldown, ASSAULT.attackCooldown));
    expect(HEAVY.damage).toBeGreaterThan(RIFLEMAN.damage);
    expect(ASSAULT.attackRange).toBeLessThan(RIFLEMAN.attackRange);
  });

  it('exposes runtime-state accessors', () => {
    const e = new Enemy('x', RIFLEMAN, 1, 2);
    expect(e.typeId).toBe('rifleman');
    expect(e.position).toEqual({x: 1, z: 2});
  });
});

describe('EnemyHealth', () => {
  it('takes damage, dies at zero and ignores further damage', () => {
    const h = new EnemyHealth(50, 0);
    h.applyDamage(20);
    expect(h.health).toBe(30);
    expect(h.sinceHit).toBe(0);
    h.applyDamage(100);
    expect(h.alive).toBe(false);
    h.applyDamage(5);
    expect(h.health).toBe(0);
    h.update(1);
    expect(h.deadFor).toBe(1);
  });
});

describe('EnemyAI transitions', () => {
  it('idle → detecting when the player is in radius with line of sight', () => {
    const {enemy, run} = setup(RIFLEMAN, FAR);
    expect(enemy.aiState).toBe(S.Idle);
    run(0.2);
    expect(enemy.aiState).toBe(S.Detecting);
  });

  it('stays idle when the player is out of detection radius', () => {
    const {enemy, run} = setup(RIFLEMAN, RIFLEMAN.detectionRadius + 2);
    run(1);
    expect(enemy.aiState).toBe(S.Idle);
  });

  it('stays idle when a wall blocks line of sight', () => {
    const {enemy, world, run} = setup(RIFLEMAN, FAR);
    world.los = false;
    run(1);
    expect(enemy.aiState).toBe(S.Idle);
  });

  it('idle → chasing when shot from out of sight', () => {
    const {enemy, world, run} = setup(RIFLEMAN, FAR);
    world.los = false;
    run(0.5);
    enemy.applyDamage(1);
    run(0.1);
    expect(enemy.aiState).toBe(S.Chasing);
  });

  it('detecting → idle when sight is lost before the reaction time', () => {
    const {enemy, world, run} = setup(RIFLEMAN, FAR);
    run(0.2);
    expect(enemy.aiState).toBe(S.Detecting);
    world.los = false;
    run(0.2);
    expect(enemy.aiState).toBe(S.Idle);
  });

  it('detecting → chasing after the reaction time', () => {
    const {enemy, run} = setup(RIFLEMAN, FAR);
    run(RIFLEMAN.reactionTime + 0.3);
    expect(enemy.aiState).toBe(S.Repositioning);
  });

  it('chasing closes distance when out of attack range', () => {
    const {enemy, run} = setup(RIFLEMAN, FAR);
    run(RIFLEMAN.reactionTime + 0.3);
    const before = enemy.x;
    run(1);
    expect(enemy.x).toBeLessThan(before);
  });

  it('chasing → attacking in range, then → recovering, firing exactly once', () => {
    const {enemy, attacks, run} = setup(RIFLEMAN, 9);
    run(RIFLEMAN.reactionTime + 0.2);
    expect(enemy.aiState).toBe(S.Attacking);
    expect(enemy.state.telegraph).toBeGreaterThanOrEqual(0);
    run(RIFLEMAN.telegraphTime / 2);
    expect(attacks).toHaveLength(0);
    run(RIFLEMAN.telegraphTime);
    expect(attacks).toHaveLength(1);
    expect(enemy.aiState).toBe(S.Recovering);
  });

  it('recovering → chasing, and attacks again only after the cooldown', () => {
    const {enemy, attacks, run} = setup(RIFLEMAN, 9);
    run(RIFLEMAN.reactionTime + RIFLEMAN.telegraphTime + 0.3);
    expect(attacks).toHaveLength(1);
    run(RIFLEMAN.recoverTime + 0.1);
    expect(enemy.aiState).toBe(S.Repositioning);
    run(RIFLEMAN.attackCooldown + RIFLEMAN.telegraphTime + 0.3);
    expect(attacks).toHaveLength(2);
  });

  it('does not attack without line of sight, and gives up after memory expires', () => {
    const {enemy, world, attacks, run} = setup(RIFLEMAN, FAR);
    run(RIFLEMAN.reactionTime + 0.1);
    world.los = false;
    run(0.5);
    expect(attacks).toHaveLength(0);
    expect(enemy.aiState).toBe(S.Chasing); // lost sight: falls back from repositioning to chasing
    run(RIFLEMAN.memoryTime + 0.5);
    expect(enemy.aiState).toBe(S.Idle);
  });

  it('returns to idle when the player dies', () => {
    const {enemy, world, run} = setup(RIFLEMAN, FAR);
    run(RIFLEMAN.reactionTime + 0.3);
    expect(enemy.aiState).toBe(S.Repositioning);
    world.player.alive = false;
    run(0.2);
    expect(enemy.aiState).toBe(S.Idle);
  });

  it.each([S.Idle, S.Detecting, S.Chasing, S.Repositioning, S.Attacking, S.Recovering])('%s → dead when health reaches zero', (from) => {
    const {enemy, attacks, run} = setup(RIFLEMAN, 9);
    const steps: Partial<Record<S, number>> = {
      [S.Detecting]: 0.1,
      [S.Chasing]: RIFLEMAN.reactionTime + 0.02,
      [S.Repositioning]: RIFLEMAN.reactionTime + 0.1,
      [S.Attacking]: RIFLEMAN.reactionTime + 0.1,
      [S.Recovering]: RIFLEMAN.reactionTime + RIFLEMAN.telegraphTime + 0.2,
    };
    if (from === S.Repositioning) enemy.state.cooldown = 99;
    run(steps[from] ?? 0);
    if (from === S.Idle) expect(enemy.aiState).toBe(S.Idle);
    else expect(enemy.aiState).toBe(from);
    const shots = attacks.length;
    enemy.applyDamage(9999);
    run(0.05);
    expect(enemy.aiState).toBe(S.Dead);
    run(5);
    expect(attacks.length).toBe(shots);
  });

  it('dead enemies never leave the dead state or move', () => {
    const {enemy, run} = setup(RIFLEMAN, FAR);
    enemy.applyDamage(9999);
    run(0.1);
    const x = enemy.x;
    run(3);
    expect(enemy.aiState).toBe(S.Dead);
    expect(enemy.x).toBe(x);
  });
});

describe('chasing ⇄ repositioning', () => {
  it('ranged enemies reposition under sight and chase without it', () => {
    const {enemy, world, run} = setup(RIFLEMAN, FAR);
    run(RIFLEMAN.reactionTime + 0.3);
    expect(enemy.aiState).toBe(S.Repositioning);
    world.los = false;
    run(0.3);
    expect(enemy.aiState).toBe(S.Chasing);
    world.los = true;
    enemy.state.cooldown = 99; // keep it from attacking so the spacing state is observable
    run(0.3);
    expect(enemy.aiState).toBe(S.Repositioning);
  });

  it('melee enemies chase and never reposition', () => {
    const {enemy, run} = setup(ASSAULT, 8);
    run(ASSAULT.reactionTime + 0.3);
    expect(enemy.aiState).toBe(S.Chasing);
  });
});

describe('EnemyAI behaviour', () => {
  it('senses at the throttled rate, not every step', () => {
    const {enemy, world, run} = setup(RIFLEMAN, FAR);
    let calls = 0;
    world.hasLineOfSight = () => {
      calls++;
      return true;
    };
    run(1);
    expect(calls).toBeGreaterThanOrEqual(9);
    expect(calls).toBeLessThanOrEqual(11);
    expect(enemy.state.senses.lineOfSight).toBe(true);
  });

  it('assault enemies charge to melee range and attack', () => {
    const {enemy, attacks, run} = setup(ASSAULT, 8);
    run(4);
    expect(Math.abs(enemy.x - 0)).toBeLessThanOrEqual(ASSAULT.attackRange);
    expect(attacks.length).toBeGreaterThan(0);
  });

  it('riflemen back off when the player is too close', () => {
    const {enemy, run} = setup(RIFLEMAN, 3);
    run(RIFLEMAN.reactionTime + 0.1);
    const before = enemy.x;
    const s = enemy.state;
    s.cooldown = 99;
    run(1);
    expect(enemy.x).toBeGreaterThan(before);
  });

  it('riflemen hold their preferred distance band', () => {
    const {enemy, run} = setup(RIFLEMAN, 5);
    enemy.state.cooldown = 99;
    run(6);
    const dist = Math.hypot(enemy.x, enemy.z);
    expect(dist).toBeGreaterThan(RIFLEMAN.preferredDistance * 0.7);
    expect(dist).toBeLessThan(RIFLEMAN.preferredDistance * 1.3);
  });

  it('steers around obstacles instead of stalling when blocked ahead', () => {
    const {enemy, world, run} = setup(ASSAULT, 8);
    let calls = 0;
    world.raycast = () => (calls++ % 3 === 0 ? {distance: 0.1, x: 0, z: 0} : null);
    run(RIFLEMAN.reactionTime + 1.5);
    expect(enemy.x).toBeLessThan(8);
  });
});

describe('resolveAttack', () => {
  const wall: AABB = {minX: 3, maxX: 4, minZ: -5, maxZ: 5};

  it('ranged hit damages the player when nothing is in the way', () => {
    const enemy = new Enemy('e', RIFLEMAN, 8, 0);
    enemy.state.aimX = -1;
    enemy.state.aimZ = 0;
    const r = resolveAttack(enemy, {x: 0, z: 0, radius: 0.4, alive: true}, [], createRng(1));
    expect(r.hit).toBe(true);
    expect(r.damage).toBe(RIFLEMAN.damage);
    expect(r.rays).toHaveLength(1);
  });

  it('ranged shots are blocked by walls', () => {
    const enemy = new Enemy('e', RIFLEMAN, 8, 0);
    enemy.state.aimX = -1;
    enemy.state.aimZ = 0;
    const r = resolveAttack(enemy, {x: 0, z: 0, radius: 0.4, alive: true}, [wall], createRng(1));
    expect(r.hit).toBe(false);
    expect(r.rays[0].hit).toBe('wall');
  });

  it('ranged shots miss when the player moved away from the locked aim', () => {
    const enemy = new Enemy('e', RIFLEMAN, 8, 0);
    enemy.state.aimX = -1;
    enemy.state.aimZ = 0;
    const r = resolveAttack(enemy, {x: 0, z: 3, radius: 0.4, alive: true}, [], createRng(1));
    expect(r.hit).toBe(false);
  });

  it('melee hits only inside reach', () => {
    const enemy = new Enemy('e', ASSAULT, 1, 0);
    expect(resolveAttack(enemy, {x: 0, z: 0, radius: 0.4, alive: true}, [], createRng(1)).hit).toBe(true);
    const far = new Enemy('f', ASSAULT, 3, 0);
    expect(resolveAttack(far, {x: 0, z: 0, radius: 0.4, alive: true}, [], createRng(1)).hit).toBe(false);
  });

  it('never damages a dead player', () => {
    const enemy = new Enemy('e', ASSAULT, 1, 0);
    expect(resolveAttack(enemy, {x: 0, z: 0, radius: 0.4, alive: false}, [], createRng(1)).hit).toBe(false);
  });
});
