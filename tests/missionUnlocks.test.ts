import {describe, expect, it} from 'vitest';
import {MISSION_JSON} from '../src/mission/MissionCatalog';
import {MissionLoader} from '../src/mission/MissionLoader';
import type {MissionDefinition} from '../src/mission/MissionDefinition';
import {CAMPAIGN_ORDER, difficultyLabel, isMissionUnlocked, missionStatus, nextMissionId, unlockedMissionIds} from '../src/mission/MissionUnlocks';

const [m1, m2, m3] = CAMPAIGN_ORDER;

describe('mission unlock rules', () => {
  it('orders the campaign Blackout, Iron Gate, Final Strike', () => {
    expect(CAMPAIGN_ORDER).toEqual(['operation_blackout', 'operation_iron_gate', 'operation_final_strike']);
  });

  it('only mission 1 is open on a fresh save', () => {
    expect(unlockedMissionIds([])).toEqual([m1]);
    expect(isMissionUnlocked(m2, [])).toBe(false);
    expect(missionStatus(m1, [])).toBe('available');
    expect(missionStatus(m3, [])).toBe('locked');
  });

  it('completing a mission unlocks the next one only', () => {
    expect(unlockedMissionIds([m1])).toEqual([m1, m2]);
    expect(missionStatus(m2, [m1])).toBe('available');
    expect(missionStatus(m3, [m1])).toBe('locked');
  });

  it('cannot skip ahead even if a later mission is recorded as completed', () => {
    expect(unlockedMissionIds([m3])).toEqual([m1]);
  });

  it('keeps completed missions available for replay', () => {
    const done = [m1, m2, m3];
    expect(unlockedMissionIds(done)).toEqual(CAMPAIGN_ORDER);
    expect(missionStatus(m1, done)).toBe('completed');
    expect(isMissionUnlocked(m1, done)).toBe(true);
  });

  it('Play starts the next uncompleted unlocked mission, else replays the last', () => {
    expect(nextMissionId([])).toBe(m1);
    expect(nextMissionId([m1])).toBe(m2);
    expect(nextMissionId([m1, m2])).toBe(m3);
    expect(nextMissionId([m1, m2, m3])).toBe(m3);
  });

  it('unknown ids are never unlocked', () => {
    expect(isMissionUnlocked('nope', [m1, m2, m3])).toBe(false);
  });
});

describe('campaign missions', () => {
  it('all load and validate, with the specified names and difficulty', () => {
    const loader = new MissionLoader();
    const defs = CAMPAIGN_ORDER.map((id) => loader.loadDefinition(id));
    expect(defs.map((d) => d.name)).toEqual(['Operation Blackout', 'Operation Iron Gate', 'Operation Final Strike']);
    expect(defs.map((d) => difficultyLabel(d.difficulty))).toEqual(['Easy', 'Medium', 'Hard']);
    expect(defs[0].description).toBe('Infiltrate the abandoned military facility.');
  });

  it("each mission's reward unlocks the next campaign mission", () => {
    CAMPAIGN_ORDER.slice(0, -1).forEach((id, i) => {
      expect((MISSION_JSON[id] as MissionDefinition).rewards.unlocks).toContain(CAMPAIGN_ORDER[i + 1]);
    });
  });
});
