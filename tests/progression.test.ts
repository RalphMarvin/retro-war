import {describe, expect, it} from 'vitest';
import {GameEvents} from '../src/core/GameEvents';
import {currencyReward, xpReward} from '../src/progression/Currency';
import {XP_SOURCES, xpForEnemy, xpForObjective} from '../src/progression/Experience';
import {detectLevelUp, levelForXp, levelProgress, unlocksForLevel, xpToNextLevel} from '../src/progression/Leveling';
import {LEVEL_TABLE, MAX_LEVEL, validateLevelTable} from '../src/progression/LevelTable';
import {MissionProgressTracker} from '../src/progression/MissionProgressTracker';
import {PlayerProgress} from '../src/progression/PlayerProgress';
import {LocalProgressStore, MemoryProgressStore} from '../src/progression/ProgressStore';

const T = LEVEL_TABLE.xpThresholds;

describe('XP sources (§10.2)', () => {
  it('pays the spec amounts per defeat and objective', () => {
    expect(xpForEnemy('rifleman')).toBe(10);
    expect(xpForEnemy('assault')).toBe(15);
    expect(xpForEnemy('heavy')).toBe(30);
    expect(xpForEnemy('heavy', true)).toBe(150);
    expect(xpForObjective()).toBe(50);
    expect(XP_SOURCES.boss).toBe(150);
  });

  it('pays nothing for unknown enemy types', () => {
    expect(xpForEnemy('drone')).toBe(0);
  });
});

describe('levels (§4.3)', () => {
  it('starts at level 1 and reaches each level exactly at its threshold', () => {
    expect(levelForXp(0)).toBe(1);
    T.forEach((xp, i) => {
      expect(levelForXp(xp)).toBe(i + 1);
      if (i > 0) expect(levelForXp(xp - 1)).toBe(i);
    });
  });

  it('caps at the maximum level', () => {
    expect(MAX_LEVEL).toBe(10);
    expect(levelForXp(1e9)).toBe(10);
    expect(xpToNextLevel(1e9)).toBe(0);
    expect(levelProgress(1e9)).toBe(1);
  });

  it('reports xp to next level and progress', () => {
    expect(xpToNextLevel(0)).toBe(T[1]);
    expect(xpToNextLevel(T[1] - 10)).toBe(10);
    expect(levelProgress(T[1] / 2)).toBeCloseTo(0.5);
  });

  it('holds the §4.3 unlock table as data', () => {
    const at = (l: number) => unlocksForLevel(l).map((u) => `${u.type}:${u.id}`);
    expect(at(1)).toEqual(['weapon:pistol']);
    expect(at(2)).toEqual(['weapon:assaultRifle']);
    expect(at(3)).toEqual(['upgrade:health']);
    expect(at(4)).toEqual(['weapon:shotgun']);
    expect(at(5)).toEqual(['ability:invisibility']);
    expect(at(6)).toEqual(['upgrade:armor']);
    expect(at(7)).toEqual(['upgrade:reloadSpeed']);
    expect(at(8)).toEqual(['upgrade:damage']);
    expect(at(9)).toEqual(['improvement:abilityImprovement']);
    expect(at(10)).toContain('slot:abilitySlot2');
  });

  it('rejects malformed tables', () => {
    expect(() => validateLevelTable({xpThresholds: [5, 10], unlocks: []})).toThrow();
    expect(() => validateLevelTable({xpThresholds: [0, 10, 10], unlocks: []})).toThrow();
    expect(() => validateLevelTable({xpThresholds: [0, 10], unlocks: [{level: 3, type: 'weapon', id: 'x'}]})).toThrow();
  });
});

describe('level-up detection', () => {
  it('returns null when the level is unchanged', () => {
    expect(detectLevelUp(0, T[1] - 1)).toBeNull();
    expect(detectLevelUp(0, 0)).toBeNull();
  });

  it('detects a single level-up with its unlocks', () => {
    const up = detectLevelUp(0, T[1])!;
    expect(up).toMatchObject({fromLevel: 1, toLevel: 2, levelsGained: 1});
    expect(up.unlocks.map((u) => u.id)).toEqual(['assaultRifle']);
  });

  it('collects unlocks across multiple levels gained at once', () => {
    const up = detectLevelUp(0, T[3])!;
    expect(up.levelsGained).toBe(3);
    expect(up.unlocks.map((u) => u.id)).toEqual(['assaultRifle', 'health', 'shotgun']);
  });

  it('does not level past the cap', () => {
    expect(detectLevelUp(T[9], 5000)).toBeNull();
  });
});

describe('PlayerProgress', () => {
  it('starts with the pistol only', () => {
    const p = new PlayerProgress();
    expect(p.level).toBe(1);
    expect(p.unlockedWeapons).toEqual(['pistol']);
    expect(p.unlockedAbilities).toEqual([]);
  });

  it('unlocks weapons and abilities as levels are gained', () => {
    const p = new PlayerProgress();
    expect(p.addExperience(T[1])?.toLevel).toBe(2);
    expect(p.unlockedWeapons).toEqual(['pistol', 'assaultRifle']);
    p.addExperience(T[4] - T[1]);
    expect(p.level).toBe(5);
    expect(p.unlockedWeapons).toContain('shotgun');
    expect(p.unlockedAbilities).toEqual(['invisibility']);
    p.addExperience(T[9]);
    expect(p.unlockedAbilities).toEqual(['invisibility', 'energyShield']);
  });

  it('ignores non-positive XP and currency', () => {
    const p = new PlayerProgress();
    expect(p.addExperience(0)).toBeNull();
    expect(p.addExperience(-50)).toBeNull();
    p.addCurrency(-10);
    expect(p.experience).toBe(0);
    expect(p.currency).toBe(0);
  });

  it('spends currency only when affordable', () => {
    const p = new PlayerProgress();
    p.addCurrency(100);
    expect(p.spendCurrency(30)).toBe(true);
    expect(p.currency).toBe(70);
    expect(p.spendCurrency(71)).toBe(false);
    expect(p.spendCurrency(-5)).toBe(false);
    expect(p.currency).toBe(70);
    expect(p.spendCurrency(70)).toBe(true);
    expect(p.currency).toBe(0);
  });

  it('round-trips through JSON and survives garbage input', () => {
    const p = new PlayerProgress();
    p.addExperience(T[2]);
    p.addCurrency(40);
    p.purchasedUpgrades.push('health', 'health');
    const copy = PlayerProgress.fromJSON(JSON.parse(JSON.stringify(p)));
    expect(copy.toJSON()).toEqual(p.toJSON());
    expect(copy.upgradeLevel('health')).toBe(2);
    expect(PlayerProgress.fromJSON(null).level).toBe(1);
    expect(PlayerProgress.fromJSON({experience: -5, currency: 'x', purchasedUpgrades: [1, 'armor']}).toJSON()).toMatchObject({
      experience: 0,
      currency: 0,
      purchasedUpgrades: ['armor'],
    });
  });
});

describe('stores', () => {
  it('memory store persists a copy', () => {
    const s = new MemoryProgressStore();
    const p = new PlayerProgress();
    p.addCurrency(5);
    s.save(p);
    p.addCurrency(5);
    expect(s.load().currency).toBe(5);
  });

  it('local store reads what it wrote and tolerates corrupt data', () => {
    const data = new Map<string, string>();
    const storage = {getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v)};
    const s = new LocalProgressStore(storage, 'k');
    const p = new PlayerProgress();
    p.addExperience(T[1]);
    s.save(p);
    expect(s.load().level).toBe(2);
    data.set('k', '{not json');
    expect(s.load().level).toBe(1);
    expect(new LocalProgressStore(null).load().level).toBe(1);
  });
});

describe('currency rewards (§10.3)', () => {
  it('pays the base amount for a first clear and applies replay multipliers', () => {
    expect(currencyReward(150, false)).toBe(150);
    expect(currencyReward(150, true, {xpMultiplier: 1, currencyMultiplier: 0.5})).toBe(75);
    expect(xpReward(300, true, {xpMultiplier: 0.5, currencyMultiplier: 1})).toBe(150);
    expect(currencyReward(-5, false)).toBe(0);
  });
});

describe('MissionProgressTracker', () => {
  const rewards = {missionId: 'm1', experience: 100, currency: 75};
  const setup = () => {
    const events = new GameEvents();
    const progress = new PlayerProgress();
    const store = new MemoryProgressStore();
    const tracker = new MissionProgressTracker(events, progress, store, rewards);
    return {events, progress, store, tracker};
  };
  const kill = (e: GameEvents, enemyType: string, boss = false) => e.emit('enemyDefeated', {id: 'x', enemyType, boss, x: 0, z: 0});

  it('does not touch persistent progress while the mission is running', () => {
    const {events, progress, tracker} = setup();
    kill(events, 'rifleman');
    events.emit('objectiveCompleted', {id: 'o1'});
    expect(tracker.killXp).toBe(10);
    expect(tracker.objectiveXp).toBe(50);
    expect(progress.experience).toBe(0);
  });

  it('adds kill, objective and mission XP on completion and pays currency', () => {
    const {events, progress, store, tracker} = setup();
    kill(events, 'rifleman');
    kill(events, 'assault');
    kill(events, 'heavy', true);
    events.emit('objectiveCompleted', {id: 'o1'});
    events.emit('objectiveCompleted', {id: 'o1'});
    events.emit('missionCompleted', {missionId: 'm1'});
    const expectedXp = 10 + 15 + 150 + 50 + 100;
    expect(tracker.payout).toMatchObject({experience: expectedXp, currency: 75, killXp: 175, objectiveXp: 50, missionXp: 100, replay: false});
    expect(progress.experience).toBe(expectedXp);
    expect(progress.currency).toBe(75);
    expect(progress.completedMissions).toEqual(['m1']);
    expect(store.load().experience).toBe(expectedXp);
  });

  it('reports level-ups and unlocks', () => {
    const {events, tracker} = setup();
    events.emit('missionCompleted', {missionId: 'm1'});
    expect(tracker.payout).toMatchObject({levelBefore: 1, levelAfter: 2, levelUp: true});
    expect(tracker.payout!.unlocks.map((u) => u.id)).toEqual(['assaultRifle']);
  });

  it('pays nothing on failure', () => {
    const {events, progress, tracker} = setup();
    kill(events, 'heavy');
    events.emit('missionFailed', {missionId: 'm1'});
    expect(tracker.payout).toBeNull();
    expect(progress.experience).toBe(0);
    expect(progress.currency).toBe(0);
  });

  it('commits only once and flags replays', () => {
    const events = new GameEvents();
    const progress = new PlayerProgress();
    progress.completedMissions.push('m1');
    const tracker = new MissionProgressTracker(events, progress, new MemoryProgressStore(), rewards);
    events.emit('missionCompleted', {missionId: 'm1'});
    events.emit('missionCompleted', {missionId: 'm1'});
    expect(tracker.payout!.replay).toBe(true);
    expect(progress.experience).toBe(100);
    expect(progress.completedMissions).toEqual(['m1']);
  });

  it('stops listening after dispose', () => {
    const {events, tracker} = setup();
    tracker.dispose();
    kill(events, 'heavy');
    expect(tracker.killXp).toBe(0);
  });
});
