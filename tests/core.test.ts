import {describe, expect, it, vi} from 'vitest';
import {GameClock} from '../src/core/GameClock';
import {EventBus} from '../src/core/EventBus';
import {GameRuntime, UpdatePhase} from '../src/core/GameRuntime';
import {GameState} from '../src/core/GameState';
import {FrameLoop} from '../src/render/FrameLoop';
import {EMPTY_INPUT, InputStore, shapeStick} from '../src/input/InputState';

describe('GameClock', () => {
  it('emits fixed steps and carries the remainder', () => {
    const c = new GameClock(0.1);
    expect(c.advance(0.25)).toBe(2);
    expect(c.alpha).toBeCloseTo(0.5);
    expect(c.advance(0.05)).toBe(1);
    expect(c.elapsed).toBeCloseTo(0.3);
  });

  it('produces nothing while paused', () => {
    const c = new GameClock(0.1);
    c.pause();
    expect(c.advance(1)).toBe(0);
    expect(c.elapsed).toBe(0);
    c.resume();
    expect(c.advance(0.1)).toBe(1);
  });

  it('caps steps and drops the backlog', () => {
    const c = new GameClock(0.1, 3);
    expect(c.advance(5)).toBe(3);
    expect(c.alpha).toBe(0);
  });
});

describe('EventBus', () => {
  it('delivers typed payloads and supports unsubscribe', () => {
    const bus = new EventBus<{hit: {n: number}}>();
    const fn = vi.fn();
    const off = bus.on('hit', fn);
    bus.emit('hit', {n: 1});
    off();
    bus.emit('hit', {n: 2});
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith({n: 1});
  });

  it('allows unsubscribing during dispatch', () => {
    const bus = new EventBus<{e: number}>();
    const calls: string[] = [];
    const offA = bus.on('e', () => {
      calls.push('a');
      offA();
    });
    bus.on('e', () => calls.push('b'));
    bus.emit('e', 1);
    bus.emit('e', 1);
    expect(calls).toEqual(['a', 'b', 'b']);
  });
});

describe('GameRuntime state gating', () => {
  const player = {x: 0, z: 0, yaw: 0, health: 1, maxHealth: 1, armor: 0};

  it('only runs systems in their active state and in phase order', () => {
    const rt = new GameRuntime(() => player);
    const order: string[] = [];
    rt.registerSystem({id: 'b', phase: UpdatePhase.Player, activeIn: [GameState.Playing], fixedUpdate: () => order.push('b')});
    rt.registerSystem({id: 'a', phase: UpdatePhase.Input, activeIn: [GameState.Playing], fixedUpdate: () => order.push('a')});
    rt.registerSystem({id: 'p', phase: UpdatePhase.World, activeIn: [GameState.Paused], fixedUpdate: () => order.push('p')});

    rt.update(1 / 60 + 1e-6); // Boot: clock paused
    expect(order).toEqual([]);

    rt.start();
    rt.update(1 / 60 + 1e-6);
    expect(order).toEqual(['a', 'b']);
  });

  it('stops simulation when paused and resumes after', () => {
    const rt = new GameRuntime(() => player);
    const fixed = vi.fn();
    const frame = vi.fn();
    rt.registerSystem({id: 's', phase: UpdatePhase.Player, activeIn: [GameState.Playing], fixedUpdate: fixed, frameUpdate: frame});
    rt.start();
    rt.pause();
    rt.update(0.5);
    expect(fixed).not.toHaveBeenCalled();
    expect(frame).not.toHaveBeenCalled();
    expect(rt.clock.elapsed).toBe(0);
    rt.resume();
    rt.update(1 / 60 + 1e-6);
    expect(fixed).toHaveBeenCalledTimes(1);
    expect(frame).toHaveBeenCalledTimes(1);
  });

  it('emits stateChanged and returns a frozen snapshot', () => {
    const rt = new GameRuntime(() => player);
    const fn = vi.fn();
    rt.events.on('stateChanged', fn);
    rt.start();
    expect(fn).toHaveBeenCalledWith({from: GameState.Boot, to: GameState.Playing});
    const snap = rt.getSnapshot();
    expect(Object.isFrozen(snap)).toBe(true);
    expect(Object.isFrozen(snap.player)).toBe(true);
  });
});

describe('FrameLoop', () => {
  function fakeScheduler() {
    let next = 1;
    const pending = new Map<number, (t: number) => void>();
    return {
      pending,
      scheduler: {
        request: (cb: (t: number) => void) => {
          pending.set(next, cb);
          return next++;
        },
        cancel: (h: number) => void pending.delete(h),
      },
      flush(t: number) {
        const cbs = [...pending.values()];
        pending.clear();
        cbs.forEach((cb) => cb(t));
      },
    };
  }

  it('clamps delta and never double-schedules', () => {
    const s = fakeScheduler();
    const dts: number[] = [];
    const loop = new FrameLoop((dt) => dts.push(dt), 0.05, s.scheduler);
    loop.start();
    loop.start();
    expect(s.pending.size).toBe(1);
    s.flush(1000);
    s.flush(1010);
    s.flush(3000);
    expect(dts[0]).toBe(0);
    expect(dts[1]).toBeCloseTo(0.01);
    expect(dts[2]).toBe(0.05);
    expect(s.pending.size).toBe(1);
  });

  it('pause/resume avoids a delta spike and duplicate loops', () => {
    const s = fakeScheduler();
    const dts: number[] = [];
    const loop = new FrameLoop((dt) => dts.push(dt), 10, s.scheduler);
    loop.start();
    s.flush(1000);
    loop.pause();
    loop.pause();
    expect(s.pending.size).toBe(0);
    loop.resume();
    loop.resume();
    expect(s.pending.size).toBe(1);
    s.flush(60000);
    expect(dts[1]).toBe(0);
  });

  it('stop halts the loop', () => {
    const s = fakeScheduler();
    const loop = new FrameLoop(() => {}, 0.05, s.scheduler);
    loop.start();
    loop.stop();
    expect(s.pending.size).toBe(0);
    expect(loop.running).toBe(false);
  });
});

describe('input shaping', () => {
  it('applies deadzone and sensitivity', () => {
    expect(shapeStick(0.05, 0, 0.1, 1)).toEqual({x: 0, y: 0});
    expect(shapeStick(1, 0, 0.1, 1).x).toBeCloseTo(1);
    expect(shapeStick(0.55, 0, 0.1, 1).x).toBeCloseTo(0.5);
    expect(shapeStick(1, 0, 0, 2).x).toBe(1);
  });

  it('consumes action edges once per snapshot', () => {
    const store = new InputStore();
    store.pressAction('reload');
    expect(store.snapshot().actions).toEqual(['reload']);
    expect(store.snapshot().actions).toEqual([]);
    expect(EMPTY_INPUT.fire).toBe(false);
  });
});
