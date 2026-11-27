import {GameConfig} from '../core/GameConfig';
import type {Vec2} from '../world/collisionMath';
import {shortestAngle} from './PlayerAiming';

export interface AimAssistConfig {
  /** 0 disables assist; 1 pulls fully onto the target at dead centre. */
  strength: number;
  range: number;
  /** Half-angle (degrees) within which a target is acquired and pulled. */
  coneDeg: number;
  /** Wider half-angle (degrees) within which an already locked target is kept. */
  stickyConeDeg: number;
  /** A rival must beat the locked target's score by this much to steal the lock (0..1). */
  switchMargin: number;
  /** Extra preference (0..1) for low-health targets; 0 ignores health. */
  healthPriority?: number;
  /** Stick turning faster than this (rad/s) is a deliberate override. */
  overrideRate: number;
  /** Seconds assist stays off after an override. */
  overrideRecovery: number;
}

export interface AimCandidate {
  id: string;
  x: number;
  z: number;
  alive: boolean;
  /** 0..1 of max; optional, used for the priority weight. */
  healthFraction?: number;
}

export interface AimAssistDeps {
  candidates(): readonly AimCandidate[];
  hasLineOfSight(a: Vec2, b: Vec2): boolean;
}

const DEG = Math.PI / 180;
const ANGLE_WEIGHT = 0.7;

interface Pick {
  id: string;
  delta: number;
  offset: number;
  score: number;
}

/**
 * Nudges the stick-driven aim angle toward a nearby visible enemy. It works on the *raw* stick
 * angle each frame, so it never accumulates drift: releasing or sweeping the stick always wins.
 */
export class AimAssist {
  private lockedId: string | null = null;
  private lastRaw: number | null = null;
  private overrideLeft = 0;

  constructor(
    private readonly deps: AimAssistDeps,
    private readonly config: AimAssistConfig = GameConfig.aimAssist,
  ) {}

  get target(): string | null {
    return this.lockedId;
  }

  /** Call when the aim stick is released so the next push starts fresh. */
  reset(): void {
    this.lockedId = null;
    this.lastRaw = null;
    this.overrideLeft = 0;
  }

  /** Returns the assisted aim angle for the player at `origin`; equals `rawAngle` when assist is off. */
  apply(origin: Vec2, rawAngle: number, dt: number): number {
    const c = this.config;
    if (c.strength <= 0) {
      this.reset();
      return rawAngle;
    }

    const turnRate = this.lastRaw === null || dt <= 0 ? 0 : Math.abs(shortestAngle(this.lastRaw, rawAngle)) / dt;
    this.lastRaw = rawAngle;
    if (turnRate > c.overrideRate) {
      this.overrideLeft = c.overrideRecovery;
      this.lockedId = null;
    }
    if (this.overrideLeft > 0) {
      this.overrideLeft -= dt;
      return rawAngle;
    }

    const pick = this.select(origin, rawAngle);
    this.lockedId = pick?.id ?? null;
    if (!pick) return rawAngle;

    const cone = c.coneDeg * DEG;
    const falloff = Math.max(0, 1 - (pick.offset / cone) ** 2);
    return rawAngle + pick.delta * Math.min(c.strength, 1) * falloff;
  }

  private select(origin: Vec2, rawAngle: number): Pick | null {
    const c = this.config;
    const cone = c.coneDeg * DEG;
    const sticky = Math.max(c.stickyConeDeg, c.coneDeg) * DEG;

    let best: Pick | null = null;
    let locked: Pick | null = null;

    for (const t of this.deps.candidates()) {
      if (!t.alive) continue;
      const dx = t.x - origin.x;
      const dz = t.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist === 0 || dist > c.range) continue;

      const delta = shortestAngle(rawAngle, Math.atan2(dx, dz));
      const offset = Math.abs(delta);
      const isLocked = t.id === this.lockedId;
      if (offset > (isLocked ? sticky : cone)) continue;
      if (!this.deps.hasLineOfSight(origin, {x: t.x, z: t.z})) continue;

      const base = ANGLE_WEIGHT * (offset / sticky) + (1 - ANGLE_WEIGHT) * (dist / c.range);
      const score = base + (c.healthPriority ?? 0) * (t.healthFraction ?? 1);
      const entry = {id: t.id, delta, offset, score};
      if (isLocked) locked = entry;
      if (!best || score < best.score) best = entry;
    }

    if (locked && best && best.id !== locked.id && best.score >= locked.score - c.switchMargin) return locked;
    return best;
  }
}
