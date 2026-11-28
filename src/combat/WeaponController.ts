import type {GameEvents} from '../core/GameEvents';
import {type WeaponDefinition, type WeaponUpgrades, NO_UPGRADES, applyUpgrades} from './WeaponDefinition';

export enum WeaponState {
  Idle = 'idle',
  Firing = 'firing',
  Reloading = 'reloading',
  Switching = 'switching',
}

interface Slot {
  base: WeaponDefinition;
  stats: WeaponDefinition;
  magazine: number;
}

type EventSink = Pick<GameEvents, 'emit'>;

/**
 * Pure, time-injected weapon state machine. It knows nothing about aim or hits:
 * `update` reports the weapon that fired this tick and the caller resolves the shot.
 */
export class WeaponController {
  private readonly slots: Slot[];
  private current = 0;
  private _state = WeaponState.Idle;
  /** Seconds left in the current Firing/Reloading/Switching phase. */
  private timer = 0;
  private triggerWasDown = false;

  constructor(
    loadout: readonly WeaponDefinition[],
    private readonly events?: EventSink,
    upgrades: WeaponUpgrades = NO_UPGRADES,
  ) {
    if (loadout.length === 0) throw new Error('WeaponController needs at least one weapon');
    this.slots = loadout.map((base) => {
      const stats = applyUpgrades(base, upgrades);
      return {base, stats, magazine: stats.magazineSize};
    });
  }

  get state(): WeaponState {
    return this._state;
  }

  get weapon(): WeaponDefinition {
    return this.slots[this.current].stats;
  }

  get weaponIndex(): number {
    return this.current;
  }

  get weaponCount(): number {
    return this.slots.length;
  }

  get magazine(): number {
    return this.slots[this.current].magazine;
  }

  nameOf(index: number): string {
    return this.slots[index].stats.displayName;
  }

  magazineOf(index: number): number {
    return this.slots[index].magazine;
  }

  /** 0..1 progress through the current reload/switch; 0 otherwise. */
  get progress(): number {
    const total = this.phaseDuration();
    return total > 0 ? 1 - this.timer / total : 0;
  }

  setUpgrades(upgrades: WeaponUpgrades): void {
    for (const s of this.slots) {
      s.stats = applyUpgrades(s.base, upgrades);
      s.magazine = Math.min(s.magazine, s.stats.magazineSize);
    }
  }

  /** Begins a reload. Returns false if it is pointless or not allowed right now. */
  reload(): boolean {
    const slot = this.slots[this.current];
    if (this._state === WeaponState.Reloading || this._state === WeaponState.Switching) return false;
    if (slot.magazine >= slot.stats.magazineSize) return false;
    this._state = WeaponState.Reloading;
    this.timer = slot.stats.reloadDuration;
    this.events?.emit('weaponReloadStarted', {weaponId: slot.stats.id, duration: slot.stats.reloadDuration});
    if (this.timer <= 0) this.finishPhase();
    return true;
  }

  /** Switches to a loadout index, cancelling any reload in progress. */
  switchTo(index: number): boolean {
    if (index === this.current || index < 0 || index >= this.slots.length) return false;
    if (this._state === WeaponState.Switching) return false;
    const from = this.weapon.id;
    this.current = index;
    this._state = WeaponState.Switching;
    this.timer = this.weapon.switchDuration;
    this.events?.emit('weaponSwitched', {from, to: this.weapon.id});
    if (this.timer <= 0) this.finishPhase();
    return true;
  }

  switchNext(): boolean {
    return this.switchTo((this.current + 1) % this.slots.length);
  }

  /**
   * Advances the state machine. Returns the weapon that fired this tick, or null.
   * Semi-automatic weapons need a fresh trigger press; automatic ones fire while held.
   */
  update(dt: number, triggerDown: boolean): WeaponDefinition | null {
    const pressed = triggerDown && !this.triggerWasDown;
    this.triggerWasDown = triggerDown;

    // Time overshoot is carried into the next shot so fire rate is not quantised to the tick.
    let carry = 0;
    if (this._state !== WeaponState.Idle) {
      this.timer -= dt;
      if (this.timer <= 0) {
        carry = this._state === WeaponState.Firing ? this.timer : 0;
        this.finishPhase();
      }
    }

    const slot = this.slots[this.current];
    if (this._state !== WeaponState.Idle) return null;
    if (!triggerDown || !(slot.stats.automatic || pressed)) return null;

    if (slot.magazine <= 0) {
      this.reload();
      return null;
    }

    slot.magazine--;
    this._state = WeaponState.Firing;
    this.timer = Math.max(0, 1 / slot.stats.fireRate + carry);
    this.events?.emit('weaponFired', {
      weaponId: slot.stats.id,
      magazine: slot.magazine,
      magazineSize: slot.stats.magazineSize,
    });
    return slot.stats;
  }

  private finishPhase(): void {
    const slot = this.slots[this.current];
    if (this._state === WeaponState.Reloading) {
      slot.magazine = slot.stats.magazineSize;
      this.events?.emit('weaponReloaded', {weaponId: slot.stats.id, magazine: slot.magazine});
    }
    this._state = WeaponState.Idle;
    this.timer = 0;
  }

  private phaseDuration(): number {
    const w = this.weapon;
    if (this._state === WeaponState.Reloading) return w.reloadDuration;
    if (this._state === WeaponState.Switching) return w.switchDuration;
    return 0;
  }
}
