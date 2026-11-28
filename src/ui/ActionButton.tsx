import {type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, useRef, useState} from 'react';

interface HoldButtonProps {
  label: ReactNode;
  className?: string;
  style?: CSSProperties;
  onPress: () => void;
  onRelease?: () => void;
}

/** Tracks its own pointer so it keeps working while other fingers are on the sticks. */
export function ActionButton({label, className = '', style, onPress, onRelease}: HoldButtonProps) {
  const pointerId = useRef<number | null>(null);
  const [down, setDown] = useState(false);

  const release = (e: ReactPointerEvent) => {
    if (e.pointerId !== pointerId.current) return;
    pointerId.current = null;
    setDown(false);
    onRelease?.();
  };

  return (
    <div
      role="button"
      className={`flex items-center justify-center rounded-full border-2 font-bold select-none touch-none ${
        down ? 'bg-white/40 scale-95' : 'bg-white/15'
      } border-white/50 text-white ${className}`}
      style={style}
      onPointerDown={(e) => {
        if (pointerId.current !== null) return;
        pointerId.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDown(true);
        onPress();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      {label}
    </div>
  );
}
