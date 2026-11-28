import blackout from './missions/operation_blackout.json';
import finalStrike from './missions/operation_final_strike.json';
import ironGate from './missions/operation_iron_gate.json';
import slice from './missions/vertical_slice.json';

/** Raw JSON; validated by `MissionLoader` before use. */
export const MISSION_JSON: Readonly<Record<string, unknown>> = {
  [blackout.id]: blackout,
  [ironGate.id]: ironGate,
  [finalStrike.id]: finalStrike,
  [slice.id]: slice,
};

export const DEFAULT_MISSION_ID = 'vertical_slice';

export function missionIds(): string[] {
  return Object.keys(MISSION_JSON);
}
