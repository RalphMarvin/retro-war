import {type ButtonHTMLAttributes, forwardRef, type ReactNode} from 'react';
import {type UiSoundCue, useUiSoundCue} from './useMenuNavigation';

export type GameButtonVariant = 'primary' | 'secondary' | 'danger';
export type GameButtonSize = 'sm' | 'md' | 'lg';

interface GameButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'prefix'> {
  variant?: GameButtonVariant;
  size?: GameButtonSize;
  /** Optional left-aligned index or tag (e.g. "01") for tactical menus. */
  prefix?: ReactNode;
  /** Optional right-aligned metadata or keybind hint. */
  suffix?: ReactNode;
  /** Sound-ready hook for hover/focus/press cues. */
  onSoundCue?: (cue: UiSoundCue) => void;
}

const VARIANT_CLASSES: Record<GameButtonVariant, string> = {
  primary:
    'bg-accent/90 text-void border-accent-bright shadow-glow-accent hover:bg-accent-bright focus-visible:bg-accent-bright',
  secondary:
    'bg-panel/90 text-ink border-white/20 hover:border-accent/70 hover:bg-elevated hover:shadow-glow-accent focus-visible:border-accent focus-visible:bg-elevated focus-visible:shadow-glow-accent',
  danger:
    'bg-danger/20 text-danger-bright border-danger/60 hover:bg-danger/35 hover:shadow-glow-danger focus-visible:bg-danger/35 focus-visible:shadow-glow-danger',
};

const SIZE_CLASSES: Record<GameButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs tracking-[0.16em]',
  md: 'px-5 py-2.5 text-sm tracking-[0.18em]',
  lg: 'px-6 py-3 text-base tracking-[0.2em]',
};

export const GameButton = forwardRef<HTMLButtonElement, GameButtonProps>(function GameButton(
  {variant = 'secondary', size = 'md', prefix, suffix, onSoundCue, className = '', children, onFocus, onMouseEnter, disabled, ...rest},
  ref,
) {
  const emitCue = useUiSoundCue(onSoundCue);

  return (
    <button
      ref={ref}
      disabled={disabled}
      onMouseEnter={(e) => {
        if (!disabled) emitCue('hover');
        onMouseEnter?.(e);
      }}
      onFocus={(e) => {
        if (!disabled) emitCue('focus');
        onFocus?.(e);
      }}
      className={`group relative flex items-center justify-between gap-3 overflow-hidden border font-display font-bold uppercase transition-all duration-150 clip-corner-sm outline-none focus-visible:ring-1 focus-visible:ring-accent-bright disabled:pointer-events-none disabled:opacity-40 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {/* Sliding highlight bar on hover/focus */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 w-1 origin-left transition-transform duration-150 ${
          variant === 'primary'
            ? 'bg-void/60 scale-y-100'
            : variant === 'danger'
              ? 'bg-danger scale-y-0 group-hover:scale-y-100 group-focus-visible:scale-y-100'
              : 'bg-accent scale-y-0 group-hover:scale-y-100 group-focus-visible:scale-y-100'
        }`}
      />
      <span className="relative z-10 flex items-center gap-2.5 truncate">
        {prefix !== undefined && <span className="font-mono text-[0.7em] opacity-70">{prefix}</span>}
        <span className="truncate">{children}</span>
      </span>
      {suffix !== undefined && <span className="relative z-10 shrink-0 font-mono text-[0.72em] opacity-75">{suffix}</span>}
    </button>
  );
});
