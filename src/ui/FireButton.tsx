import type {CSSProperties} from 'react';
import type {InputStore} from '../input/InputState';
import {ActionButton} from './ActionButton';

export function FireButton({input, style}: {input: InputStore; style?: CSSProperties}) {
  return (
    <ActionButton
      label="FIRE"
      className="absolute right-6 bottom-5 h-20 w-20 bg-red-500/30 border-red-400 text-sm"
      style={style}
      onPress={() => input.setFire(true)}
      onRelease={() => input.setFire(false)}
    />
  );
}
