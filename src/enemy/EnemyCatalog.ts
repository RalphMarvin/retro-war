import assaultJson from './definitions/assault.json';
import bossJson from './definitions/boss.json';
import heavyJson from './definitions/heavy.json';
import riflemanJson from './definitions/rifleman.json';
import {type EnemyDefinition, validateEnemy} from './EnemyDefinition';

export const RIFLEMAN = riflemanJson as EnemyDefinition;
export const ASSAULT = assaultJson as EnemyDefinition;
export const HEAVY = heavyJson as EnemyDefinition;

export const BOSS = bossJson as EnemyDefinition;

export const ENEMY_CATALOG: readonly EnemyDefinition[] = [RIFLEMAN, ASSAULT, HEAVY, BOSS];
ENEMY_CATALOG.forEach(validateEnemy);

export function getEnemyDef(id: string): EnemyDefinition {
  const d = ENEMY_CATALOG.find((e) => e.id === id);
  if (!d) throw new Error(`Unknown enemy "${id}"`);
  return d;
}
