export interface Tone {
  freq: number;
  /** Frequency at the end of the tone, for sweeps. */
  to?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  noise?: boolean;
  /** Seconds after the cue starts. */
  delay?: number;
}

export type CueName =
  | 'shoot'
  | 'reload'
  | 'reloadDone'
  | 'impact'
  | 'enemyHit'
  | 'enemyDeath'
  | 'bossDeath'
  | 'playerHurt'
  | 'explosion'
  | 'abilityOn'
  | 'abilityOff'
  | 'uiClick'
  | 'pickup'
  | 'objective'
  | 'bossWarning'
  | 'aimLock'
  | 'aimSwitch'
  | 'missionComplete'
  | 'missionFail';

const arpeggio = (freqs: number[], step: number, dur: number, type: OscillatorType, gain: number): Tone[] => freqs.map((freq, i) => ({freq, dur, type, gain, delay: i * step}));

/** Every sound is synthesised from these tone sequences; no audio files, so nothing to license. */
export const CUES: Readonly<Record<CueName, readonly Tone[]>> = {
  shoot: [{freq: 220, to: 60, dur: 0.12, type: 'square', gain: 0.12, noise: true}],
  reload: [
    {freq: 300, to: 180, dur: 0.05, type: 'square', gain: 0.07},
    {freq: 520, to: 340, dur: 0.06, type: 'square', gain: 0.07, delay: 0.14},
  ],
  reloadDone: [{freq: 700, to: 420, dur: 0.07, type: 'square', gain: 0.09}],
  impact: [{freq: 900, to: 300, dur: 0.05, type: 'triangle', gain: 0.05, noise: true}],
  enemyHit: [{freq: 400, to: 200, dur: 0.05, type: 'triangle', gain: 0.08}],
  enemyDeath: [{freq: 160, to: 40, dur: 0.3, type: 'sawtooth', gain: 0.12}],
  bossDeath: [
    {freq: 120, to: 25, dur: 0.9, type: 'sawtooth', gain: 0.2, noise: true},
    ...arpeggio([392, 330, 262], 0.18, 0.3, 'triangle', 0.12).map((t) => ({...t, delay: (t.delay ?? 0) + 0.3})),
  ],
  playerHurt: [{freq: 120, to: 60, dur: 0.18, type: 'sawtooth', gain: 0.14}],
  explosion: [{freq: 100, to: 25, dur: 0.6, type: 'sawtooth', gain: 0.25, noise: true}],
  abilityOn: [{freq: 300, to: 900, dur: 0.3, type: 'sine', gain: 0.12}, {freq: 600, to: 1500, dur: 0.25, type: 'triangle', gain: 0.06, delay: 0.05}],
  abilityOff: [{freq: 800, to: 250, dur: 0.25, type: 'sine', gain: 0.09}],
  uiClick: [{freq: 880, to: 660, dur: 0.06, type: 'square', gain: 0.06}],
  pickup: arpeggio([660, 880, 1320], 0.09, 0.14, 'sine', 0.1),
  objective: arpeggio([523, 659, 784], 0.09, 0.14, 'sine', 0.1),
  bossWarning: [
    {freq: 180, to: 140, dur: 0.35, type: 'sawtooth', gain: 0.1},
    {freq: 180, to: 140, dur: 0.35, type: 'sawtooth', gain: 0.1, delay: 0.45},
  ],
  aimLock: [{freq: 760, to: 980, dur: 0.09, type: 'sine', gain: 0.055}],
  aimSwitch: [{freq: 540, to: 720, dur: 0.07, type: 'square', gain: 0.04}],
  missionComplete: arpeggio([523, 659, 784, 1047, 1319], 0.12, 0.28, 'triangle', 0.13),
  missionFail: arpeggio([392, 349, 311, 233], 0.2, 0.4, 'sawtooth', 0.1),
};

export const CUE_NAMES = Object.keys(CUES) as CueName[];
