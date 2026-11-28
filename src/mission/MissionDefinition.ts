import type {ObjectiveDef} from '../objectives/ObjectiveTypes';

export interface EnemyGroupDef {
  /** Enemy definition id, e.g. `rifleman`. */
  type: string;
  count: number;
  /** Spawn group declared by the room's layout. */
  spawnGroup: string;
}

/** Boss placement plus optional per-mission tuning of the boss definition (§21). */
export interface BossConfig {
  type: string;
  spawnGroup: string;
  /** Overrides the definition's max health. */
  maxHealth?: number;
  /** Overrides the vulnerability window length, in seconds. */
  vulnerableTime?: number;
  /** Multiplies every pattern's damage. */
  damageScale?: number;
}

export interface RoomDef {
  id: string;
  /** Layout id from the layout catalog. */
  layout: string;
  /** Player spawn point id in the layout; defaults to the layout's player spawn. */
  playerSpawn?: string;
  enemies: EnemyGroupDef[];
  objectives: ObjectiveDef[];
  boss?: BossConfig;
  /** Exit marker id leading to the next room (every room except the last). */
  exit?: string;
  /** Extraction marker id (last room only). */
  extraction?: string;
}

export interface RewardsDef {
  experience: number;
  currency: number;
  /** Ids unlocked on completion (e.g. the next mission). */
  unlocks?: string[];
}

export interface MissionDefinition {
  id: string;
  name: string;
  description: string;
  difficulty: number;
  environment: string;
  startingWeapon: string;
  rooms: RoomDef[];
  rewards: RewardsDef;
}
