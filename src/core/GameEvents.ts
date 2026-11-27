import {EventBus} from './EventBus';
import type {GameState} from './GameState';

export interface ShotRay {
  endX: number;
  endZ: number;
  hit: 'none' | 'wall' | 'actor';
}

// Placeholder event set until the spec's §24 list is confirmed.
export interface GameEventMap {
  stateChanged: {from: GameState; to: GameState};
  playerDamaged: {amount: number; health: number};
  playerDied: Record<string, never>;
  triggerEntered: {id: string};
  triggerExited: {id: string};
  weaponFired: {weaponId: string; magazine: number; magazineSize: number};
  weaponReloadStarted: {weaponId: string; duration: number};
  weaponReloaded: {weaponId: string; magazine: number};
  weaponSwitched: {from: string; to: string};
  /** A fully resolved shot: one entry per ray, used by tracers, impacts and audio. */
  shotResolved: {weaponId: string; originX: number; originZ: number; rays: ShotRay[]};
  damageApplied: {targetId: string; amount: number; health: number; maxHealth: number; critical: boolean; x: number; z: number};
  enemyDefeated: {id: string; enemyType: string; x: number; z: number};
}

export class GameEvents extends EventBus<GameEventMap> {}
