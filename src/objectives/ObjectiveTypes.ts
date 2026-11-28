export type ObjectiveType = 'eliminate_all_enemies' | 'collect_item' | 'destroy_target';

export const OBJECTIVE_TYPES: readonly ObjectiveType[] = ['eliminate_all_enemies', 'collect_item', 'destroy_target'];

/** Runtime state (§23). */
export interface ObjectiveState {
  id: string;
  type: ObjectiveType;
  description: string;
  requiredProgress: number;
  currentProgress: number;
  completed: boolean;
}

/** Objective as written in mission JSON. */
export interface ObjectiveDef {
  id: string;
  type: ObjectiveType;
  description?: string;
  /** Item id, target id, or (for eliminations) an optional enemy type filter. */
  target?: string;
  /** Quantity needed for collect/destroy objectives; defaults to 1. */
  required?: number;
  /** Optional objectives never block room completion. */
  optional?: boolean;
}

export interface ObjectiveContext {
  /** Enemies the room spawns; the requirement of an elimination objective. */
  enemyCount: number;
}
