import {describe, expect, it} from 'vitest';
import {GameConfig} from '../src/core/GameConfig';
import {EMPTY_INPUT, type InputState} from '../src/input/InputState';
import {
  AutoAimController,
  getBestTarget,
  type AutoAimCandidate,
  type AutoAimConfig,
} from '../src/player/AutoAim';
import {PlayerAiming, shortestAngle} from '../src/player/PlayerAiming';
import {PlayerState} from '../src/player/PlayerState';

const DT = 1 / 60;
const DEG = Math.PI / 180;
const CFG: AutoAimConfig = {
  ...GameConfig.autoAim,
  range: 12,
  coneDeg: 120,
  retargetDelay: 0.08,
  switchCooldown: 0.1,
  threatWeight: 0,
};

type Candidate = AutoAimCandidate & {visible?: boolean; clear?: boolean};

function at(id: string, deg: number, dist: number, extra: Partial<Candidate> = {}): Candidate {
  return {
    id,
    x: Math.sin(deg * DEG) * dist,
    z: Math.cos(deg * DEG) * dist,
    alive: true,
    visible: true,
    clear: true,
    ...extra,
  };
}

const player = (yaw = 0) => ({x: 0, z: 0, yaw, alive: true});
const eligible = (target: Candidate) => target.visible !== false && target.clear !== false;

function controller(list: Candidate[], config = CFG) {
  return new AutoAimController<Candidate>(
    {
      candidates: () => list,
      isOnScreen: (target) => target.visible !== false,
      hasLineOfSight: (_player, target) => target.clear !== false,
    },
    config,
  );
}

describe('getBestTarget', () => {
  it('filters dead, out-of-range, outside-cone, off-screen, and blocked targets', () => {
    const candidates = [
      at('dead', 0, 5, {alive: false}),
      at('far', 0, 20),
      at('wide', 70, 5),
      at('hidden', 0, 4, {visible: false}),
      at('blocked', 0, 3, {clear: false}),
      at('valid', 20, 6),
    ];
    expect(getBestTarget(player(), candidates, CFG, eligible)?.id).toBe('valid');
  });

  it('prioritizes angular alignment, then distance, then a stable id tie-breaker', () => {
    expect(getBestTarget(player(), [at('near-off', 12, 2), at('aligned', 3, 10)], CFG, eligible)?.id).toBe('aligned');
    expect(getBestTarget(player(), [at('far', 5, 10), at('near', 5, 4)], CFG, eligible)?.id).toBe('near');
    expect(getBestTarget(player(), [at('zeta', 5, 4), at('alpha', 5, 4)], CFG, eligible)?.id).toBe('alpha');
  });

  it('can apply a small threat preference', () => {
    const config = {...CFG, threatWeight: 0.05};
    expect(getBestTarget(player(), [at('idle', 4, 5), at('threat', 5, 5, {attacking: true})], config, eligible)?.id).toBe('threat');
  });
});

describe('AutoAimController', () => {
  it('holds a valid target even when a rival becomes better', () => {
    const list = [at('held', 5, 6), at('rival', 12, 6)];
    const aim = controller(list);
    aim.update(player(), DT);
    expect(aim.target?.id).toBe('held');
    list[1] = at('rival', 0, 3);
    for (let i = 0; i < 30; i++) aim.update(player(), DT);
    expect(aim.target?.id).toBe('held');
  });

  it('drops an invalid target and reacquires another within the configured delay', () => {
    const list = [at('first', 2, 5), at('next', 10, 5)];
    const aim = controller(list);
    aim.update(player(), DT);
    list[0].clear = false;
    aim.update(player(), DT);
    expect(aim.target).toBeNull();
    for (let i = 0; i < 6; i++) aim.update(player(), DT);
    expect(aim.target?.id).toBe('next');
  });

  it('reports acquiring until facing reaches the lock tolerance and resets on death', () => {
    const target = at('target', 20, 5);
    const aim = controller([target]);
    const p = player();
    aim.update(p, DT);
    expect(aim.phase).toBe('acquiring');
    p.yaw = 20 * DEG;
    aim.update(p, DT);
    expect(aim.phase).toBe('locked');
    p.alive = false;
    aim.update(p, DT);
    expect(aim.target).toBeNull();
  });
});

describe('PlayerAiming modes', () => {
  const input = (active: boolean, x: number, y: number): InputState => ({...EMPTY_INPUT, aim: {x, y, active}});

  it('uses direct, unassisted stick aim in manual mode', () => {
    const p = new PlayerState();
    p.yaw = 0;
    const aiming = new PlayerAiming(controller([at('ignored', 20, 5)]));
    for (let i = 0; i < 240; i++) aiming.update(p, input(true, 0, 1), DT);
    expect(Math.abs(shortestAngle(p.yaw, Math.PI))).toBeLessThan(0.001);
  });

  it('caps automatic steering speed and locks after turning onto the target', () => {
    const p = new PlayerState();
    p.x = 0;
    p.z = 0;
    p.yaw = 0;
    const aim = controller([at('target', 30, 5)]);
    const aiming = new PlayerAiming(aim);
    aiming.setMode('auto');
    aiming.update(p, EMPTY_INPUT, DT);
    expect(p.yaw).toBeCloseTo(CFG.turnSpeed * DT, 6);
    for (let i = 0; i < 120; i++) aiming.update(p, EMPTY_INPUT, DT);
    expect(Math.abs(shortestAngle(p.yaw, 30 * DEG))).toBeLessThan(CFG.lockToleranceDeg * DEG);
    expect(aim.phase).toBe('locked');
  });

  it('releases auto lock immediately when switching to manual', () => {
    const p = new PlayerState();
    p.yaw = 0;
    const aim = controller([at('target', 5, 5)]);
    const aiming = new PlayerAiming(aim);
    aiming.setMode('auto');
    aiming.update(p, EMPTY_INPUT, DT);
    expect(aim.target).not.toBeNull();
    aiming.setMode('manual');
    expect(aim.target).toBeNull();
  });
});
