import {useEffect, type ReactNode} from 'react';
import {Panel} from './Panel';

interface ModalProps {
  title: string;
  subtitle?: string;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
}

export function Modal({title, subtitle, onClose, children, className = ''}: ModalProps) {
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-void/80 p-4 backdrop-blur-xs">
      <div className="bg-scanlines pointer-events-none absolute inset-0 opacity-60" />
      <Panel accent="amber" className={`relative z-10 w-full max-w-md animate-panel-in p-5 ${className}`}>
        <div className="mb-4 border-b border-white/15 pb-3">
          {subtitle && <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent">{subtitle}</div>}
          <h2 className="font-display text-2xl font-bold uppercase tracking-[0.2em] text-ink text-glow-accent">{title}</h2>
        </div>
        {children}
      </Panel>
    </div>
  );
}
