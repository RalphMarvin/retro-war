import {GameConfig} from '../core/GameConfig';
import type {InputStore} from '../input/InputState';
import {StickZone} from './StickZone';

export function AimJoystick({input, travelScale}: {input: InputStore; travelScale: number}) {
  return (
    <StickZone
      side="right"
      label="Aim"
      tint="var(--rw-accent)"
      deadzone={GameConfig.input.aimDeadzone}
      sensitivity={GameConfig.input.aimSensitivity}
      travelScale={travelScale}
      onChange={(v, active) => input.setAim(v, active)}
    />
  );
}
