import {audioLevels, onAudioUnlocked, runningContext} from './AudioHub';
import {TRACKS, type TrackId, stepNotes, stepSeconds} from './tracks';

const LOOKAHEAD = 0.2;
const TICK_MS = 50;
const MASTER = 0.5;

/** Procedural looping music scheduled on the shared AudioContext; level follows `audioLevels.music`. */
export class MusicPlayer {
  private desired: TrackId | null = null;
  private playing: TrackId | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextTime = 0;
  private bus: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  constructor() {
    onAudioUnlocked(() => this.sync());
  }

  get current(): TrackId | null {
    return this.desired;
  }

  /** Switches to `track` (restarting the loop). Starts as soon as audio is unlocked. */
  play(track: TrackId): void {
    if (this.desired === track) return;
    this.desired = track;
    this.sync();
  }

  stop(): void {
    this.desired = null;
    this.sync();
  }

  /** Applies the current music level to the running bus. */
  refreshVolume(): void {
    if (this.bus) this.bus.gain.value = audioLevels.music * MASTER;
  }

  /** Schedules everything due within the lookahead window. Exposed for tests. */
  tick(): void {
    const ctx = runningContext();
    if (!ctx || !this.playing || !this.bus) return;
    const track = TRACKS[this.playing];
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      this.schedule(ctx, this.step, Math.max(this.nextTime, ctx.currentTime));
      this.nextTime += stepSeconds(track);
      this.step++;
    }
  }

  private sync(): void {
    const ctx = runningContext();
    if (!ctx || this.desired === null) {
      this.halt();
      return;
    }
    if (this.playing === this.desired && this.timer) return;
    this.halt();
    this.bus = ctx.createGain();
    this.bus.connect(ctx.destination);
    this.refreshVolume();
    this.playing = this.desired;
    this.step = 0;
    this.nextTime = ctx.currentTime + 0.05;
    this.tick();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  private halt(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.playing = null;
    // Already-scheduled notes are short; fading the bus silences them promptly.
    if (this.bus) {
      const bus = this.bus;
      bus.gain.value = 0;
      setTimeout(() => bus.disconnect(), 400);
    }
    this.bus = null;
  }

  private schedule(ctx: AudioContext, step: number, at: number): void {
    const track = TRACKS[this.playing!];
    const dur = stepSeconds(track);
    const n = stepNotes(track, step);
    if (n.bass !== undefined) this.note(ctx, n.bass, track.bassWave, at, dur * 1.6, 0.3 * track.gain);
    if (n.lead !== undefined) this.note(ctx, n.lead, track.leadWave, at, dur * 1.8, 0.12 * track.gain);
    if (n.kick) this.sweep(ctx, 120, 40, at, 0.14, 0.5 * track.gain);
    if (n.hat) this.hiss(ctx, at, 0.04, 0.12 * track.gain);
  }

  private env(ctx: AudioContext, at: number, dur: number, peak: number): GainNode {
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(this.bus!);
    return g;
  }

  private note(ctx: AudioContext, freq: number, type: OscillatorType, at: number, dur: number, peak: number): void {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    osc.connect(this.env(ctx, at, dur, peak));
    osc.start(at);
    osc.stop(at + dur);
  }

  private sweep(ctx: AudioContext, from: number, to: number, at: number, dur: number, peak: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + dur);
    osc.connect(this.env(ctx, at, dur, peak));
    osc.start(at);
    osc.stop(at + dur);
  }

  private hiss(ctx: AudioContext, at: number, dur: number, peak: number): void {
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.connect(this.env(ctx, at, dur, peak));
    src.start(at);
    src.stop(at + dur);
  }
}

/** The one music player shared by menus and missions. */
export const music = new MusicPlayer();
