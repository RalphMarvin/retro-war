interface PauseMenuProps {
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onExit: () => void;
}

export function PauseMenu({onResume, onRestart, onSettings, onExit}: PauseMenuProps) {
  const items: [string, () => void, boolean?][] = [
    ['Resume', onResume, true],
    ['Restart mission', onRestart],
    ['Settings', onSettings],
    ['Exit to main menu', onExit],
  ];
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/70 text-white">
      <div className="mb-1 font-mono text-2xl font-bold uppercase tracking-widest">Paused</div>
      {items.map(([label, action, primary]) => (
        <button key={label} className={`w-64 rounded-lg px-6 py-2.5 text-lg font-bold ${primary ? 'bg-emerald-500 text-black' : 'bg-white/10'}`} onClick={action}>
          {label}
        </button>
      ))}
    </div>
  );
}
