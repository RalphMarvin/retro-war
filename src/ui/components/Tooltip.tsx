import type {ReactNode} from 'react';

export function Tooltip({text, children}: {text: string; children: ReactNode}) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 -translate-x-1/2 whitespace-nowrap border border-accent/50 bg-void/95 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.15em] text-ink opacity-0 shadow-glow-accent transition-opacity duration-150 clip-corner-sm group-hover:opacity-100 group-focus-within:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}
