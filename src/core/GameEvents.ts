import {EventBus} from './EventBus';
import type {GameState} from './GameState';

export interface ShotRay {
  endX: number;
  endZ: number;
  hit: 'none' | 'wall' | 'actor';
}

// Placeholder event set until the spec's list is confirmed.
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
  aimLockAcquired: {targetId: string};
  aimTargetSwitched: {from: string; to: string};
  /** A fully resolved shot: one entry per ray, used by tracers, impacts and audio. */
  shotResolved: {weaponId: string; originX: number; originZ: number; rays: ShotRay[]};
  damageApplied: {targetId: string; amount: number; health: number; maxHealth: number; critical: boolean; x: number; z: number};
  enemyDefeated: {id: string; enemyType: string; boss?: boolean; x: number; z: number};
  /** A major enemy attack began its wind-up (drives warning sounds). */
  enemyTelegraphStarted: {enemyId: string; enemyType: string; kind: string; x: number; z: number};
  /** An area attack (slam, shockwave) landed or whiffed (drives screen shake and sound). */
  enemyAreaAttack: {enemyId: string; enemyType: string; kind: string; x: number; z: number};
  itemCollected: {id: string; x: number; z: number};
  targetDestroyed: {id: string; x: number; z: number};
  explosion: {x: number; z: number; radius: number};
  roomStateChanged: {roomId: string; from: string; to: string};
  objectiveProgressed: {id: string; current: number; required: number};
  objectiveCompleted: {id: string};
  missionCompleted: {missionId: string};
  missionFailed: {missionId: string};
  abilityActivated: {id: string; duration: number};
  abilityEnded: {id: string};
}

export class GameEvents extends EventBus<GameEventMap> {}
