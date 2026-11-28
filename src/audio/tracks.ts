export type TrackId = 'menu' | 'combat' | 'boss';

/** A one-bar, 16-step loop. Notes are semitone offsets from `root`; null is a rest. */
export interface Track {
  bpm: number;
  /** Hz of the root note. */
  root: number;
  bass: (number | null)[];
  lead: (number | null)[];
  kick: boolean[];
  hat: boolean[];
  bassWave: OscillatorType;
  leadWave: OscillatorType;
  /** 0..1 loudness relative to other tracks. */
  gain: number;
}

const x = true;
const o = false;
const _ = null;

export const TRACKS: Readonly<Record<TrackId, Track>> = {
  menu: {
    bpm: 92,
    root: 110,
    bass: [0, _, _, _, 0, _, _, _, 5, _, _, _, 7, _, _, _],
    lead: [12, _, 15, _, 19, _, 15, _, 17, _, 14, _, 12, _, _, _],
    kick: [x, o, o, o, x, o, o, o, x, o, o, o, x, o, o, o],
    hat: [o, o, x, o, o, o, x, o, o, o, x, o, o, o, x, o],
    bassWave: 'triangle',
    leadWave: 'square',
    gain: 0.6,
  },
  combat: {
    bpm: 132,
    root: 98,
    bass: [0, 0, _, 0, 0, _, 3, _, 0, 0, _, 0, 5, _, 3, _],
    lead: [12, _, _, 15, _, 12, _, _, 17, _, 15, _, 12, _, 10, _],
    kick: [x, o, o, o, x, o, o, o, x, o, o, o, x, o, o, x],
    hat: [o, o, x, o, o, o, x, o, o, o, x, o, o, x, x, o],
    bassWave: 'sawtooth',
    leadWave: 'square',
    gain: 0.7,
  },
  boss: {
    bpm: 152,
    root: 87,
    bass: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 3, 0, 1, 0, 0, 1],
    lead: [12, 13, _, 12, 15, _, 13, _, 12, _, 18, _, 17, _, 13, _],
    kick: [x, o, x, o, x, o, x, o, x, o, x, o, x, o, x, x],
    hat: [x, o, x, x, x, o, x, x, x, o, x, x, x, o, x, x],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    gain: 0.75,
  },
};

export interface StepNotes {
  bass?: number;
  lead?: number;
  kick: boolean;
  hat: boolean;
}

const hz = (root: number, semis: number) => root * 2 ** (semis / 12);

/** What plays on `step` (wraps every 16). Pure, so the loop is testable without audio. */
export function stepNotes(track: Track, step: number): StepNotes {
  const i = ((step % 16) + 16) % 16;
  const b = track.bass[i];
  const l = track.lead[i];
  return {bass: b === null ? undefined : hz(track.root, b), lead: l === null ? undefined : hz(track.root, l), kick: track.kick[i], hat: track.hat[i]};
}

/** Seconds per sixteenth note. */
export const stepSeconds = (track: Track): number => 60 / track.bpm / 4;
