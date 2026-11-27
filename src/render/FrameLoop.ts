export interface FrameScheduler {
  request(callback: (timeMs: number) => void): number;
  cancel(handle: number): void;
}

const browserScheduler: FrameScheduler = {
  request: (cb) => requestAnimationFrame(cb),
  cancel: (h) => cancelAnimationFrame(h),
};

/** One controlled frame loop with clamped delta time. Starting twice is a no-op. */
export class FrameLoop {
  private started = false;
  private paused = false;
  private handle: number | null = null;
  private lastSec: number | null = null;

  constructor(
    private readonly onFrame: (dt: number) => void,
    private readonly maxDelta = 0.05,
    private readonly scheduler: FrameScheduler = browserScheduler,
  ) {}

  get running(): boolean {
    return this.started && !this.paused;
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.paused = false;
    this.lastSec = null;
    this.schedule();
  }

  pause(): void {
    if (!this.started || this.paused) return;
    this.paused = true;
    this.cancelPending();
  }

  resume(): void {
    if (!this.started || !this.paused) return;
    this.paused = false;
    this.lastSec = null; // avoids a huge delta after backgrounding
    this.schedule();
  }

  stop(): void {
    this.started = false;
    this.paused = false;
    this.cancelPending();
  }

  private schedule(): void {
    if (this.handle !== null) return;
    this.handle = this.scheduler.request(this.tick);
  }

  private cancelPending(): void {
    if (this.handle !== null) {
      this.scheduler.cancel(this.handle);
      this.handle = null;
    }
  }

  private tick = (timeMs: number): void => {
    this.handle = null;
    if (!this.started || this.paused) return;
    const now = timeMs / 1000;
    const dt = this.lastSec === null ? 0 : Math.min(Math.max(now - this.lastSec, 0), this.maxDelta);
    this.lastSec = now;
    try {
      this.onFrame(dt);
    } finally {
      if (this.started && !this.paused) this.schedule();
    }
  };
}
