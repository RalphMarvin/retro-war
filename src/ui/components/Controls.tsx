interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  displayValue: string;
  onChange: (value: number) => void;
}

export function Slider({label, value, min, max, step = 0.05, displayValue, onChange}: SliderProps) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <label className="flex flex-col gap-1.5 border border-white/10 bg-panel/70 px-3 py-2.5 clip-corner-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs uppercase tracking-[0.15em] text-ink-muted">{label}</span>
        <span className="font-display text-sm font-bold tabular-nums text-accent-bright">{displayValue}</span>
      </div>
      <div className="relative flex h-5 items-center">
        <div className="h-1.5 w-full bg-white/10">
          <div className="h-full bg-accent shadow-[0_0_8px_rgba(245,158,11,0.5)]" style={{width: `${pct}%`}} />
        </div>
        <input
          type="range"
          className="touch-pan-x absolute inset-0 h-full w-full cursor-pointer opacity-0"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </div>
    </label>
  );
}

interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Toggle({label, checked, onChange}: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between gap-3 border border-white/15 bg-panel/80 px-3 py-2 font-mono text-xs uppercase tracking-[0.16em] text-ink transition-colors hover:border-accent/60 focus-visible:border-accent focus-visible:outline-none clip-corner-sm"
    >
      <span>{label}</span>
      <span className={`flex h-4 w-8 items-center border p-0.5 transition-colors ${checked ? 'border-accent bg-accent/25' : 'border-white/25 bg-void'}`}>
        <span className={`h-2.5 w-3 transition-transform ${checked ? 'translate-x-3.5 bg-accent-bright' : 'translate-x-0 bg-ink-muted'}`} />
      </span>
    </button>
  );
}

interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
}

export function Select<T extends string>({label, value, options, onChange}: SelectProps<T>) {
  return (
    <label className="flex flex-col gap-1 border border-white/15 bg-panel/80 px-3 py-2 clip-corner-sm">
      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="bg-transparent font-display text-sm font-bold uppercase tracking-wider text-ink outline-none"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-panel text-ink">
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}
