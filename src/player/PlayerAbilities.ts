import {ABILITY_CONFIG, type AbilityConfig, type AbilityDefinition} from '../abilities/AbilityDefinition';
import type {GameEvents} from '../core/GameEvents';

/** The slice of the player that abilities modify. `PlayerState` satisfies it. */
export interface AbilityTarget {
  damageTakenMultiplier: number;
  detectionMultiplier: number;
  activeAbilityId: string | null;
}

export type AbilitySlotState = 'empty' | 'ready' | 'active' | 'cooldown';

export interface AbilitySlotSnapshot {
  id: string | null;
  name: string;
  state: AbilitySlotState;
  /** Seconds of effect left while active, else cooldown left. */
  remaining: number;
  /** 0..1 of the cooldown still to run (HUD overlay); 0 when ready. */
  cooldownFraction: number;
}

interface Timers {
  active: number;
  cooldown: number;
}

/**
 * Time-injected ability state machine (§8). One ability may be active at a time;
 * each ability has its own cooldown, counted from activation. Unlocks derive from player level.
 */
export class PlayerAbilities {
  private level = 1;
  private readonly timers = new Map<string, Timers>();
  private activeId: string | null = null;

  constructor(
    private readonly target: AbilityTarget,
    private readonly events?: Pick<GameEvents, 'emit'>,
    private readonly config: AbilityConfig = ABILITY_CONFIG,
  ) {}

  setLevel(level: number): void {
    this.level = level;
  }

  get slotCount(): number {
    return this.config.slotUnlockLevels.filter((l) => this.level >= l).length;
  }

  /** Abilities the player can equip, in unlock order, limited to open slots. */
  get equipped(): AbilityDefinition[] {
    return this.config.abilities
      .filter((a) => this.level >= a.unlockLevel)
      .sort((a, b) => a.unlockLevel - b.unlockLevel)
      .slice(0, this.slotCount);
  }

  get activeAbilityId(): string | null {
    return this.activeId;
  }

  /** Cooldown length after the level-9 improvement. */
  cooldownOf(def: AbilityDefinition): number {
    const imp = this.config.improvement;
    return def.cooldown * (this.level >= imp.level ? imp.cooldownMultiplier : 1);
  }

  /** Starts the ability in `slot`. Fails when locked, empty, cooling down, or another ability is active. */
  activate(slot: number): boolean {
    const def = this.equipped[slot];
    if (!def || this.activeId) return false;
    const t = this.timersOf(def.id);
    if (t.cooldown > 0) return false;
    t.active = def.duration;
    t.cooldown = this.cooldownOf(def);
    this.activeId = def.id;
    this.target.activeAbilityId = def.id;
    this.target.detectionMultiplier = def.effect.detectionMultiplier ?? 1;
    this.target.damageTakenMultiplier = def.effect.damageTakenMultiplier ?? 1;
    this.events?.emit('abilityActivated', {id: def.id, duration: def.duration});
    return true;
  }

  update(dt: number): void {
    for (const t of this.timers.values()) t.cooldown = Math.max(0, t.cooldown - dt);
    if (!this.activeId) return;
    const t = this.timersOf(this.activeId);
    t.active = Math.max(0, t.active - dt);
    if (t.active === 0) this.end();
  }

  /** Cancels the active ability (e.g. on death) without touching cooldowns. */
  end(): void {
    const id = this.activeId;
    if (!id) return;
    this.timersOf(id).active = 0;
    this.activeId = null;
    this.target.activeAbilityId = null;
    this.target.detectionMultiplier = 1;
    this.target.damageTakenMultiplier = 1;
    this.events?.emit('abilityEnded', {id});
  }

  slots(): AbilitySlotSnapshot[] {
    const equipped = this.equipped;
    return Array.from({length: this.slotCount}, (_, i) => {
      const def = equipped[i];
      if (!def) return {id: null, name: '', state: 'empty', remaining: 0, cooldownFraction: 0};
      const t = this.timersOf(def.id);
      const active = this.activeId === def.id;
      const total = this.cooldownOf(def);
      return {
        id: def.id,
        name: def.name,
        state: active ? 'active' : t.cooldown > 0 ? 'cooldown' : 'ready',
        remaining: active ? t.active : t.cooldown,
        cooldownFraction: t.cooldown > 0 ? Math.min(1, t.cooldown / total) : 0,
      };
    });
  }

  private timersOf(id: string): Timers {
    let t = this.timers.get(id);
    if (!t) {
      t = {active: 0, cooldown: 0};
      this.timers.set(id, t);
    }
    return t;
  }
}
