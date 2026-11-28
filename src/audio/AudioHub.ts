/** Shared WebAudio context and user volume levels for SFX, UI sounds and music. */
export interface AudioLevels {
  /** 0..1, independent of music. */
  sfx: number;
  /** 0..1, independent of SFX. */
  music: number;
}

export const audioLevels: AudioLevels = {sfx: 1, music: 1};

type ContextFactory = () => AudioContext | null;

const browserContext: ContextFactory = () => {
  const Ctor = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext) : undefined;
  return Ctor ? new Ctor() : null;
};

let factory: ContextFactory = browserContext;
let ctx: AudioContext | null = null;
const unlockListeners = new Set<() => void>();

/** Browsers only start audio after a user gesture; call this from one. Returns null without WebAudio. */
export function unlockAudio(): AudioContext | null {
  ctx ??= factory();
  if (!ctx) return null;
  const notify = () => unlockListeners.forEach((l) => l());
  if (ctx.state === 'suspended') void Promise.resolve(ctx.resume()).then(notify);
  else notify();
  return ctx;
}

/** The context only if it exists and is running. */
export function runningContext(): AudioContext | null {
  return ctx && ctx.state === 'running' ? ctx : null;
}

export function onAudioUnlocked(listener: () => void): () => void {
  unlockListeners.add(listener);
  return () => unlockListeners.delete(listener);
}

/** Test hook: replaces the context factory and drops any existing context. */
export function resetAudioForTests(next: ContextFactory = browserContext): void {
  factory = next;
  ctx = null;
  unlockListeners.clear();
  audioLevels.sfx = 1;
  audioLevels.music = 1;
}
