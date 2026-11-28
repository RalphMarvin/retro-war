import {type PointerEvent as ReactPointerEvent, useCallback, useRef, useState} from 'react';
import {GameConfig} from '../core/GameConfig';
import {shapeStick, type StickValue} from '../input/InputState';

interface StickHandlers {
  onChange: (value: StickValue, active: boolean) => void;
  deadzone: number;
  sensitivity: number;
  /** >1 shortens the finger travel needed for full deflection; <1 lengthens it. */
  travelScale?: number;
}

/**
 * Floating stick: the base appears where the touch starts. Each stick tracks its own
 * pointerId and captures it, so two sticks and buttons work at the same time.
 */
export function useStick({onChange, deadzone, sensitivity, travelScale = 1}: StickHandlers) {
  const radius = GameConfig.input.stickRadiusPx / travelScale;
  const pointerId = useRef<number | null>(null);
  const origin = useRef({x: 0, y: 0});
  const [visual, setVisual] = useState<{baseX: number; baseY: number; knobX: number; knobY: number} | null>(null);

  const update = useCallback(
    (clientX: number, clientY: number) => {
      const dx = clientX - origin.current.x;
      const dy = clientY - origin.current.y;
      const len = Math.hypot(dx, dy);
      const k = len > radius ? radius / len : 1;
      const kx = dx * k;
      const ky = dy * k;
      setVisual({baseX: origin.current.x, baseY: origin.current.y, knobX: kx, knobY: ky});
      onChange(shapeStick(kx / radius, -ky / radius, deadzone, sensitivity), true);
    },
    [onChange, radius, deadzone, sensitivity],
  );

  const end = useCallback(() => {
    pointerId.current = null;
    setVisual(null);
    onChange({x: 0, y: 0}, false);
  }, [onChange]);

  const handlers = {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (pointerId.current !== null) return;
      pointerId.current = e.pointerId;
      e.currentTarget.setPointerCapture(e.pointerId);
      const rect = e.currentTarget.getBoundingClientRect();
      origin.current = {x: e.clientX - rect.left, y: e.clientY - rect.top};
      update(e.clientX - rect.left, e.clientY - rect.top);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerId !== pointerId.current) return;
      const rect = e.currentTarget.getBoundingClientRect();
      update(e.clientX - rect.left, e.clientY - rect.top);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerId === pointerId.current) end();
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerId === pointerId.current) end();
    },
    onLostPointerCapture: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.pointerId === pointerId.current) end();
    },
  };

  return {handlers, visual, radius};
}
