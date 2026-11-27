/** Fixed-step simulation clock. A paused clock produces no steps and no elapsed time. */
export class GameClock {
  private accumulator = 0;
  private _elapsed = 0;
  private _paused = false;

  constructor(
    readonly fixedStep: number,
    private readonly maxSteps = 5,
  ) {}

  get elapsed(): number {
    return this._elapsed;
  }

  get paused(): boolean {
    return this._paused;
  }

  /** Interpolation factor (0..1) between the last two fixed steps. */
  get alpha(): number {
    return this.accumulator / this.fixedStep;
  }

  pause(): void {
    this._paused = true;
  }

  resume(): void {
    this._paused = false;
  }

  /** Feeds real frame time; returns how many fixed steps to simulate. */
  advance(frameDt: number): number {
    if (this._paused || frameDt <= 0) return 0;
    this.accumulator += frameDt;
    let steps = Math.floor(this.accumulator / this.fixedStep + 1e-9);
    if (steps > this.maxSteps) {
      steps = this.maxSteps;
      this.accumulator = 0; // drop the backlog instead of spiralling
    } else {
      this.accumulator -= steps * this.fixedStep;
    }
    this._elapsed += steps * this.fixedStep;
    return steps;
  }

  reset(): void {
    this.accumulator = 0;
    this._elapsed = 0;
  }
}
