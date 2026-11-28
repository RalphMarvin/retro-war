import {compileLayoutById} from '../world/LayoutCatalog';
import {MISSION_JSON} from './MissionCatalog';
import type {MissionDefinition} from './MissionDefinition';
import {MissionRuntime, type MissionDeps} from './MissionRuntime';
import {DEFAULT_CATALOGS, type ValidationCatalogs, validateMission} from './validateMission';

export class MissionLoadError extends Error {
  constructor(
    readonly missionId: string,
    readonly issues: string[],
  ) {
    super(`Mission "${missionId}" cannot be loaded:\n - ${issues.join('\n - ')}`);
    this.name = 'MissionLoadError';
  }
}

export interface MissionSource {
  get(id: string): unknown;
}

const jsonSource: MissionSource = {get: (id) => MISSION_JSON[id]};

/** Implements the §21.2 loading flow. Any problem throws a `MissionLoadError` instead of starting a partial mission. */
export class MissionLoader {
  constructor(
    private readonly source: MissionSource = jsonSource,
    private readonly catalogs: ValidationCatalogs = DEFAULT_CATALOGS,
  ) {}

  /** Steps 2–3: find and validate the definition. */
  loadDefinition(missionId: string): MissionDefinition {
    const raw = this.source.get(missionId);
    if (raw === undefined) throw new MissionLoadError(missionId, [`no mission definition with this id (known: ${Object.keys(MISSION_JSON).join(', ')})`]);
    const issues = validateMission(raw, this.catalogs);
    if (issues.length) throw new MissionLoadError(missionId, issues);
    return raw as MissionDefinition;
  }

  /** Steps 1–8: receive the id, load, validate, build layouts, spawn the first room and player, init objectives, start. */
  load(missionId: string, deps: MissionDeps): MissionRuntime {
    const def = this.loadDefinition(missionId);

    // Step 4: every room's layout must compile before anything is shown, so missing assets fail up front.
    const problems: string[] = [];
    def.rooms.forEach((r, i) => {
      try {
        compileLayoutById(r.layout);
      } catch (e) {
        problems.push(`rooms[${i}].layout: ${(e as Error).message}`);
      }
    });
    if (problems.length) throw new MissionLoadError(missionId, problems);

    // Steps 5–8: RoomTransitions loads the first room (enemies, objectives), places the player, then the clock starts.
    const runtime = new MissionRuntime(def, deps);
    try {
      runtime.start();
    } catch (e) {
      runtime.dispose();
      throw new MissionLoadError(missionId, [(e as Error).message]);
    }
    return runtime;
  }
}
