import type {CSSProperties} from 'react';
import type {ButtonId, GameSettings} from '../save/GameSettings';

/** Moves a button from its default anchor by the saved offset (fractions of the viewport). */
export function buttonStyle(settings: GameSettings, id: ButtonId): CSSProperties {
  const {x, y} = settings.buttonPositions[id];
  return x === 0 && y === 0 ? {} : {transform: `translate(${x * 100}vw, ${y * 100}vh)`};
}
