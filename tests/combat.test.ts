import {describe, expect, it} from 'vitest';
import {CombatService, type Combatant} from '../src/combat/CombatService';
import {computeDamage, createRng, maxShotDistance, rangeFalloff} from '../src/combat/Damage';
import {castRay, rayVsCircle, spreadDirections} from '../src/combat/HitDetection';
import {ASSAULT_RIFLE, PISTOL, SHOTGUN} from '../src/combat/WeaponCatalog';
import {GameEvents} from '../src/core/GameEvents';
import {type AABB, aabbFromCenter} from '../src/world/collisionMath';

class Dummy implements Combatant {
  health: number;
  constructor(
    public id: string,
    public x: number,
    public z: number,
    public radius = 0.5,
    public maxHealth = 100,
    public armor = 0,
  ) {
    this.health = maxHealth;
  }
  get alive() {
    return this.health > 0;
  }
  applyDamage(a: number) {
    this.health = Math.max(0, this.health - a);
  }
}

const noCrit = {chance: 0, multiplier: 2};

describe('computeDamage', () => {
  it('is base × multiplier', () => {
    expect(computeDamage({baseDamage: 20, multiplier: 1.5}).amount).toBeCloseTo(30);
    expect(computeDamage({baseDamage: 20}).amount).toBe(20);
  });

  it('applies critical hits using the rng', () => {
    const crit = {chance: 0.25, multiplier: 2};
    expect(computeDamage({baseDamage: 10, crit, rng: () => 0.1})).toEqual({amount: 20, critical: true});
    expect(computeDamage({baseDamage: 10, crit, rng: () => 0.9})).toEqual({amount: 10, critical: false});
    expect(computeDamage({baseDamage: 10, crit: {chance: 0, multiplier: 5}, rng: () => 0}).critical).toBe(false);
  });

  it('crit frequency tracks the chance', () => {
    const rng = createRng(7);
    let crits = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) if (computeDamage({baseDamage: 1, crit: {chance: 0.2, multiplier: 2}, rng}).critical) crits++;
    expect(crits / n).toBeGreaterThan(0.17);
    expect(crits / n).toBeLessThan(0.23);
  });

  it('armor absorbs a fraction and is clamped', () => {
    expect(computeDamage({baseDamage: 100, armor: 0.25}).amount).toBeCloseTo(75);
    expect(computeDamage({baseDamage: 100, armor: 2}).amount).toBe(0);
    expect(computeDamage({baseDamage: 100, armor: -1}).amount).toBe(100);
  });

  it('combines multiplier, crit and armor', () => {
    const r = computeDamage({baseDamage: 10, multiplier: 2, crit: {chance: 1, multiplier: 3}, armor: 0.5, rng: () => 0});
    expect(r.amount).toBeCloseTo(30);
  });
});

describe('rangeFalloff', () => {
  it('is full inside effective range and zero at max distance', () => {
    expect(rangeFalloff(3, 7)).toBe(1);
    expect(rangeFalloff(7, 7)).toBe(1);
    expect(rangeFalloff(10.5, 7)).toBeCloseTo(0.5);
    expect(rangeFalloff(maxShotDistance(7), 7)).toBe(0);
  });
});

describe('ray tests', () => {
  it('hits and misses circles', () => {
    expect(rayVsCircle(0, 0, 0, 1, 0, 5, 1)).toBeCloseTo(4);
    expect(rayVsCircle(0, 0, 0, 1, 2, 5, 1)).toBeNull();
    expect(rayVsCircle(0, 0, 0, 1, 0, -5, 1)).toBeNull();
    expect(rayVsCircle(0, 0, 0, 1, 0, 5, 1, 3)).toBeNull();
    expect(rayVsCircle(0, 0, 0, 1, 0.2, 0, 1)).toBe(0);
  });

  it('picks the nearest actor', () => {
    const actors = [
      {id: 'far', x: 0, z: 10, radius: 0.5},
      {id: 'near', x: 0, z: 4, radius: 0.5},
    ];
    const r = castRay(0, 0, 0, 1, 50, actors, []);
    expect(r.kind).toBe('actor');
    expect(r.targetId).toBe('near');
    expect(r.distance).toBeCloseTo(3.5);
  });

  it('is blocked by a wall in front of the actor', () => {
    const wall = aabbFromCenter(0, 3, 2, 0.25);
    const actors = [{id: 'e', x: 0, z: 6, radius: 0.5}];
    const r = castRay(0, 0, 0, 1, 50, actors, [wall]);
    expect(r.kind).toBe('wall');
    expect(r.targetId).toBeUndefined();
    expect(r.distance).toBeCloseTo(2.75);
    expect(r.z).toBeCloseTo(2.75);
  });

  it('is not blocked by a wall behind the actor or off to the side', () => {
    const actors = [{id: 'e', x: 0, z: 3, radius: 0.5}];
    expect(castRay(0, 0, 0, 1, 50, actors, [aabbFromCenter(0, 8, 2, 0.25)]).kind).toBe('actor');
    expect(castRay(0, 0, 0, 1, 50, actors, [aabbFromCenter(5, 3, 1, 1)]).kind).toBe('actor');
  });

  it('reports none at max distance and handles a zero direction', () => {
    const r = castRay(0, 0, 1, 0, 10, [], []);
    expect(r).toMatchObject({kind: 'none', distance: 10});
    expect(r.x).toBeCloseTo(10);
    expect(castRay(0, 0, 0, 0, 10, [], []).kind).toBe('none');
  });
});

describe('spreadDirections', () => {
  const angleOf = (d: {x: number; z: number}) => Math.atan2(d.x, d.z);

  it('returns unit vectors inside the cone', () => {
    const dirs = spreadDirections(0, 1, 8, 9, createRng(1));
    expect(dirs).toHaveLength(8);
    for (const d of dirs) {
      expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
      expect(Math.abs(angleOf(d))).toBeLessThanOrEqual((9 * Math.PI) / 180 + 1e-9);
    }
  });

  it('is centred on the aim direction', () => {
    const rng = createRng(3);
    const aim = Math.PI / 3;
    let sum = 0;
    let n = 0;
    for (let s = 0; s < 500; s++) {
      for (const d of spreadDirections(Math.sin(aim), Math.cos(aim), 8, 9, rng)) {
        sum += angleOf(d) - aim;
        n++;
      }
    }
    expect(Math.abs(sum / n)).toBeLessThan(0.01);
  });

  it('covers the cone evenly: one pellet per bin, both sides used', () => {
    const rng = createRng(11);
    const half = (9 * Math.PI) / 180;
    for (let s = 0; s < 200; s++) {
      const dirs = spreadDirections(0, 1, 8, 9, rng);
      const bins = new Set(dirs.map((d) => Math.min(7, Math.floor(((angleOf(d) + half) / (2 * half)) * 8))));
      expect(bins.size).toBe(8);
    }
  });

  it('is deterministic for a seed and empty for a zero aim', () => {
    expect(spreadDirections(0, 1, 4, 5, createRng(9))).toEqual(spreadDirections(0, 1, 4, 5, createRng(9)));
    expect(spreadDirections(0, 0, 4, 5, createRng(9))).toEqual([]);
  });
});

describe('CombatService', () => {
  const noCritPistol = {...PISTOL, crit: noCrit};

  function setup(walls: AABB[] = [], seed = 5) {
    const events = new GameEvents();
    const log = {damage: [] as any[], defeated: [] as any[], shots: [] as any[]};
    events.on('damageApplied', (e) => log.damage.push(e));
    events.on('enemyDefeated', (e) => log.defeated.push(e));
    events.on('shotResolved', (e) => log.shots.push(e));
    return {events, log, svc: new CombatService(walls, events, createRng(seed))};
  }

  it('damages a target in the line of fire and emits damageApplied', () => {
    const {svc, log} = setup();
    const e = new Dummy('e1', 0, -5);
    svc.addTarget(e);
    const res = svc.fire({weapon: {...noCritPistol, spread: 0}, originX: 0, originZ: 0, aimX: 0, aimZ: -1});
    expect(res.totalDamage).toBe(20);
    expect(e.health).toBe(80);
    expect(log.damage).toHaveLength(1);
    expect(log.damage[0]).toMatchObject({targetId: 'e1', amount: 20, health: 80, critical: false});
    expect(log.shots[0].rays[0].hit).toBe('actor');
    expect(log.defeated).toHaveLength(0);
  });

  it('emits enemyDefeated exactly once when health reaches zero', () => {
    const {svc, log} = setup();
    const e = new Dummy('e1', 0, -5, 0.5, 30);
    svc.addTarget(e);
    const shot = {weapon: {...noCritPistol, spread: 0}, originX: 0, originZ: 0, aimX: 0, aimZ: -1};
    svc.fire(shot);
    expect(log.defeated).toHaveLength(0);
    const res = svc.fire(shot);
    expect(e.alive).toBe(false);
    expect(res.defeated).toEqual(['e1']);
    expect(log.defeated).toEqual([{id: 'e1', enemyType: 'unknown', x: 0, z: -5}]);
    svc.fire(shot);
    expect(log.defeated).toHaveLength(1);
    expect(log.damage).toHaveLength(2);
  });

  it('a wall between shooter and target blocks the shot', () => {
    const {svc, log} = setup([aabbFromCenter(0, -3, 2, 0.25)]);
    const e = new Dummy('e1', 0, -6);
    svc.addTarget(e);
    const res = svc.fire({weapon: {...noCritPistol, spread: 0}, originX: 0, originZ: 0, aimX: 0, aimZ: -1});
    expect(e.health).toBe(100);
    expect(res.rays[0].hit).toBe('wall');
    expect(log.damage).toHaveLength(0);
  });

  it('respects armor and critical hits', () => {
    const {svc} = setup();
    const e = new Dummy('e1', 0, -5, 0.5, 100, 0.5);
    svc.addTarget(e);
    const alwaysCrit = {...PISTOL, spread: 0, crit: {chance: 1, multiplier: 2}};
    svc.fire({weapon: alwaysCrit, originX: 0, originZ: 0, aimX: 0, aimZ: -1});
    expect(e.health).toBe(80);
  });

  it('applies range falloff', () => {
    const {svc} = setup();
    const far = new Dummy('far', 0, -(PISTOL.effectiveRange * 1.5), 0.5, 1000);
    svc.addTarget(far);
    svc.fire({weapon: {...noCritPistol, spread: 0}, originX: 0, originZ: 0, aimX: 0, aimZ: -1});
    const dealt = 1000 - far.health;
    expect(dealt).toBeGreaterThan(0);
    expect(dealt).toBeLessThan(PISTOL.baseDamage * 0.7);
  });

  it('ignores the shooter and dead targets, and misses emit no damage', () => {
    const {svc, log} = setup();
    const self = new Dummy('player', 0, 0);
    const dead = new Dummy('dead', 0, -3, 0.5, 10);
    dead.health = 0;
    svc.addTarget(self);
    svc.addTarget(dead);
    const res = svc.fire({weapon: {...noCritPistol, spread: 0}, originX: 0, originZ: 0, aimX: 0, aimZ: -1, shooterId: 'player'});
    expect(res.rays[0].hit).toBe('none');
    expect(log.damage).toHaveLength(0);
    expect(log.shots).toHaveLength(1);
  });

  it('assault rifle uses a single ray', () => {
    const {svc, log} = setup();
    svc.fire({weapon: ASSAULT_RIFLE, originX: 0, originZ: 0, aimX: 0, aimZ: -1});
    expect(log.shots[0].rays).toHaveLength(1);
  });

  it('shotgun fires every pellet and aggregates them into one damage event', () => {
    const {svc, log} = setup();
    const e = new Dummy('e1', 0, -3, 0.6, 1000);
    svc.addTarget(e);
    const res = svc.fire({weapon: {...SHOTGUN, crit: noCrit}, originX: 0, originZ: 0, aimX: 0, aimZ: -1});
    expect(res.rays).toHaveLength(SHOTGUN.projectilesPerShot);
    expect(res.rays.every((r) => r.hit === 'actor')).toBe(true);
    expect(log.damage).toHaveLength(1);
    expect(log.damage[0].amount).toBeCloseTo(SHOTGUN.baseDamage * SHOTGUN.projectilesPerShot);
  });

  it('shotgun is far less effective at long range', () => {
    const sample = (dist: number) => {
      const {svc} = setup(undefined, 21);
      const e = new Dummy('e', 0, -dist, 0.5, 1e9);
      svc.addTarget(e);
      let total = 0;
      for (let i = 0; i < 100; i++) {
        total += svc.fire({weapon: {...SHOTGUN, crit: noCrit}, originX: 0, originZ: 0, aimX: 0, aimZ: -1}).totalDamage;
      }
      return total;
    };
    expect(sample(3)).toBeGreaterThan(sample(SHOTGUN.effectiveRange * 1.6) * 3);
  });
});
