import {useEffect, useReducer} from 'react';
import type {SaveService} from '../save/SaveService';

/** Re-renders the caller whenever the save changes (progress, purchases, settings). */
export function useSave(save: SaveService): SaveService {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => save.subscribe(bump), [save]);
  return save;
}
