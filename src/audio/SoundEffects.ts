import type {GameEvents} from '../core/GameEvents';

interface Tone {
  freq: number;
  to?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  noise?: boolean;
}

/** Tiny synthesised effects driven by game events; no audio files. Silently does nothing without WebAudio. */
export class SoundEffects {
  private ctx: AudioContext | null = null;
  private readonly offs: (() => void)[] = [];
  private noiseBuffer: AudioBuffer | null = null;
  private lastShot = 0;
  /** 0..1 master level for all effects, independent of music. */
  volume = 1;

  constructor(events: GameEvents) {
    this.offs.push(
      events.on('weaponFired', () => this.play({freq: 220, to: 60, dur: 0.12, type: 'square', gain: 0.12, noise: true})),
      events.on('damageApplied', () => this.play({freq: 400, to: 200, dur: 0.05, type: 'triangle', gain: 0.08})),
      events.on('enemyDefeated', () => this.play({freq: 160, to: 40, dur: 0.3, type: 'sawtooth', gain: 0.12})),
      events.on('playerDamaged', () => this.play({freq: 120, to: 60, dur: 0.18, type: 'sawtooth', gain: 0.14})),
      events.on('itemCollected', () => this.chime([660, 880, 1320])),
      events.on('objectiveCompleted', () => this.chime([523, 659, 784])),
      events.on('explosion', () => this.play({freq: 100, to: 25, dur: 0.6, type: 'sawtooth', gain: 0.25, noise: true})),
      events.on('missionCompleted', () => this.chime([523, 659, 784, 1047])),
    );
  }

  /** Browsers only start audio after a user gesture; call this from one. */
  unlock(): void {
    const Ctor = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext) : undefined;
    if (!Ctor) return;
    this.ctx ??= new Ctor();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private chime(freqs: number[]): void {
    freqs.forEach((f, i) => setTimeout(() => this.play({freq: f, dur: 0.14, type: 'sine', gain: 0.1}), i * 90));
  }

  private play(t: Tone): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.volume <= 0) return;
    const now = ctx.currentTime;
    if (t.dur < 0.15 && now - this.lastShot < 0.02) return;
    this.lastShot = now;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max((t.gain ?? 0.1) * this.volume, 0.0001), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + t.dur);
    gain.connect(ctx.destination);
    const osc = ctx.createOscillator();
    osc.type = t.type ?? 'square';
    osc.frequency.setValueAtTime(t.freq, now);
    if (t.to) osc.frequency.exponentialRampToValueAtTime(t.to, now + t.dur);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + t.dur);
    if (t.noise) {
      this.noiseBuffer ??= this.makeNoise(ctx);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.connect(gain);
      src.start(now);
      src.stop(now + t.dur);
    }
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  dispose(): void {
    this.offs.forEach((o) => o());
    this.offs.length = 0;
    void this.ctx?.close();
    this.ctx = null;
  }
}
