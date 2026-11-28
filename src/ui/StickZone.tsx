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
          className="pointer-events-none absolute flex items-center justify-center rounded-full border border-dashed opacity-35"
          style={{
            [side]: 40,
            bottom: 36,
            width: radius * 2,
            height: radius * 2,
            borderColor: tint,
            backgroundColor: 'rgba(15, 20, 28, 0.25)',
          }}
        >
          <span className="font-mono text-[9px] uppercase tracking-[0.22em]" style={{color: tint}}>
            {label}
          </span>
        </div>
      )}
      {visual && (
        <div
          className="pointer-events-none absolute rounded-full border-2"
          style={{
            left: visual.baseX - radius,
            top: visual.baseY - radius,
            width: radius * 2,
            height: radius * 2,
            borderColor: tint,
            backgroundColor: 'rgba(15, 20, 28, 0.4)',
            boxShadow: `0 0 16px color-mix(in srgb, ${tint} 25%, transparent)`,
          }}
        >
          {/* Cardinal reticle ticks */}
          <span className="absolute left-1/2 top-0 h-2 w-0.5 -translate-x-1/2" style={{backgroundColor: tint}} />
          <span className="absolute left-1/2 bottom-0 h-2 w-0.5 -translate-x-1/2" style={{backgroundColor: tint}} />
          <span className="absolute top-1/2 left-0 h-0.5 w-2 -translate-y-1/2" style={{backgroundColor: tint}} />
          <span className="absolute top-1/2 right-0 h-0.5 w-2 -translate-y-1/2" style={{backgroundColor: tint}} />
          <div
            className="absolute flex items-center justify-center rounded-full border-2 bg-void/80"
            style={{
              left: radius - 22 + visual.knobX,
              top: radius - 22 + visual.knobY,
              width: 44,
              height: 44,
              borderColor: tint,
              boxShadow: `0 0 12px color-mix(in srgb, ${tint} 50%, transparent)`,
            }}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{backgroundColor: tint}} />
          </div>
        </div>
      )}
    </div>
  );
}
