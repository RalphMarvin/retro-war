import type {GameEvents, ShotRay} from '../core/GameEvents';
import type {AABB} from '../world/collisionMath';
import {type Rng, computeDamage, maxShotDistance, rangeFalloff} from './Damage';
import {type ActorCircle, castRay, spreadDirections} from './HitDetection';
import type {WeaponDefinition} from './WeaponDefinition';

/** Anything shots can damage. Implemented by enemies (and later the player). */
export interface Combatant extends ActorCircle {
  health: number;
  maxHealth: number;
  /** Fraction of damage absorbed, 0..1. */
  armor: number;
  readonly alive: boolean;
  applyDamage(amount: number): void;
  /** Enemy type id reported on defeat events (§24). */
  readonly typeId?: string;
  /** Non-enemy targets (e.g. destructible objects) never raise `enemyDefeated`. */
  readonly isObject?: boolean;
  /** Boss kills pay boss XP (§10.2). */
  readonly isBoss?: boolean;
}

export interface ShotRequest {
  weapon: WeaponDefinition;
  originX: number;
  originZ: number;
  aimX: number;
  aimZ: number;
  /** Excluded from hit tests so a shooter never hits itself. */
  shooterId?: string;
}

export interface ShotResult {
  rays: ShotRay[];
  totalDamage: number;
  defeated: string[];
}

/** Resolves shots against walls and combatants and publishes the outcome as events. */
export class CombatService {
  private readonly targets = new Map<string, Combatant>();

  constructor(
    private readonly walls: readonly AABB[],
    private readonly events: GameEvents,
    private readonly rng: Rng = Math.random,
  ) {}

  addTarget(t: Combatant): void {
    this.targets.set(t.id, t);
  }

  removeTarget(id: string): void {
    this.targets.delete(id);
  }

  fire(req: ShotRequest): ShotResult {
    const {weapon, originX, originZ, shooterId} = req;
    const maxDist = maxShotDistance(weapon.effectiveRange);
    const live: Combatant[] = [];
    for (const t of this.targets.values()) if (t.alive && t.id !== shooterId) live.push(t);

    const dirs = spreadDirections(req.aimX, req.aimZ, weapon.projectilesPerShot, weapon.spread, this.rng);
    const rays: ShotRay[] = [];
    const perTarget = new Map<string, {amount: number; critical: boolean; x: number; z: number}>();

    for (const d of dirs) {
      const hit = castRay(originX, originZ, d.x, d.z, maxDist, live, this.walls);
      rays.push({endX: hit.x, endZ: hit.z, hit: hit.kind});
      if (hit.kind !== 'actor' || hit.targetId === undefined) continue;

      const target = this.targets.get(hit.targetId)!;
      const dmg = computeDamage({
        baseDamage: weapon.baseDamage,
        multiplier: rangeFalloff(hit.distance, weapon.effectiveRange),
        crit: weapon.crit,
        armor: target.armor,
        rng: this.rng,
      });
      const acc = perTarget.get(target.id) ?? {amount: 0, critical: false, x: hit.x, z: hit.z};
      acc.amount += dmg.amount;
      acc.critical ||= dmg.critical;
      perTarget.set(target.id, acc);
    }

    let totalDamage = 0;
    const defeated: string[] = [];
    for (const [id, acc] of perTarget) {
      const target = this.targets.get(id)!;
      target.applyDamage(acc.amount);
      totalDamage += acc.amount;
      this.events.emit('damageApplied', {
        targetId: id,
        amount: acc.amount,
        health: target.health,
        maxHealth: target.maxHealth,
        critical: acc.critical,
        x: acc.x,
        z: acc.z,
      });
      if (!target.alive) {
        defeated.push(id);
        if (!target.isObject) this.events.emit('enemyDefeated', {id, enemyType: target.typeId ?? 'unknown', ...(target.isBoss ? {boss: true} : {}), x: target.x, z: target.z});
      }
    }

    this.events.emit('shotResolved', {weaponId: weapon.id, originX, originZ, rays});
    return {rays, totalDamage, defeated};
  }
}
