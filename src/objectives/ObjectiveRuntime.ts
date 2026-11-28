import type {GameEvents} from '../core/GameEvents';
import {type ObjectiveRegistry, defaultObjectiveRegistry} from './ObjectiveRegistry';
import type {ObjectiveContext, ObjectiveDef, ObjectiveState} from './ObjectiveTypes';

/** One live objective. Progress changes only through gameplay events. */
export class ObjectiveRuntime {
  private readonly _state: ObjectiveState;
  private readonly off: () => void;

  constructor(
    readonly def: ObjectiveDef,
    ctx: ObjectiveContext,
    private readonly events: GameEvents,
    registry: ObjectiveRegistry = defaultObjectiveRegistry,
  ) {
    const handler = registry.get(def.type);
    const required = handler.requiredProgress(def, ctx);
    this._state = {
      id: def.id,
      type: def.type,
      description: handler.describe(def, required),
      requiredProgress: required,
      currentProgress: 0,
      // Nothing to do (e.g. an elimination in a room with no enemies).
      completed: required <= 0,
    };
    this.off = handler.subscribe(events, def, (n) => this.advance(n));
  }

  get state(): Readonly<ObjectiveState> {
    return this._state;
  }

  get optional(): boolean {
    return this.def.optional === true;
  }

  private advance(amount: number): void {
    const s = this._state;
    if (s.completed || amount <= 0) return;
    s.currentProgress = Math.min(s.requiredProgress, s.currentProgress + amount);
    this.events.emit('objectiveProgressed', {id: s.id, current: s.currentProgress, required: s.requiredProgress});
    if (s.currentProgress >= s.requiredProgress) {
      s.completed = true;
      this.events.emit('objectiveCompleted', {id: s.id});
    }
  }

  dispose(): void {
    this.off();
  }
}
