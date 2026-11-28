import type {GameEvents} from '../core/GameEvents';
import type {ObjectiveContext, ObjectiveDef, ObjectiveType} from './ObjectiveTypes';

export interface ObjectiveHandler {
  requiredProgress(def: ObjectiveDef, ctx: ObjectiveContext): number;
  describe(def: ObjectiveDef, required: number): string;
  /** Listens for the gameplay event(s) that advance this type. Returns an unsubscribe function. */
  subscribe(events: GameEvents, def: ObjectiveDef, advance: (amount: number) => void): () => void;
}

export class ObjectiveRegistry {
  private readonly handlers = new Map<ObjectiveType, ObjectiveHandler>();

  register(type: ObjectiveType, handler: ObjectiveHandler): this {
    this.handlers.set(type, handler);
    return this;
  }

  has(type: string): boolean {
    return this.handlers.has(type as ObjectiveType);
  }

  get(type: ObjectiveType): ObjectiveHandler {
    const h = this.handlers.get(type);
    if (!h) throw new Error(`No objective handler registered for type "${type}"`);
    return h;
  }
}

const quantity = (def: ObjectiveDef) => Math.max(1, def.required ?? 1);

export function createDefaultRegistry(): ObjectiveRegistry {
  return new ObjectiveRegistry()
    .register('eliminate_all_enemies', {
      requiredProgress: (_def, ctx) => ctx.enemyCount,
      describe: (def, n) => def.description ?? `Eliminate all hostiles (${n})`,
      subscribe: (events, def, advance) =>
        events.on('enemyDefeated', (e) => {
          if (!def.target || def.target === e.enemyType) advance(1);
        }),
    })
    .register('collect_item', {
      requiredProgress: quantity,
      describe: (def) => def.description ?? `Collect ${def.target ?? 'item'}`,
      subscribe: (events, def, advance) =>
        events.on('itemCollected', (e) => {
          if (e.id === def.target) advance(1);
        }),
    })
    .register('destroy_target', {
      requiredProgress: quantity,
      describe: (def) => def.description ?? `Destroy ${def.target ?? 'target'}`,
      subscribe: (events, def, advance) =>
        events.on('targetDestroyed', (e) => {
          if (e.id === def.target) advance(1);
        }),
    });
}

export const defaultObjectiveRegistry = createDefaultRegistry();
