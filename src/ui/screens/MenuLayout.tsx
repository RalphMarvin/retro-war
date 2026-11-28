import {useEffect, type ReactNode} from 'react';
import {GameButton} from '../components';

interface MenuLayoutProps {
  title: string;
  onBack?: () => void;
  backLabel?: string;
  right?: ReactNode;
  children: ReactNode;
}

/** Shared landscape frame for menu screens: tactical header with back button, scrollable body. */
export function MenuLayout({title, onBack, backLabel = 'Back', right, children}: MenuLayoutProps) {
  useEffect(() => {
    if (!onBack) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-void text-ink">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.1),transparent_55%)]"
      />
      <div aria-hidden="true" className="bg-tactical-grid pointer-events-none absolute inset-0 opacity-45" />
      <div aria-hidden="true" className="bg-scanlines pointer-events-none absolute inset-0 opacity-45" />

      <header className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-b border-white/15 bg-panel/80 px-4 py-2.5 backdrop-blur-xs">
        <div className="flex items-center gap-3">
          {onBack && (
            <GameButton variant="secondary" size="sm" prefix="‹" onClick={onBack}>
              {backLabel}
            </GameButton>
          )}
          <div className="border-l-2 border-accent pl-3">
            <h1 className="font-display text-lg font-bold uppercase tracking-[0.22em] text-ink text-glow-accent">{title}</h1>
          </div>
        </div>
        <div className="font-mono text-xs">{right}</div>
      </header>
      <main className="scrollable relative z-10 min-h-0 flex-1 animate-screen-in p-4">{children}</main>
    </div>
  );
}

export function PlayerStats({level, currency}: {level: number; currency: number}) {
  return (
    <span className="flex items-center gap-3 font-mono text-xs uppercase tracking-wider">
      <span className="text-ink-muted">
        LVL <strong className="text-ink tabular-nums">{level}</strong>
      </span>
      <span className="text-accent-bright tabular-nums">${currency}</span>
    </span>
  );
}
