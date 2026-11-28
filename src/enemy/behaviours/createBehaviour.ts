import type {EnemyDefinition} from '../EnemyDefinition';
import {BossBehaviour} from './BossBehaviour';
import {DefaultBehaviour, type EnemyBehaviour} from './EnemyBehaviour';
import {HeavyBehaviour} from './HeavyBehaviour';

export function createBehaviour(def: EnemyDefinition): EnemyBehaviour {
  switch (def.behaviour) {
    case 'heavy':
      return HeavyBehaviour;
    case 'boss':
      return BossBehaviour;
    default:
      return DefaultBehaviour;
  }
}
