import armoury from './layouts/armoury_a.json';
import commandBossArena from './layouts/command_boss_arena_a.json';
import controlRoom from './layouts/control_room_a.json';
import laboratoryB from './layouts/laboratory_b.json';
import outerCompound from './layouts/outer_compound_a.json';
import securityCorridor from './layouts/security_corridor_a.json';
import storageArea from './layouts/storage_area_a.json';
import weaponsRoom from './layouts/weapons_room_a.json';
import command from './layouts/command_center_a.json';
import entrance from './layouts/facility_entrance_a.json';
import lab from './layouts/research_lab_a.json';
import server from './layouts/server_room_a.json';
import {type CompiledRoom, compileLayout} from './compileLayout';
import {type RoomLayoutData, validateLayoutData} from './RoomLayoutData';

export const LAYOUTS: readonly RoomLayoutData[] = [
  entrance,
  lab,
  server,
  command,
  storageArea,
  weaponsRoom,
  securityCorridor,
  controlRoom,
  outerCompound,
  laboratoryB,
  armoury,
  commandBossArena,
] as RoomLayoutData[];

export function hasLayout(id: string): boolean {
  return LAYOUTS.some((l) => l.id === id);
}

export function layoutIds(): string[] {
  return LAYOUTS.map((l) => l.id);
}

export function compileLayoutById(id: string): CompiledRoom {
  const data = LAYOUTS.find((l) => l.id === id);
  if (!data) throw new Error(`Unknown room layout "${id}". Known layouts: ${layoutIds().join(', ')}`);
  return compileLayout(data);
}

export function getLayoutData(id: string): RoomLayoutData | undefined {
  return LAYOUTS.find((l) => l.id === id);
}

LAYOUTS.forEach((l) => {
  const errs = validateLayoutData(l);
  if (errs.length) throw new Error(`Invalid built-in layout:\n - ${errs.join('\n - ')}`);
});
