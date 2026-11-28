import type {StickValue} from '../input/InputState';
import {useStick} from './useStick';

interface StickZoneProps {
  side: 'left' | 'right';
  label: string;
  tint: string;
  deadzone: number;
  sensitivity: number;
  travelScale?: number;
  onChange: (value: StickValue, active: boolean) => void;
}

export function StickZone({side, label, tint, deadzone, sensitivity, travelScale, onChange}: StickZoneProps) {
  const {handlers, visual, radius} = useStick({onChange, deadzone, sensitivity, travelScale});
  return (
    <div
      aria-label={label}
      className="absolute top-0 bottom-0 touch-none"
      style={{[side]: 0, width: '50%'}}
      {...handlers}
    >
      {!visual && (
        <div
          className="absolute rounded-full border-2 opacity-30"
          style={{
            [side]: 40,
            bottom: 36,
            width: radius * 2,
            height: radius * 2,
            borderColor: tint,
          }}
        />
      )}
      {visual && (
        <div
          className="absolute rounded-full border-2 pointer-events-none"
          style={{
            left: visual.baseX - radius,
            top: visual.baseY - radius,
            width: radius * 2,
            height: radius * 2,
            borderColor: tint,
            opacity: 0.6,
          }}
        >
          <div
            className="absolute rounded-full"
            style={{
              left: radius - 22 + visual.knobX,
              top: radius - 22 + visual.knobY,
              width: 44,
              height: 44,
              background: tint,
              opacity: 0.85,
            }}
          />
        </div>
      )}
    </div>
  );
}
