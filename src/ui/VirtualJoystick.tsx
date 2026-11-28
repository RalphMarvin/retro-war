import {GameConfig} from '../core/GameConfig';
import type {InputStore} from '../input/InputState';
import {StickZone} from './StickZone';

export function VirtualJoystick({input, travelScale}: {input: InputStore; travelScale: number}) {
  return (
    <StickZone
      side="left"
      label="Move"
      tint="var(--rw-shield)"
      deadzone={GameConfig.input.moveDeadzone}
      sensitivity={GameConfig.input.moveSensitivity}
      travelScale={travelScale}
      onChange={(v) => input.setMove(v)}
    />
  );
}
