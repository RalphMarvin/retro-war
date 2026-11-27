import {GameConfig} from '../core/GameConfig';
import type {InputStore} from '../input/InputState';
import {StickZone} from './StickZone';

export function VirtualJoystick({input}: {input: InputStore}) {
  return (
    <StickZone
      side="left"
      label="Move"
      tint="#38bdf8"
      deadzone={GameConfig.input.moveDeadzone}
      sensitivity={GameConfig.input.moveSensitivity}
      onChange={(v) => input.setMove(v)}
    />
  );
}
