interface StatBarProps {
  label: string;
  value: number;
  max: number;
  segments?: number;
  tone?: 'amber' | 'shield' | 'danger' | 'success';
  critical?: boolean;
  displayValue?: string;
  className?: string;
}

const TONE_FILL = {
  amber: 'bg-accent shadow-[0_0_8px_rgba(245,158,11,0.55)]',
  shield: 'bg-shield shadow-[0_0_8px_rgba(56,189,248,0.55)]',
  danger: 'bg-danger shadow-[0_0_8px_rgba(239,68,68,0.65)]',
  success: 'bg-success shadow-[0_0_8px_rgba(34,197,94,0.55)]',
};

export function StatBar({
  label,
  value,
  max,
  segments = 10,
  tone = 'amber',
  critical = false,
  displayValue,
  className = '',
}: StatBarProps) {
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  const activeSegments = Math.round(ratio * segments);
  const activeTone = critical ? 'danger' : tone;

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted">{label}</span>
        <span
          className={`font-display text-lg font-bold leading-none tabular-nums ${
            critical ? 'animate-ammo-blink text-danger-bright text-glow-danger' : 'text-ink'
          }`}
        >
          {displayValue ?? Math.round(value)}
        </span>
      </div>
      <div className="flex gap-1" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max}>
        {Array.from({length: segments}, (_, i) => {
          const filled = i < activeSegments;
          return (
            <span
              key={i}
              className={`h-2 flex-1 transition-colors duration-150 ${
                filled ? TONE_FILL[activeTone] : 'bg-white/10'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
