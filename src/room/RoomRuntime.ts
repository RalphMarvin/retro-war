import type {CombatService} from '../combat/CombatService';
import type {GameEvents} from '../core/GameEvents';
import {applyBossConfig} from '../enemy/applyBossConfig';
import {getEnemyDef} from '../enemy/EnemyCatalog';
import type {EnemyManager, EnemySpawn} from '../enemy/EnemyManager';
import type {BossConfig, RoomDef} from '../mission/MissionDefinition';
import {ObjectiveSet} from '../objectives/ObjectiveSet';
import type {ObjectiveRegistry} from '../objectives/ObjectiveRegistry';
import {type CompiledRoom} from '../world/compileLayout';
import type {CollisionWorld} from '../world/CollisionWorld';
import {DestructibleTarget} from '../world/DestructibleTarget';
import {compileLayoutById} from '../world/LayoutCatalog';
import {Pickup} from '../world/Pickup';
import type {RoomLayout} from '../world/RoomLayout';
import {NULL_VISUALS, type RoomVisuals} from './RoomVisuals';

export enum RoomState {
  Inactive = 'inactive',
  Loading = 'loading',
  Active = 'active',
  ObjectivesInProgress = 'objectivesInProgress',
  Completed = 'completed',
  Unloading = 'unloading',
}

export interface RoomRuntimeDeps {
  world: CollisionWorld;
  enemies: EnemyManager;
  combat: CombatService;
  events: GameEvents;
  visuals?: RoomVisuals;
  registry?: ObjectiveRegistry;
  resolveLayout?: (id: string) => CompiledRoom;
}

const TARGET_HEALTH = 60;
const EMPTY_LAYOUT: RoomLayout = {bounds: {minX: 0, maxX: 0, minZ: 0, maxZ: 0}, walls: [], obstacles: [], triggers: []};

/**
 * One room at a time: inactive → loading → active → objectives in progress → completed → unloading.
 * Spawn positions, markers and exits all come from the room's layout data.
 */
export class RoomRuntime {
  private _state = RoomState.Inactive;
  private _def: RoomDef | null = null;
  private _compiled: CompiledRoom | null = null;
  private objectives: ObjectiveSet | null = null;
  private cleanups: (() => void)[] = [];
  private doorBarriers = new Map<string, () => void>();
  private pickups = new Map<string, Pickup>();
  private targets = new Map<string, DestructibleTarget>();
  private readonly visuals: RoomVisuals;

  constructor(private readonly deps: RoomRuntimeDeps) {
    this.visuals = deps.visuals ?? NULL_VISUALS;
  }

  get state(): RoomState {
    return this._state;
  }

  get def(): RoomDef | null {
    return this._def;
  }

  get compiled(): CompiledRoom | null {
    return this._compiled;
  }

  get objectiveStates() {
    return this.objectives?.states ?? [];
  }

  get requiredObjectivesComplete(): boolean {
    return this.objectives?.requiredComplete ?? false;
  }

  /** Exit marker id for this room (next-room exit or extraction). */
  get exitMarkerId(): string | undefined {
    return this._def?.exit ?? this._def?.extraction;
  }

  get exitTriggerId(): string | undefined {
    const id = this.exitMarkerId;
    return id ? this._compiled?.exits.find((e) => e.id === id)?.triggerId : undefined;
  }

  get playerSpawn(): {x: number; z: number} {
    const room = this.requireCompiled();
    const id = this._def?.playerSpawn;
    const found = id ? room.data.spawnPoints.find((s) => s.id === id && s.kind === 'player') : room.playerSpawn;
    if (!found) throw new Error(`Room "${this._def?.id}": player spawn "${id}" not found in layout "${room.id}"`);
    return {x: found.x, z: found.z};
  }

  private requireCompiled(): CompiledRoom {
    if (!this._compiled) throw new Error('Room is not loaded');
    return this._compiled;
  }

  private setState(next: RoomState): void {
    const from = this._state;
    if (from === next) return;
    this._state = next;
    this.deps.events.emit('roomStateChanged', {roomId: this._def?.id ?? '', from, to: next});
  }

  load(def: RoomDef): void {
    if (this._state !== RoomState.Inactive) throw new Error(`Cannot load room "${def.id}" while ${this._state}`);
    this._def = def;
    this.setState(RoomState.Loading);
    const {world, events} = this.deps;
    const compiled = (this.deps.resolveLayout ?? compileLayoutById)(def.layout);
    this._compiled = compiled;

    world.load(compiled.layout);
    this.visuals.buildRoom(compiled);

    // Entry doors stay sealed; exit doors lock until the room is complete.
    for (const d of compiled.doors) {
      this.doorBarriers.set(d.id, world.addBlocker(d.barrier));
      this.visuals.setDoorLocked(d.id, true);
    }
    for (const e of compiled.exits) this.visuals.setExitActive(e.id, false);

    for (const obj of def.objectives) {
      if (obj.type === 'eliminate_all_enemies') continue;
      const marker = compiled.objectiveMarkers.find((m) => m.ref === obj.target && m.kind === (obj.type === 'collect_item' ? 'item' : 'target'));
      if (!marker) throw new Error(`Room "${def.id}": objective "${obj.id}" needs a "${obj.target}" marker in layout "${compiled.id}"`);
      if (obj.type === 'collect_item') this.spawnPickup(marker.id, marker.ref, marker.x, marker.z);
      else this.spawnTarget(marker.id, marker.ref, marker.x, marker.z);
    }

    this.cleanups.push(
      events.on('triggerEntered', ({id}) => this.onTrigger(id)),
      events.on('targetDestroyed', ({id}) => this.onTargetDestroyed(id)),
      events.on('objectiveCompleted', () => this.evaluate()),
    );
    this.objectives = new ObjectiveSet(def.objectives, {enemyCount: this.enemyCount(def)}, events, this.deps.registry);
  }

  private enemyCount(def: RoomDef): number {
    return def.enemies.reduce((n, g) => n + g.count, 0) + (def.boss ? 1 : 0);
  }

  private spawnPickup(id: string, itemId: string, x: number, z: number): void {
    const p = new Pickup(id, itemId, x, z);
    this.pickups.set(id, p);
    this.deps.world.addTrigger(p.triggerId, p.area);
    this.visuals.addPickup(p);
  }

  private spawnTarget(id: string, targetId: string, x: number, z: number): void {
    const t = new DestructibleTarget(id, targetId, x, z, TARGET_HEALTH, this.deps.events);
    this.targets.set(id, t);
    this.deps.combat.addTarget(t);
    this.doorBarriers.set(`target:${id}`, this.deps.world.addBlocker(t.collider));
    this.visuals.addTarget(t);
  }

  activate(): void {
    if (this._state !== RoomState.Loading) throw new Error(`Cannot activate a room while ${this._state}`);
    const def = this._def!;
    const compiled = this.requireCompiled();
    this.setState(RoomState.Active);
    this.deps.enemies.spawn(this.spawnList(def, compiled));
    this.deps.enemies.enemies.forEach((e) => this.visuals.addEnemy(e));
    this.setState(RoomState.ObjectivesInProgress);
    this.evaluate();
  }

  private spawnList(def: RoomDef, compiled: CompiledRoom): EnemySpawn[] {
    const used = new Map<string, number>();
    const out: EnemySpawn[] = [];
    const place = (type: string, spawnGroup: string, boss?: BossConfig) => {
      const points = compiled.enemySpawns.get(spawnGroup);
      if (!points?.length) throw new Error(`Room "${def.id}": layout "${compiled.id}" has no spawn group "${spawnGroup}"`);
      const i = used.get(spawnGroup) ?? 0;
      if (i >= points.length) throw new Error(`Room "${def.id}": spawn group "${spawnGroup}" has ${points.length} points, needs more`);
      used.set(spawnGroup, i + 1);
      out.push({def: boss ? applyBossConfig(getEnemyDef(type), boss) : getEnemyDef(type), x: points[i].x, z: points[i].z, boss: !!boss});
    };
    for (const g of def.enemies) for (let n = 0; n < g.count; n++) place(g.type, g.spawnGroup);
    if (def.boss) place(def.boss.type, def.boss.spawnGroup, def.boss);
    return out;
  }

  private onTrigger(id: string): void {
    if (this._state !== RoomState.ObjectivesInProgress && this._state !== RoomState.Completed) return;
    const pickup = [...this.pickups.values()].find((p) => p.triggerId === id);
    if (!pickup || pickup.collected) return;
    pickup.collected = true;
    this.deps.world.removeTrigger(id);
    this.visuals.removePickup(pickup.id);
    this.deps.events.emit('itemCollected', {id: pickup.itemId, x: pickup.x, z: pickup.z});
  }

  private onTargetDestroyed(targetId: string): void {
    for (const [id, t] of this.targets) {
      if (t.targetId !== targetId || !t.destroyed) continue;
      this.doorBarriers.get(`target:${id}`)?.();
      this.doorBarriers.delete(`target:${id}`);
      this.deps.combat.removeTarget(t.id);
      this.visuals.removeTarget(id);
    }
  }

  /** Completes the room once every required objective is done, and opens its exit. */
  private evaluate(): void {
    if (this._state !== RoomState.ObjectivesInProgress || !this.objectives?.requiredComplete) return;
    this.setState(RoomState.Completed);
    const exitId = this.exitMarkerId;
    for (const e of this.requireCompiled().exits) {
      if (e.id !== exitId) continue;
      if (e.doorId) {
        this.doorBarriers.get(e.doorId)?.();
        this.doorBarriers.delete(e.doorId);
        this.visuals.setDoorLocked(e.doorId, false);
      }
      this.visuals.setExitActive(e.id, true);
    }
  }

  /** Releases enemies, colliders, triggers, objectives and visuals of the current room. */
  unload(): void {
    if (this._state === RoomState.Inactive) return;
    this.setState(RoomState.Unloading);
    this.objectives?.dispose();
    this.objectives = null;
    this.cleanups.forEach((c) => c());
    this.cleanups = [];
    this.doorBarriers.forEach((remove) => remove());
    this.doorBarriers.clear();
    this.targets.forEach((t) => this.deps.combat.removeTarget(t.id));
    this.targets.clear();
    this.pickups.clear();
    this.deps.enemies.clear();
    this.deps.world.load(EMPTY_LAYOUT);
    this.visuals.dispose();
    this._compiled = null;
    this.setState(RoomState.Inactive);
    this._def = null;
  }
}
