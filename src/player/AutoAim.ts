import {GameConfig} from '../core/GameConfig';
const DEG = Math.PI / 180;
const SCORE_EPSILON = 1e-9;

function shortestAngle(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  return ((((to - from + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
}

export interface AutoAimConfig {
  range: number;
  /** Full forward-view cone in degrees. */
  coneDeg: number;
  turnSpeed: number;
  lockToleranceDeg: number;
  retargetDelay: number;
  switchCooldown: number;
  threatWeight: number;
}

export interface AutoAimPlayer {
  x: number;
  z: number;
  yaw: number;
  alive: boolean;
}

export interface AutoAimCandidate {
  id: string;
  x: number;
  z: number;
  alive: boolean;
  attacking?: boolean;
}

export interface AutoAimDeps<T extends AutoAimCandidate> {
  candidates(): readonly T[];
  hasLineOfSight(player: AutoAimPlayer, target: T): boolean;
  isOnScreen(target: T): boolean;
}

export type LockPhase = 'none' | 'acquiring' | 'locked';

function targetAngle(player: AutoAimPlayer, target: AutoAimCandidate): number {
  return Math.atan2(target.x - player.x, target.z - player.z);
}

/** Stateless target ranking. Candidate order cannot affect equal-score results. */
export function getBestTarget<T extends AutoAimCandidate>(
  player: AutoAimPlayer,
  candidates: readonly T[],
  config: AutoAimConfig,
  isEligible: (target: T) => boolean,
): T | null {
  const halfCone = config.coneDeg * DEG * 0.5;
  let best: T | null = null;
  let bestAngle = Infinity;
  let bestDistance = Infinity;

  for (const target of candidates) {
    if (!target.alive) continue;
    const dx = target.x - player.x;
    const dz = target.z - player.z;
    const distance = Math.hypot(dx, dz);
    if (distance === 0 || distance > config.range) continue;
    const angle = Math.abs(shortestAngle(player.yaw, Math.atan2(dx, dz)));
    if (angle > halfCone || !isEligible(target)) continue;

    const weightedAngle = Math.max(0, angle / halfCone - (target.attacking ? config.threatWeight : 0));
    const winsAngle = weightedAngle < bestAngle - SCORE_EPSILON;
    const tiesAngle = Math.abs(weightedAngle - bestAngle) <= SCORE_EPSILON;
    const winsDistance = tiesAngle && distance < bestDistance - SCORE_EPSILON;
    const tiesDistance = tiesAngle && Math.abs(distance - bestDistance) <= SCORE_EPSILON;
    if (winsAngle || winsDistance || (tiesDistance && best !== null && target.id < best.id)) {
      best = target;
      bestAngle = weightedAngle;
      bestDistance = distance;
    }
  }

  return best;
}

export class AutoAimController<T extends AutoAimCandidate> {
  target: T | null = null;
  phase: LockPhase = 'none';
  targetYaw = 0;
  private retargetLeft = 0;

  constructor(
    private readonly deps: AutoAimDeps<T>,
    private readonly config: AutoAimConfig = GameConfig.autoAim,
  ) {}

  update(player: AutoAimPlayer, dt: number): void {
    if (!player.alive) {
      this.reset();
      return;
    }

    if (this.target && !this.isEligible(player, this.target)) {
      this.target = null;
      this.phase = 'none';
      this.retargetLeft = Math.max(this.config.retargetDelay, this.config.switchCooldown);
    }

    if (!this.target) {
      this.retargetLeft = Math.max(0, this.retargetLeft - dt);
      if (this.retargetLeft > 0) return;
      this.target = getBestTarget(player, this.deps.candidates(), this.config, (target) => this.isEligible(player, target));
      if (!this.target) return;
    }

    this.targetYaw = targetAngle(player, this.target);
    const error = Math.abs(shortestAngle(player.yaw, this.targetYaw));
    this.phase = error <= this.config.lockToleranceDeg * DEG ? 'locked' : 'acquiring';
  }

  reset(): void {
    this.target = null;
    this.phase = 'none';
    this.targetYaw = 0;
    this.retargetLeft = 0;
  }

  private isEligible(player: AutoAimPlayer, target: T): boolean {
    if (!target.alive) return false;
    const dx = target.x - player.x;
    const dz = target.z - player.z;
    const distance = Math.hypot(dx, dz);
    if (distance === 0 || distance > this.config.range) return false;
    const halfCone = this.config.coneDeg * DEG * 0.5;
    if (Math.abs(shortestAngle(player.yaw, Math.atan2(dx, dz))) > halfCone) return false;
    return this.deps.isOnScreen(target) && this.deps.hasLineOfSight(player, target);
  }
}
