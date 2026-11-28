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
      className={`flex items-center justify-center rounded-full border-2 font-display font-bold uppercase tracking-wider select-none touch-none transition-transform duration-100 ${
        down ? 'scale-95 border-accent-bright bg-accent/35 shadow-glow-accent' : 'border-white/35 bg-panel/65'
      } text-ink ${className}`}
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
