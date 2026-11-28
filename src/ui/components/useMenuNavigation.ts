import {useEffect, useRef, useState} from 'react';

export type UiSoundCue = 'hover' | 'focus' | 'confirm' | 'back';

/** Sound-ready hook for future hover/focus audio cues (no-op until wired to AudioHub). */
export function useUiSoundCue(onCue?: (cue: UiSoundCue) => void) {
  return (cue: UiSoundCue) => {
    onCue?.(cue);
  };
}

interface MenuNavigationOptions {
  count: number;
  active?: boolean;
  initialIndex?: number;
  onSelect?: (index: number) => void;
  onBack?: () => void;
}

/**
 * Keyboard (Arrow/WASD + Enter + Esc) and Gamepad (D-pad/Stick + A/B) navigation
 * for vertical or linear menu lists.
 */
export function useMenuNavigation({count, active = true, initialIndex = 0, onSelect, onBack}: MenuNavigationOptions) {
  const [focusedIndex, setFocusedIndex] = useState(initialIndex);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const lastPadAction = useRef(0);

  useEffect(() => {
    if (!active || count <= 0) return;

    const move = (delta: number) => {
      setFocusedIndex((prev) => {
        const next = (prev + delta + count) % count;
        itemRefs.current[next]?.focus();
        return next;
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        move(1);
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        move(-1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        const activeEl = document.activeElement;
        if (activeEl && itemRefs.current.includes(activeEl as HTMLElement)) {
          return;
        }
        e.preventDefault();
        onSelect?.(focusedIndex);
      } else if (e.key === 'Escape') {
        if (onBack) {
          e.preventDefault();
          onBack();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);

    // Lightweight gamepad polling for menu navigation when a controller is connected.
    let raf = 0;
    const pollGamepad = (now: number) => {
      const pads = navigator.getGamepads?.();
      const pad = pads?.[0];
      if (pad && now - lastPadAction.current > 180) {
        const axisY = pad.axes[1] ?? 0;
        const up = pad.buttons[12]?.pressed || axisY < -0.55;
        const down = pad.buttons[13]?.pressed || axisY > 0.55;
        const confirm = pad.buttons[0]?.pressed;
        const back = pad.buttons[1]?.pressed;
        if (up) {
          lastPadAction.current = now;
          move(-1);
        } else if (down) {
          lastPadAction.current = now;
          move(1);
        } else if (confirm) {
          lastPadAction.current = now;
          onSelect?.(focusedIndex);
        } else if (back && onBack) {
          lastPadAction.current = now;
          onBack();
        }
      }
      raf = requestAnimationFrame(pollGamepad);
    };
    if (typeof navigator !== 'undefined' && 'getGamepads' in navigator) {
      raf = requestAnimationFrame(pollGamepad);
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [active, count, focusedIndex, onSelect, onBack]);

  const bindItem = (index: number) => ({
    ref: (el: HTMLElement | null) => {
      itemRefs.current[index] = el;
    },
    onFocus: () => setFocusedIndex(index),
    onMouseEnter: () => setFocusedIndex(index),
  });

  return {focusedIndex, setFocusedIndex, bindItem};
}
