import {GameConfig} from '../core/GameConfig';
import type {InputStore} from '../input/InputState';
import {StickZone} from './StickZone';

export function AimJoystick({input}: {input: InputStore}) {
  return (
    <StickZone
      side="right"
      label="Aim"
      tint="#f97316"
      deadzone={GameConfig.input.aimDeadzone}
      sensitivity={GameConfig.input.aimSensitivity}
      onChange={(v, active) => input.setAim(v, active)}
    />
  );
}
