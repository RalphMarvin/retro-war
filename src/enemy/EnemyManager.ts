import type {Rng} from '../combat/Damage';
import type {CombatService} from '../combat/CombatService';
import type {GameEvents} from '../core/GameEvents';
import type {AABB} from '../world/collisionMath';
import {resolveAttack} from './behaviours/Attack';
import {Enemy} from './Enemy';
import {EnemyAI} from './EnemyAI';
import type {EnemyDefinition} from './EnemyDefinition';
import type {EnemyWorld, PlayerTarget} from './EnemyWorld';

export interface EnemySpawn {
  def: EnemyDefinition;
  x: number;
  z: number;
  boss?: boolean;
}

/** Minimal player surface the manager needs; `PlayerState` satisfies it. */
export interface DamageablePlayer extends PlayerTarget {
  applyDamage(amount: number): number;
  health: number;
}

interface Entry {
  enemy: Enemy;
  ai: EnemyAI;
  /** Whether this wind-up has already raised its telegraph event. */
  warned: boolean;
}

/** Owns every enemy and its AI: spawning, per-step updates, attack resolution and separation. */
export class EnemyManager {
  private entries: Entry[] = [];
  private enemyList: Enemy[] = [];
  private serial = 0;

  constructor(
    private readonly world: EnemyWorld,
    private readonly walls: readonly AABB[],
    private readonly player: DamageablePlayer,
    private readonly events: GameEvents,
    private readonly combat: CombatService,
    private readonly rng: Rng = Math.random,
  ) {}

  get enemies(): readonly Enemy[] {
    return this.enemyList;
  }

  spawn(specs: readonly EnemySpawn[]): void {
    specs.forEach((spec) => {
      const enemy = new Enemy(`${spec.def.id}-${++this.serial}`, spec.def, spec.x, spec.z, !!spec.boss);
      const ai = new EnemyAI(enemy, this.world, {onAttack: (e) => this.attack(e)});
      this.entries.push({enemy, ai, warned: false});
      this.enemyList.push(enemy);
      this.combat.addTarget(enemy);
    });
  }

  /** Removes every enemy (used when a room unloads). Ids are never reused. */
  clear(): void {
    for (const e of this.entries) this.combat.removeTarget(e.enemy.id);
    this.entries = [];
    this.enemyList = [];
  }

  update(dt: number): void {
    for (const e of this.entries) {
      e.ai.update(dt);
      this.announceTelegraph(e);
    }
    this.separate();
  }

  private announceTelegraph(e: Entry): void {
    const s = e.enemy.state;
    const winding = e.enemy.aiState === 'attacking' && s.plan.major;
    if (winding && !e.warned) {
      this.events.emit('enemyTelegraphStarted', {enemyId: e.enemy.id, enemyType: e.enemy.def.id, kind: s.plan.kind, x: e.enemy.x, z: e.enemy.z});
    }
    e.warned = winding;
  }

  private attack(enemy: Enemy): void {
    const kind = enemy.state.plan.kind;
    if (kind === 'slam' || kind === 'shockwave') {
      const s = enemy.state;
      this.events.emit('enemyAreaAttack', {enemyId: enemy.id, enemyType: enemy.def.id, kind, x: kind === 'slam' ? s.targetX : s.x, z: kind === 'slam' ? s.targetZ : s.z});
    }
    const result = resolveAttack(enemy, this.world.getPlayer(), this.walls, this.rng);
    if (result.rays.length > 0) {
      this.events.emit('shotResolved', {weaponId: `enemy-${enemy.def.id}`, originX: enemy.x, originZ: enemy.z, rays: result.rays});
    }
    if (!result.hit) return;
    const wasAlive = this.player.alive;
    const taken = this.player.applyDamage(result.damage);
    if (taken <= 0) return;
    this.events.emit('playerDamaged', {amount: taken, health: this.player.health});
    if (wasAlive && !this.player.alive) this.events.emit('playerDied', {});
  }

  /** Keeps living enemies from stacking on each other or on the player. */
  private separate(): void {
    const live = this.entries.filter((e) => e.enemy.alive).map((e) => e.enemy);
    const p = this.world.getPlayer();
    for (let i = 0; i < live.length; i++) {
      const a = live[i];
      for (let j = i + 1; j < live.length; j++) this.push(a, live[j].state, live[j].radius, 0.5);
      if (p.alive) this.push(a, p, p.radius, 1);
    }
  }

  private push(a: Enemy, other: {x: number; z: number}, otherRadius: number, shareOfPush: number): void {
    const dx = a.x - other.x;
    const dz = a.z - other.z;
    const dist = Math.hypot(dx, dz);
    const min = a.radius + otherRadius;
    if (dist >= min || dist === 0) return;
    const overlap = min - dist;
    const nx = dx / dist;
    const nz = dz / dist;
    const mine = this.world.move({x: a.x, z: a.z}, nx * overlap * shareOfPush, nz * overlap * shareOfPush, a.radius);
    a.state.x = mine.x;
    a.state.z = mine.z;
    if (shareOfPush < 1) {
      other.x -= nx * overlap * (1 - shareOfPush);
      other.z -= nz * overlap * (1 - shareOfPush);
    }
  }
}
