export type ActionId = 'reload' | 'swap' | 'interact' | 'ability1' | 'ability2';

export interface StickValue {
  x: number;
  /** Positive is "up" on screen. */
  y: number;
}

export interface InputState {
  readonly move: Readonly<StickValue>;
  readonly aim: Readonly<StickValue & {active: boolean}>;
  readonly fire: boolean;
  /** Actions pressed since the previous snapshot. */
  readonly actions: readonly ActionId[];
}

export const EMPTY_INPUT: InputState = Object.freeze({
  move: Object.freeze({x: 0, y: 0}),
  aim: Object.freeze({x: 0, y: 0, active: false}),
  fire: false,
  actions: Object.freeze([]) as readonly ActionId[],
});

/**
 * Turns a normalised raw stick vector (length 0..1) into a shaped output:
 * deadzone is removed and the remaining range is rescaled, then sensitivity applied.
 */
export function shapeStick(rawX: number, rawY: number, deadzone: number, sensitivity: number): StickValue {
  const len = Math.hypot(rawX, rawY);
  if (len <= deadzone || len === 0) return {x: 0, y: 0};
  const clamped = Math.min(len, 1);
  const scaled = Math.min(((clamped - deadzone) / (1 - deadzone)) * sensitivity, 1);
  return {x: (rawX / len) * scaled, y: (rawY / len) * scaled};
}

/** Written by touch UI, read once per tick by the input system. Never touches game state. */
export class InputStore {
  private move: StickValue = {x: 0, y: 0};
  private aim = {x: 0, y: 0, active: false};
  private fire = false;
  /** Latched so a tap shorter than one fixed step still registers a press. */
  private fireLatched = false;
  private pending: ActionId[] = [];

  setMove(v: StickValue): void {
    this.move = {x: v.x, y: v.y};
  }

  setAim(v: StickValue, active: boolean): void {
    this.aim = {x: v.x, y: v.y, active};
  }

  setFire(down: boolean): void {
    this.fire = down;
    if (down) this.fireLatched = true;
  }

  pressAction(id: ActionId): void {
    this.pending.push(id);
  }

  snapshot(): InputState {
    const state: InputState = {
      move: this.move,
      aim: this.aim,
      fire: this.fire || this.fireLatched,
      actions: this.pending,
    };
    this.fireLatched = false;
    this.pending = [];
    return state;
  }

  reset(): void {
    this.move = {x: 0, y: 0};
    this.aim = {x: 0, y: 0, active: false};
    this.fire = false;
    this.fireLatched = false;
    this.pending = [];
  }
}
