import {describe, expect, it} from 'vitest';
import {InputStore} from '../src/input/InputState';

describe('InputStore fire latch', () => {
  it('reports a tap shorter than one tick exactly once', () => {
    const s = new InputStore();
    s.setFire(true);
    s.setFire(false);
    expect(s.snapshot().fire).toBe(true);
    expect(s.snapshot().fire).toBe(false);
  });

  it('stays true while held', () => {
    const s = new InputStore();
    s.setFire(true);
    expect(s.snapshot().fire).toBe(true);
    expect(s.snapshot().fire).toBe(true);
    s.setFire(false);
    expect(s.snapshot().fire).toBe(false);
  });
});
