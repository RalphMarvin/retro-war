import type {GameEvents} from '../core/GameEvents';
import type {ObjectiveRegistry} from './ObjectiveRegistry';
import {ObjectiveRuntime} from './ObjectiveRuntime';
import type {ObjectiveContext, ObjectiveDef, ObjectiveState} from './ObjectiveTypes';

/** The objectives of one room. */
export class ObjectiveSet {
  private readonly runtimes: ObjectiveRuntime[];

  constructor(defs: readonly ObjectiveDef[], ctx: ObjectiveContext, events: GameEvents, registry?: ObjectiveRegistry) {
    this.runtimes = defs.map((d) => new ObjectiveRuntime(d, ctx, events, registry));
  }

  get states(): readonly Readonly<ObjectiveState>[] {
    return this.runtimes.map((r) => r.state);
  }

  /** True when every non-optional objective is complete (vacuously true with none). */
  get requiredComplete(): boolean {
    return this.runtimes.every((r) => r.optional || r.state.completed);
  }

  dispose(): void {
    this.runtimes.forEach((r) => r.dispose());
  }
}
