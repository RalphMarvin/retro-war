import type {GameEvents} from '../core/GameEvents';
import {audioLevels, runningContext, unlockAudio} from './AudioHub';
import {CUES, type CueName} from './SoundCues';
import {playTones} from './tonePlayer';

/** Distance (world units) at which a sound is fully panned and at its quietest. */
const HEARING_RANGE = 24;
const MIN_ATTENUATION = 0.25;
/** Minimum gap between very short cues, so rapid fire doesn't stack into noise. */
const SHORT_CUE_GAP = 0.02;

/** Synthesised effects driven by game events. Silently does nothing without WebAudio. */
export class SoundEffects {
  private readonly offs: (() => void)[] = [];
  private lastShort = -Infinity;
  private listener = {x: 0, z: 0};

  constructor(events: GameEvents) {
    this.offs.push(
      events.on('weaponFired', () => this.cue('shoot')),
      events.on('shotResolved', (e) => {
        if (e.weaponId.startsWith('enemy-')) return this.cue('shoot', e.originX, e.originZ);
        const wall = e.rays.find((r) => r.hit === 'wall');
        if (wall) this.cue('impact', wall.endX, wall.endZ);
      }),
      events.on('damageApplied', (e) => this.cue('enemyHit', e.x, e.z)),
      events.on('enemyDefeated', (e) => this.cue(e.boss ? 'bossDeath' : 'enemyDeath', e.x, e.z)),
      events.on('playerDamaged', () => this.cue('playerHurt')),
      events.on('weaponReloadStarted', () => this.cue('reload')),
      events.on('weaponReloaded', () => this.cue('reloadDone')),
      events.on('aimLockAcquired', () => this.cue('aimLock')),
      events.on('aimTargetSwitched', () => this.cue('aimSwitch')),
      events.on('abilityActivated', () => this.cue('abilityOn')),
      events.on('abilityEnded', () => this.cue('abilityOff')),
      events.on('itemCollected', () => this.cue('pickup')),
      events.on('objectiveCompleted', () => this.cue('objective')),
      events.on('enemyTelegraphStarted', (e) => e.enemyType === 'boss' && this.cue('bossWarning')),
      events.on('enemyAreaAttack', (e) => this.cue('explosion', e.x, e.z)),
      events.on('explosion', (e) => this.cue('explosion', e.x, e.z)),
      events.on('missionCompleted', () => this.cue('missionComplete')),
      events.on('missionFailed', () => this.cue('missionFail')),
    );
  }

  /** 0..1 level for all effects, independent of music. */
  get volume(): number {
    return audioLevels.sfx;
  }

  set volume(v: number) {
    audioLevels.sfx = Math.max(0, Math.min(1, v));
  }

  /** Where the player is, for panning and distance falloff. */
  setListener(x: number, z: number): void {
    this.listener.x = x;
    this.listener.z = z;
  }

  /** Browsers only start audio after a user gesture; call this from one. */
  unlock(): void {
    unlockAudio();
  }

  /** Plays a cue now. With a position, it is panned and attenuated relative to the listener. */
  cue(name: CueName, x?: number, z?: number): void {
    const ctx = runningContext();
    if (!ctx) return;
    const tones = CUES[name];
    if (tones.length === 1 && tones[0].dur < 0.15) {
      if (ctx.currentTime - this.lastShort < SHORT_CUE_GAP) return;
      this.lastShort = ctx.currentTime;
    }
    if (x === undefined || z === undefined) return playTones(ctx, tones);
    const dx = x - this.listener.x;
    const dist = Math.hypot(dx, z - this.listener.z);
    const attenuation = Math.max(MIN_ATTENUATION, 1 - dist / HEARING_RANGE);
    playTones(ctx, tones, {pan: dx / (HEARING_RANGE / 2), attenuation});
  }

  dispose(): void {
    this.offs.forEach((o) => o());
    this.offs.length = 0;
  }
}
