import type {ReactNode} from 'react';

export type BadgeTone = 'neutral' | 'amber' | 'shield' | 'success' | 'danger';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-white/20 bg-white/5 text-ink-muted',
  amber: 'border-accent/50 bg-accent/15 text-accent-bright',
  shield: 'border-shield/50 bg-shield/15 text-shield',
  success: 'border-success/50 bg-success/15 text-success',
  danger: 'border-danger/50 bg-danger/15 text-danger-bright',
};

export function Badge({tone = 'neutral', className = '', children}: {tone?: BadgeTone; className?: string; children: ReactNode}) {
  return (
    <span
      className={`inline-flex items-center border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.18em] clip-corner-sm ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
