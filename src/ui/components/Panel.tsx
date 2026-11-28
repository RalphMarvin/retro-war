import type {HTMLAttributes, ReactNode} from 'react';

interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  accent?: 'none' | 'amber' | 'danger' | 'shield';
  clipped?: boolean;
  children: ReactNode;
}

const ACCENT_BORDER = {
  none: 'border-white/15',
  amber: 'border-accent/55 shadow-glow-accent',
  danger: 'border-danger/55 shadow-glow-danger',
  shield: 'border-shield/55 shadow-glow-shield',
};

export function Panel({accent = 'none', clipped = true, className = '', children, ...rest}: PanelProps) {
  return (
    <div
      className={`border bg-panel/85 backdrop-blur-sm ${clipped ? 'clip-corner' : ''} ${ACCENT_BORDER[accent]} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
