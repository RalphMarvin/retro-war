import {audioLevels} from './AudioHub';
import type {Tone} from './SoundCues';

export interface PlayOptions {
  /** Stereo position -1 (left) .. 1 (right). */
  pan?: number;
  /** Extra gain multiplier, e.g. distance falloff. */
  attenuation?: number;
}

let noise: AudioBuffer | null = null;
let noiseOwner: BaseAudioContext | null = null;

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noise && noiseOwner === ctx) return noise;
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noise = buf;
  noiseOwner = ctx;
  return buf;
}

/** Schedules a tone sequence on `ctx`, scaled by the SFX level. */
export function playTones(ctx: AudioContext, tones: readonly Tone[], opts: PlayOptions = {}): void {
  const level = audioLevels.sfx * (opts.attenuation ?? 1);
  if (level <= 0) return;
  for (const t of tones) {
    const start = ctx.currentTime + (t.delay ?? 0);
    const end = start + t.dur;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max((t.gain ?? 0.1) * level, 0.0001), start);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    let out: AudioNode = gain;
    if (opts.pan !== undefined && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, opts.pan));
      gain.connect(panner);
      out = panner;
    }
    out.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = t.type ?? 'square';
    osc.frequency.setValueAtTime(t.freq, start);
    if (t.to) osc.frequency.exponentialRampToValueAtTime(t.to, end);
    osc.connect(gain);
    osc.start(start);
    osc.stop(end);

    if (t.noise) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx);
      src.connect(gain);
      src.start(start);
      src.stop(end);
    }
  }
}
