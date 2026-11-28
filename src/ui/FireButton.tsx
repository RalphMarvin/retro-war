import type {CSSProperties} from 'react';
import type {InputStore} from '../input/InputState';
import {ActionButton} from './ActionButton';

export function FireButton({input, style}: {input: InputStore; style?: CSSProperties}) {
  return (
    <ActionButton
      label="FIRE"
      className="absolute right-6 bottom-5 h-20 w-20 border-danger/80 bg-danger/25 text-sm shadow-glow-danger"
      style={style}
      onPress={() => input.setFire(true)}
      onRelease={() => input.setFire(false)}
    />
  );
}
