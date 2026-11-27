import {describe, expect, it} from 'vitest';
import {GameConfig} from '../src/core/GameConfig';
import {EMPTY_INPUT, type InputState} from '../src/input/InputState';
import {AimAssist, type AimAssistConfig, type AimCandidate} from '../src/player/AimAssist';
import {PlayerAiming} from '../src/player/PlayerAiming';
import {PlayerState} from '../src/player/PlayerState';

const DT = 1 / 60;
const DEG = Math.PI / 180;
const ORIGIN = {x: 0, z: 0};
const CFG: AimAssistConfig = {...GameConfig.aimAssist, strength: 1, coneDeg: 20, stickyConeDeg: 30, range: 12, switchMargin: 0.2};

/** Candidate at `deg` degrees off the +Z axis and `dist` away. */
function at(id: string, deg: number, dist: number, alive = true): AimCandidate {
  return {id, x: Math.sin(deg * DEG) * dist, z: Math.cos(deg * DEG) * dist, alive};
}

function make(candidates: AimCandidate[], config = CFG, blocked: (id: number) => boolean = () => false) {
  const list = candidates;
  let calls = 0;
  const assist = new AimAssist(
    {
      candidates: () => list,
      hasLineOfSight: () => !blocked(calls++),
    },
    config,
  );
  return {assist, list};
}

describe('AimAssist candidate selection', () => {
  it('pulls toward a target inside the cone', () => {
    const {assist} = make([at('a', 10, 6)]);
    const out = assist.apply(ORIGIN, 0, DT);
    expect(out).toBeGreaterThan(0);
    expect(out).toBeLessThanOrEqual(10 * DEG);
    expect(assist.target).toBe('a');
  });

  it('ignores targets outside the cone, beyond range, or dead', () => {
    const {assist} = make([at('wide', 40, 6), at('far', 2, 30), at('dead', 2, 5, false)]);
    expect(assist.apply(ORIGIN, 0, DT)).toBe(0);
    expect(assist.target).toBeNull();
  });

  it('prefers the target closest to the aim line', () => {
    const {assist} = make([at('off', 15, 6), at('near', 3, 6)]);
    assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBe('near');
  });

  it('prefers the nearer of two equally aligned targets', () => {
    const {assist} = make([at('far', 5, 10), at('close', 5, 4)]);
    assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBe('close');
  });

  it('pull weakens toward the cone edge and never reverses stick ordering', () => {
    let prev = -Infinity;
    for (let deg = -0; deg <= 19; deg += 1) {
      const {assist} = make([at('a', deg, 6)]);
      const out = assist.apply(ORIGIN, 0, DT);
      expect(out).toBeGreaterThanOrEqual(0);
      expect(out).toBeLessThanOrEqual(deg * DEG + 1e-9);
      // The remaining offset to the target must grow as the target moves off-axis.
      const remaining = deg * DEG - out;
      expect(remaining).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = remaining;
    }
  });
});

describe('AimAssist wall filtering', () => {
  it('ignores targets without line of sight', () => {
    const {assist} = make([at('behind', 5, 6)], CFG, () => true);
    expect(assist.apply(ORIGIN, 0, DT)).toBe(0);
    expect(assist.target).toBeNull();
  });

  it('falls back to a visible target when the better one is behind a wall', () => {
    const list = [at('hidden', 2, 6), at('visible', 12, 6)];
    const assist = new AimAssist(
      {candidates: () => list, hasLineOfSight: (_a, b) => Math.atan2(b.x, b.z) > 5 * DEG},
      CFG,
    );
    assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBe('visible');
  });

  it('drops a locked target the moment a wall blocks it', () => {
    let blocked = false;
    const list = [at('a', 5, 6)];
    const assist = new AimAssist({candidates: () => list, hasLineOfSight: () => !blocked}, CFG);
    assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBe('a');
    blocked = true;
    expect(assist.apply(ORIGIN, 0, DT)).toBe(0);
    expect(assist.target).toBeNull();
  });
});

describe('AimAssist priority', () => {
  it('slightly prefers a wounded target when otherwise equal', () => {
    const {assist} = make([{...at('healthy', 5, 6), healthFraction: 1}, {...at('hurt', -5, 6), healthFraction: 0.2}], {...CFG, healthPriority: 0.1});
    assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBe('hurt');
  });

  it('does not let health beat a clearly better aimed target', () => {
    const {assist} = make([{...at('aligned', 1, 6), healthFraction: 1}, {...at('hurt', 17, 6), healthFraction: 0.1}], {...CFG, healthPriority: 0.1});
    assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBe('aligned');
  });
});

describe('AimAssist stickiness', () => {
  it('keeps the locked target while a similar rival is marginally better', () => {
    const {assist, list} = make([at('a', 8, 6), at('b', 12, 6)]);
    assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBe('a');
    list[1] = at('b', 7, 6); // slightly better than a now
    for (let i = 0; i < 30; i++) assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBe('a');
  });

  it('does not flicker between two near-equal targets while the stick is steady', () => {
    const {assist} = make([at('a', 6, 6), at('b', -6.2, 6)]);
    const seen = new Set<string | null>();
    let switches = 0;
    let last: string | null = null;
    for (let i = 0; i < 120; i++) {
      assist.apply(ORIGIN, 0, DT);
      seen.add(assist.target);
      if (assist.target !== last) switches++;
      last = assist.target;
    }
    expect(switches).toBe(1);
  });

  it('switches when a rival is decisively better', () => {
    const {assist, list} = make([at('a', 15, 6)]);
    assist.apply(ORIGIN, 0, DT);
    list.push(at('b', 0, 3));
    assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBe('b');
  });

  it('keeps a locked target inside the wider sticky cone, but will not acquire it there', () => {
    const fresh = make([at('a', 25, 6)]);
    expect(fresh.assist.apply(ORIGIN, 0, DT)).toBe(0);

    const {assist, list} = make([at('a', 15, 6)]);
    assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBe('a');
    list[0] = at('a', 25, 6);
    assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBe('a');
  });

  it('releases the lock when the target dies', () => {
    const {assist, list} = make([at('a', 5, 6)]);
    assist.apply(ORIGIN, 0, DT);
    list[0] = at('a', 5, 6, false);
    assist.apply(ORIGIN, 0, DT);
    expect(assist.target).toBeNull();
  });
});

describe('AimAssist manual override and strength', () => {
  it('suspends assist while the stick is swept quickly, then resumes', () => {
    const {assist} = make([at('a', 5, 6)]);
    assist.apply(ORIGIN, 0, DT);
    const sweep = 0.2; // rad in one frame = 12 rad/s
    expect(assist.apply(ORIGIN, sweep, DT)).toBe(sweep);
    expect(assist.target).toBeNull();
    expect(assist.apply(ORIGIN, sweep, DT)).toBe(sweep);
    for (let i = 0; i < Math.ceil(CFG.overrideRecovery / DT) + 2; i++) assist.apply(ORIGIN, sweep, DT);
    expect(assist.apply(ORIGIN, 0.0, 1)).not.toBe(sweep);
  });

  it('is a no-op at strength 0', () => {
    const {assist} = make([at('a', 5, 6)], {...CFG, strength: 0});
    expect(assist.apply(ORIGIN, 0.123, DT)).toBe(0.123);
    expect(assist.target).toBeNull();
  });

  it('never passes the target, even above strength 1', () => {
    const {assist} = make([at('a', 10, 6)], {...CFG, strength: 5});
    expect(assist.apply(ORIGIN, 0, DT)).toBeLessThanOrEqual(10 * DEG + 1e-9);
  });

  it('a target outside the cone is never pulled regardless of strength', () => {
    const {assist} = make([at('a', 60, 6)], {...CFG, strength: 1});
    expect(assist.apply(ORIGIN, 0, DT)).toBe(0);
  });

  it('reset clears the lock', () => {
    const {assist} = make([at('a', 5, 6)]);
    assist.apply(ORIGIN, 0, DT);
    assist.reset();
    expect(assist.target).toBeNull();
  });
});

describe('PlayerAiming integration', () => {
  // The stick-to-world mapping sends "up" to -Z, so aim along -Z means yaw π.
  const input = (active: boolean, x: number, y: number): InputState => ({...EMPTY_INPUT, aim: {x, y, active}});
  const settle = (aiming: PlayerAiming, p: PlayerState, i: InputState) => {
    for (let n = 0; n < 240; n++) aiming.update(p, i, DT);
  };

  it('assisted aim lands closer to the enemy than raw aim, and is exact with assist off', () => {
    const enemy: AimCandidate = {id: 'e', x: Math.sin(Math.PI - 8 * DEG) * 6, z: Math.cos(Math.PI - 8 * DEG) * 6, alive: true};
    const deps = {candidates: () => [enemy], hasLineOfSight: () => true};

    const off = new PlayerState();
    off.x = 0;
    off.z = 0;
    settle(new PlayerAiming(new AimAssist(deps, {...CFG, strength: 0})), off, input(true, 0, 1));
    expect(off.yaw).toBeCloseTo(Math.PI, 3);

    const on = new PlayerState();
    on.x = 0;
    on.z = 0;
    settle(new PlayerAiming(new AimAssist(deps, CFG)), on, input(true, 0, 1));
    const target = Math.PI - 8 * DEG;
    expect(Math.abs(on.yaw - target)).toBeLessThan(Math.abs(off.yaw - target));
  });

  it('tracks a target while fire is held without the aim stick', () => {
    const p = new PlayerState();
    p.x = 0;
    p.z = 0;
    p.yaw = Math.PI;
    const enemy: AimCandidate = {id: 'e', x: Math.sin(Math.PI - 8 * DEG) * 6, z: Math.cos(Math.PI - 8 * DEG) * 6, alive: true};
    const assist = new AimAssist({candidates: () => [enemy], hasLineOfSight: () => true}, CFG);
    settle(new PlayerAiming(assist), p, {...EMPTY_INPUT, fire: true});
    expect(assist.target).toBe('e');
    expect(Math.abs(p.yaw - (Math.PI - 8 * DEG))).toBeLessThan(2 * DEG);
  });

  it('does nothing when the aim stick is not active', () => {
    const p = new PlayerState();
    p.x = 0;
    p.z = 0;
    const yaw = p.yaw;
    const assist = new AimAssist({candidates: () => [at('a', 0, 5)], hasLineOfSight: () => true}, CFG);
    settle(new PlayerAiming(assist), p, input(false, 0, 0));
    expect(p.yaw).toBe(yaw);
    expect(assist.target).toBeNull();
  });
});
