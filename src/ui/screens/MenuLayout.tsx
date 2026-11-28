import type {ReactNode} from 'react';

interface MenuLayoutProps {
  title: string;
  onBack?: () => void;
  backLabel?: string;
  right?: ReactNode;
  children: ReactNode;
}

/** Shared landscape frame for menu screens: header with back button, scrollable body. */
export function MenuLayout({title, onBack, backLabel = 'Back', right, children}: MenuLayoutProps) {
  return (
    <div className="flex h-full w-full flex-col bg-slate-950 text-white">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-2">
        <div className="flex items-center gap-3">
          {onBack && (
            <button className="rounded bg-white/10 px-3 py-1.5 text-sm font-bold" onClick={onBack}>
              ‹ {backLabel}
            </button>
          )}
          <h1 className="font-mono text-lg font-bold uppercase tracking-widest">{title}</h1>
        </div>
        <div className="font-mono text-xs">{right}</div>
      </header>
      <main className="scrollable min-h-0 flex-1 p-4">{children}</main>
    </div>
  );
}

export function PlayerStats({level, currency}: {level: number; currency: number}) {
  return (
    <span className="flex gap-3">
      <span>Level {level}</span>
      <span className="text-emerald-300">${currency}</span>
    </span>
  );
}
