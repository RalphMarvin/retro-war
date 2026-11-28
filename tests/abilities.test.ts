import {describe, expect, it} from 'vitest';
import {ABILITY_CONFIG, type AbilityConfig, validateAbilityConfig} from '../src/abilities/AbilityDefinition';
import {GameEvents} from '../src/core/GameEvents';
import {sense} from '../src/enemy/behaviours/Detection';
import {Enemy} from '../src/enemy/Enemy';
import {RIFLEMAN} from '../src/enemy/EnemyCatalog';
import type {EnemyWorld, PlayerTarget} from '../src/enemy/EnemyWorld';
import {PlayerAbilities} from '../src/player/PlayerAbilities';
import {PlayerState} from '../src/player/PlayerState';

const DT = 1 / 60;

function setup(level: number) {
  const player = new PlayerState();
  const events = new GameEvents();
  const log: string[] = [];
  events.on('abilityActivated', (e) => log.push(`on:${e.id}`));
  events.on('abilityEnded', (e) => log.push(`off:${e.id}`));
  const abilities = new PlayerAbilities(player, events);
  abilities.setLevel(level);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) abilities.update(DT);
  };
  return {player, abilities, log, run};
}

describe('ability data (§8)', () => {
  it('uses the spec durations and cooldowns', () => {
    const [inv, shield] = ABILITY_CONFIG.abilities;
    expect(inv).toMatchObject({id: 'invisibility', duration: 5, cooldown: 30, unlockLevel: 5});
    expect(shield).toMatchObject({id: 'energyShield', duration: 5, cooldown: 25});
  });

  it('rejects invalid config', () => {
    const bad = (patch: Partial<AbilityConfig['abilities'][0]>): AbilityConfig => ({...ABILITY_CONFIG, abilities: [{...ABILITY_CONFIG.abilities[0], ...patch}]});
    expect(() => validateAbilityConfig(bad({duration: 0}))).toThrow();
    expect(() => validateAbilityConfig(bad({cooldown: 1}))).toThrow(/cooldown/);
    expect(() => validateAbilityConfig(bad({effect: {detectionMultiplier: 2}}))).toThrow();
  });
});

describe('unlocking', () => {
  it('has no abilities before level 5', () => {
    const {abilities} = setup(4);
    expect(abilities.slotCount).toBe(0);
    expect(abilities.activate(0)).toBe(false);
  });

  it('unlocks invisibility in one slot at level 5', () => {
    const {abilities} = setup(5);
    expect(abilities.slotCount).toBe(1);
    expect(abilities.slots()[0]).toMatchObject({id: 'invisibility', state: 'ready'});
    expect(abilities.activate(1)).toBe(false);
  });

  it('opens a second slot with the energy shield at level 10', () => {
    const {abilities} = setup(10);
    expect(abilities.slotCount).toBe(2);
    expect(abilities.slots().map((s) => s.id)).toEqual(['invisibility', 'energyShield']);
  });
});

describe('duration and cooldown', () => {
  it('stays active for 5s then ends', () => {
    const {abilities, player, run, log} = setup(5);
    expect(abilities.activate(0)).toBe(true);
    expect(player.activeAbilityId).toBe('invisibility');
    run(4.9);
    expect(abilities.activeAbilityId).toBe('invisibility');
    run(0.2);
    expect(abilities.activeAbilityId).toBeNull();
    expect(player.activeAbilityId).toBeNull();
    expect(log).toEqual(['on:invisibility', 'off:invisibility']);
  });

  it('cannot be reused until 30s after activation', () => {
    const {abilities, run} = setup(5);
    abilities.activate(0);
    run(5.1);
    expect(abilities.slots()[0].state).toBe('cooldown');
    expect(abilities.activate(0)).toBe(false);
    run(24);
    expect(abilities.activate(0)).toBe(false);
    run(1.2);
    expect(abilities.slots()[0].state).toBe('ready');
    expect(abilities.activate(0)).toBe(true);
  });

  it('reports cooldown remaining for the HUD', () => {
    const {abilities, run} = setup(5);
    abilities.activate(0);
    run(15);
    const s = abilities.slots()[0];
    expect(s.state).toBe('cooldown');
    expect(s.remaining).toBeCloseTo(15, 0);
    expect(s.cooldownFraction).toBeCloseTo(0.5, 1);
  });

  it('allows one active ability at a time; each has its own cooldown', () => {
    const {abilities, run} = setup(10);
    expect(abilities.activate(0)).toBe(true);
    expect(abilities.activate(1)).toBe(false);
    run(5.1);
    expect(abilities.activate(1)).toBe(true);
    run(5.1);
    expect(abilities.slots().map((s) => s.state)).toEqual(['cooldown', 'cooldown']);
    run(25);
    expect(abilities.slots().map((s) => s.state)).toEqual(['ready', 'ready']);
  });

  it('shortens cooldowns after the level-9 improvement', () => {
    const {abilities} = setup(9);
    const inv = abilities.equipped[0];
    expect(abilities.cooldownOf(inv)).toBeCloseTo(30 * ABILITY_CONFIG.improvement.cooldownMultiplier);
  });

  it('end() cancels the effect but keeps the cooldown', () => {
    const {abilities, player} = setup(5);
    abilities.activate(0);
    abilities.end();
    expect(player.detectionMultiplier).toBe(1);
    expect(abilities.activate(0)).toBe(false);
  });
});

describe('damage interaction (energy shield)', () => {
  it('reduces damage only while active', () => {
    const {abilities, player, run} = setup(10);
    run(0);
    expect(player.applyDamage(10)).toBe(10);
    abilities.activate(1);
    const expected = 10 * (ABILITY_CONFIG.abilities[1].effect.damageTakenMultiplier ?? 1);
    expect(player.applyDamage(10)).toBeCloseTo(expected);
    expect(expected).toBeLessThan(10);
    run(5.1);
    expect(player.applyDamage(10)).toBe(10);
  });

  it('stacks with armor', () => {
    const {abilities, player} = setup(10);
    player.armor = 0.5;
    abilities.activate(1);
    expect(player.applyDamage(10)).toBeCloseTo(10 * 0.5 * (ABILITY_CONFIG.abilities[1].effect.damageTakenMultiplier ?? 1));
  });
});

describe('enemy detection (invisibility)', () => {
  class World implements EnemyWorld {
    player: PlayerTarget = {x: 0, z: 0, radius: 0.4, alive: true};
    getPlayer() {
      return this.player;
    }
    hasLineOfSight() {
      return true;
    }
    move() {
      return {x: 0, z: 0};
    }
    raycast() {
      return null;
    }
  }

  it('shrinks the detection radius while invisible and restores it afterwards', () => {
    const {abilities, player, run} = setup(5);
    const world = new World();
    const enemy = new Enemy('e', RIFLEMAN, 0, 0);
    const at = (d: number) => {
      world.player = {x: d, z: 0, radius: 0.4, alive: true, detectionMultiplier: player.detectionMultiplier};
      sense(enemy, world);
      return enemy.state.senses;
    };
    const d = RIFLEMAN.detectionRadius * 0.5;
    expect(at(d).detected).toBe(true);
    abilities.activate(0);
    expect(at(d).detected).toBe(false);
    expect(at(RIFLEMAN.detectionRadius * 0.3).detected).toBe(false);
    expect(at(RIFLEMAN.detectionRadius * 0.3).lineOfSight).toBe(true);
    expect(at(1).detected).toBe(true);
    run(5.1);
    expect(at(d).detected).toBe(true);
  });

  it('breaks line of sight at range so chasing enemies lose the player', () => {
    const {abilities, player} = setup(5);
    const world = new World();
    const enemy = new Enemy('e', RIFLEMAN, 0, 0);
    abilities.activate(0);
    const d = RIFLEMAN.detectionRadius * 1.2;
    world.player = {x: d, z: 0, radius: 0.4, alive: true, detectionMultiplier: player.detectionMultiplier};
    sense(enemy, world);
    expect(enemy.state.senses.lineOfSight).toBe(false);
  });
});
