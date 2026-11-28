import {describe, expect, it} from 'vitest';
import {createRng} from '../src/combat/Damage';
import {resolveAttack} from '../src/enemy/behaviours/Attack';
import {extraRounds} from '../src/enemy/behaviours/HeavyBehaviour';
import {applyBossConfig} from '../src/enemy/applyBossConfig';
import {Enemy} from '../src/enemy/Enemy';
import {BOSS, HEAVY, RIFLEMAN} from '../src/enemy/EnemyCatalog';
import {type EnemyDefinition, validateEnemy} from '../src/enemy/EnemyDefinition';
import {EnemyAI} from '../src/enemy/EnemyAI';
import {EnemyAIState as S} from '../src/enemy/EnemyState';
import type {EnemyWorld, PlayerTarget} from '../src/enemy/EnemyWorld';
import {xpForEnemy} from '../src/progression/Experience';
import type {RayHit, Vec2} from '../src/world/collisionMath';

const DT = 1 / 60;

class OpenWorld implements EnemyWorld {
  player: PlayerTarget = {x: 0, z: 0, radius: 0.4, alive: true};
  getPlayer() {
    return this.player;
  }
  hasLineOfSight(): boolean {
    return true;
  }
  move(from: Vec2, dx: number, dz: number): Vec2 {
    return {x: from.x + dx, z: from.z + dz};
  }
  raycast(): RayHit | null {
    return null;
  }
}

/** Enemy at x=`gap` facing a player at the origin, plus a log of every attack round fired. */
function setup(def: EnemyDefinition, gap: number, isBoss = false) {
  const world = new OpenWorld();
  const enemy = new Enemy('e', def, gap, 0, isBoss);
  const rounds: {t: number; plan: string}[] = [];
  let t = 0;
  const ai = new EnemyAI(enemy, world, {onAttack: (e) => rounds.push({t, plan: e.state.plan.id}), tickHz: 30});
  const step = (seconds: number, until?: () => boolean) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      t += DT;
      ai.update(DT);
      if (until?.()) return true;
    }
    return until ? false : true;
  };
  return {world, enemy, ai, rounds, step, time: () => t};
}

/** Runs until the enemy enters `state`. */
const untilState = (ctx: ReturnType<typeof setup>, state: S, limit = 30) => ctx.step(limit, () => ctx.enemy.aiState === state);

describe('heavy gunner', () => {
  it('is slow, tanky and has a long cooldown versus a rifleman', () => {
    expect(HEAVY.maxHealth).toBe(180);
    expect(HEAVY.moveSpeed).toBeLessThan(RIFLEMAN.moveSpeed);
    expect(HEAVY.attackCooldown).toBeGreaterThan(RIFLEMAN.attackCooldown);
    expect(HEAVY.damage).toBeGreaterThan(RIFLEMAN.damage);
  });

  it('fires a telegraphed burst, then recovers', () => {
    const c = setup(HEAVY, 8);
    expect(untilState(c, S.Attacking)).toBe(true);
    const start = c.time();
    expect(c.rounds).toHaveLength(0);
    expect(untilState(c, S.Recovering)).toBe(true);
    expect(c.rounds).toHaveLength(HEAVY.heavy!.burstCount + extraRounds(c.enemy));
    expect(c.rounds[0].t - start).toBeGreaterThanOrEqual(HEAVY.telegraphTime - DT);
    const gaps = c.rounds.slice(1).map((r, i) => r.t - c.rounds[i].t);
    gaps.forEach((g) => expect(g).toBeGreaterThanOrEqual(HEAVY.heavy!.burstInterval - DT));
  });

  it('holds its next attack for the long cooldown', () => {
    const c = setup(HEAVY, 8);
    untilState(c, S.Attacking);
    expect(c.enemy.state.cooldown).toBeGreaterThan(HEAVY.attackCooldown * HEAVY.heavy!.minCooldownScale - 1e-9);
    untilState(c, S.Recovering);
    c.step(HEAVY.recoverTime + 0.1);
    expect(c.enemy.aiState).not.toBe(S.Attacking);
  });

  it('grows more dangerous when left unchecked, and resets when hurt', () => {
    const c = setup(HEAVY, 8);
    c.step(HEAVY.heavy!.escalateEvery * HEAVY.heavy!.maxExtraRounds + 1);
    expect(extraRounds(c.enemy)).toBe(HEAVY.heavy!.maxExtraRounds);
    c.enemy.applyDamage(1);
    expect(extraRounds(c.enemy)).toBe(0);
  });

  it('rejects a heavy without its settings', () => {
    expect(() => validateEnemy({...HEAVY, heavy: undefined})).toThrow(/heavy/);
  });
});

describe('boss data', () => {
  it('matches the spec starting points and validates', () => {
    expect(BOSS.maxHealth).toBe(600);
    validateEnemy(BOSS);
    expect(xpForEnemy('boss', true)).toBe(150);
  });

  it('has several patterns, at least one major, all with a reaction window', () => {
    const p = BOSS.boss!.patterns;
    expect(p.length).toBeGreaterThanOrEqual(3);
    expect(p.some((x) => x.major)).toBe(true);
    p.forEach((x) => expect(x.telegraphTime).toBeGreaterThanOrEqual(0.5));
  });

  it('rejects invalid boss config', () => {
    const bad = (b: Partial<NonNullable<EnemyDefinition['boss']>>) => validateEnemy({...BOSS, boss: {...BOSS.boss!, ...b}});
    expect(() => bad({patterns: []})).toThrow(/patterns/);
    expect(() => bad({vulnerableTime: 0})).toThrow(/vulnerableTime/);
    expect(() => bad({patterns: BOSS.boss!.patterns.map((p) => ({...p, major: false}))})).toThrow(/major/);
    expect(() => bad({patterns: [{...BOSS.boss!.patterns[0], telegraphTime: 0}, BOSS.boss!.patterns[1]]})).toThrow(/telegraph/);
    expect(() => validateEnemy({...BOSS, boss: undefined})).toThrow(/boss/);
  });

  it('applies mission overrides without mutating the shared definition', () => {
    const d = applyBossConfig(BOSS, {type: 'boss', spawnGroup: 'g', maxHealth: 900, vulnerableTime: 5, damageScale: 2});
    expect(d.maxHealth).toBe(900);
    expect(d.boss!.vulnerableTime).toBe(5);
    expect(d.boss!.patterns[0].damage).toBe(BOSS.boss!.patterns[0].damage * 2);
    expect(BOSS.maxHealth).toBe(600);
    validateEnemy(d);
  });
});

describe('boss state transitions', () => {
  it('idle → detecting → chasing/repositioning → attacking → recovering', () => {
    const c = setup(BOSS, 9, true);
    const seen: S[] = [c.enemy.aiState];
    c.step(20, () => {
      if (seen[seen.length - 1] !== c.enemy.aiState) seen.push(c.enemy.aiState);
      return seen.includes(S.Recovering);
    });
    expect(seen.slice(0, 2)).toEqual([S.Idle, S.Detecting]);
    expect([S.Chasing, S.Repositioning]).toContain(seen[2]);
    expect(seen).toContain(S.Attacking);
    expect(seen.indexOf(S.Attacking)).toBeLessThan(seen.indexOf(S.Recovering));
  });

  it('rotates patterns deterministically: volley, then slam', () => {
    const c = setup(BOSS, 6, true);
    const seen: string[] = [];
    let last = 0;
    c.step(40, () => {
      if (c.enemy.state.attackCount !== last) {
        last = c.enemy.state.attackCount;
        seen.push(c.enemy.state.plan.id);
      }
      return seen.length >= 4;
    });
    expect(seen).toEqual(['volley', 'ground_slam', 'volley', 'ground_slam']);
  });

  it('telegraphs a major attack, then opens a vulnerability window', () => {
    const c = setup(BOSS, 6, true);
    const slam = BOSS.boss!.patterns.find((p) => p.kind === 'slam')!;
    expect(c.step(60, () => c.enemy.aiState === S.Attacking && c.enemy.state.plan.id === slam.id)).toBe(true);
    // Wind-up: telegraph progresses, nothing has fired.
    c.step(slam.telegraphTime / 2);
    expect(c.enemy.state.telegraph).toBeGreaterThan(0.3);
    expect(c.enemy.state.telegraph).toBeLessThan(1);
    expect(c.rounds.filter((r) => r.plan === slam.id)).toHaveLength(0);
    expect(c.enemy.state.vulnerable).toBe(false);

    expect(untilState(c, S.Recovering)).toBe(true);
    expect(c.rounds.filter((r) => r.plan === slam.id)).toHaveLength(1);
    expect(c.enemy.state.vulnerable).toBe(true);
    const during = c.enemy.armor;
    expect(during).toBe(BOSS.boss!.vulnerableArmor);
    expect(during).toBeLessThan(BOSS.armor);

    // Window closes after vulnerableTime and armor returns.
    c.step(BOSS.boss!.vulnerableTime - 0.2);
    expect(c.enemy.state.vulnerable).toBe(true);
    c.step(0.4);
    expect(c.enemy.state.vulnerable).toBe(false);
    expect(c.enemy.armor).toBe(BOSS.armor);
  });

  it('a minor pattern does not open a window', () => {
    const c = setup(BOSS, 6, true);
    expect(c.step(60, () => c.enemy.aiState === S.Attacking && c.enemy.state.plan.id === 'volley')).toBe(true);
    expect(untilState(c, S.Recovering)).toBe(true);
    expect(c.enemy.state.vulnerable).toBe(false);
    expect(c.rounds.filter((r) => r.plan === 'volley')).toHaveLength(BOSS.boss!.patterns.find((p) => p.id === 'volley')!.shots ?? 0);
  });

  it('enters phase 2 at the health threshold and unlocks the shockwave', () => {
    const c = setup(BOSS, 6, true);
    c.step(0.1);
    expect(c.enemy.state.phase).toBe(1);
    const phaseOne = new Set<string>();
    c.step(40, () => {
      if (c.enemy.aiState === S.Attacking) phaseOne.add(c.enemy.state.plan.id);
      return false;
    });
    expect(phaseOne.has('shockwave')).toBe(false);

    c.enemy.applyDamage(BOSS.maxHealth * (1 - BOSS.boss!.phaseTwoAt) + 1);
    c.step(0.1);
    expect(c.enemy.state.phase).toBe(2);
    const phaseTwo = new Set<string>();
    c.step(40, () => {
      if (c.enemy.aiState === S.Attacking) phaseTwo.add(c.enemy.state.plan.id);
      return phaseTwo.has('shockwave');
    });
    expect(phaseTwo.has('shockwave')).toBe(true);
  });

  it('phase 2 shortens the cooldown', () => {
    const a = setup(BOSS, 6, true);
    untilState(a, S.Attacking);
    const normal = a.enemy.state.cooldown;
    const b = setup(BOSS, 6, true);
    b.enemy.applyDamage(BOSS.maxHealth * 0.6);
    untilState(b, S.Attacking);
    expect(b.enemy.state.cooldown).toBeLessThan(normal);
  });

  it('dies from any state, clearing vulnerability', () => {
    const c = setup(BOSS, 6, true);
    c.step(60, () => c.enemy.state.plan.major && c.enemy.aiState === S.Recovering);
    expect(c.enemy.state.vulnerable).toBe(true);
    c.enemy.applyDamage(9999);
    c.step(0.1);
    expect(c.enemy.aiState).toBe(S.Dead);
    expect(c.enemy.state.vulnerable).toBe(false);
  });

  it('vulnerability makes the boss take more damage', () => {
    const c = setup(BOSS, 6, true);
    const shielded = 100 * (1 - c.enemy.armor);
    c.enemy.state.vulnerable = true;
    expect(100 * (1 - c.enemy.armor)).toBeGreaterThan(shielded);
  });
});

describe('boss attack resolution', () => {
  const rng = createRng(1);
  const planOf = (id: string) => BOSS.boss!.patterns.find((p) => p.id === id)!;
  const prime = (id: string, px: number, pz: number) => {
    const c = setup(BOSS, 0, true);
    const p = planOf(id);
    c.enemy.state.plan = {...c.enemy.state.plan, id: p.id, kind: p.kind, damage: p.damage, radius: p.radius, innerRadius: p.innerRadius ?? 0, spread: 0};
    c.enemy.state.targetX = 5;
    c.enemy.state.targetZ = 0;
    c.world.player.x = px;
    c.world.player.z = pz;
    return c;
  };

  it('slam hits the locked ground point only, so moving away dodges it', () => {
    expect(resolveAttack(prime('ground_slam', 5, 0).enemy, {x: 5, z: 0, radius: 0.4, alive: true}, [], rng).hit).toBe(true);
    expect(resolveAttack(prime('ground_slam', 5, 0).enemy, {x: 12, z: 0, radius: 0.4, alive: true}, [], rng).hit).toBe(false);
  });

  it('shockwave hits in the band but not outside or in the safe zone', () => {
    const at = (d: number) => {
      const c = prime('shockwave', d, 0);
      return resolveAttack(c.enemy, c.world.player, [], rng).hit;
    };
    expect(at(5)).toBe(true);
    expect(at(1)).toBe(false);
    expect(at(12)).toBe(false);
  });
});
