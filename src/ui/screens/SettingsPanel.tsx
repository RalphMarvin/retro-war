import {useState} from 'react';
import {BUTTON_IDS, BUTTON_OFFSET_LIMIT, type ButtonId, SETTING_RANGES, defaultSettings} from '../../save/GameSettings';
import type {SaveService} from '../../save/SaveService';
import {useSave} from '../useSave';

const BUTTON_LABEL: Record<ButtonId, string> = {fire: 'Fire', reload: 'Reload', swap: 'Switch weapon', ability1: 'Ability 1', ability2: 'Ability 2', pause: 'Pause'};
const NUDGE = 0.02;

type SliderKey = keyof typeof SETTING_RANGES;
const SLIDERS: {key: SliderKey; label: string; format: (v: number) => string}[] = [
  {key: 'musicVolume', label: 'Music volume', format: (v) => `${Math.round(v * 100)}%`},
  {key: 'sfxVolume', label: 'Sound effects volume', format: (v) => `${Math.round(v * 100)}%`},
  {key: 'controlSensitivity', label: 'Control sensitivity', format: (v) => `×${v.toFixed(2)}`},
  {key: 'aimAssistStrength', label: 'Aim assist strength', format: (v) => (v === 0 ? 'Off' : `${Math.round(v * 100)}%`)},
];

/** Every change is saved immediately. Used by the Settings screen and the in-game pause menu. */
export function SettingsPanel({save}: {save: SaveService}) {
  useSave(save);
  const s = save.settings;
  const [selected, setSelected] = useState<ButtonId>('fire');
  const offset = s.buttonPositions[selected];

  const moveButton = (dx: number, dy: number) =>
    save.updateSettings({buttonPositions: {...s.buttonPositions, [selected]: {x: offset.x + dx, y: offset.y + dy}}});

  return (
    <div className="flex flex-col gap-4 text-white">
      <div className="grid gap-3 sm:grid-cols-2">
        {SLIDERS.map(({key, label, format}) => {
          const r = SETTING_RANGES[key];
          return (
            <label key={key} className="flex flex-col gap-1 text-sm">
              <span className="flex justify-between">
                <span>{label}</span>
                <span className="font-mono tabular-nums text-white/70">{format(s[key])}</span>
              </span>
              <input
                type="range"
                className="touch-pan-x"
                min={r.min}
                max={r.max}
                step={0.05}
                value={s[key]}
                onChange={(e) => save.updateSettings({[key]: Number(e.target.value)})}
              />
            </label>
          );
        })}
      </div>

      <section className="rounded-lg border border-white/10 p-3">
        <h3 className="mb-2 text-sm font-bold uppercase tracking-wider">Button layout</h3>
        <div className="flex flex-wrap gap-1.5">
          {BUTTON_IDS.map((id) => (
            <button key={id} className={`rounded px-2 py-1 text-xs font-bold ${id === selected ? 'bg-emerald-500 text-black' : 'bg-white/10'}`} onClick={() => setSelected(id)}>
              {BUTTON_LABEL[id]}
            </button>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-4">
          <div className="grid grid-cols-3 gap-1">
            {[
              ['', null, ''],
              ['▲', [0, -NUDGE], ''],
              ['', null, ''],
              ['◀', [-NUDGE, 0], ''],
              ['', null, ''],
              ['▶', [NUDGE, 0], ''],
              ['', null, ''],
              ['▼', [0, NUDGE], ''],
              ['', null, ''],
            ].map(([label, delta], i) =>
              delta ? (
                <button key={i} className="h-9 w-9 rounded bg-white/10 font-bold" aria-label={`Move ${BUTTON_LABEL[selected]}`} onClick={() => moveButton((delta as number[])[0], (delta as number[])[1])}>
                  {label as string}
                </button>
              ) : (
                <span key={i} />
              ),
            )}
          </div>
          <div className="font-mono text-xs text-white/70">
            <div>
              {BUTTON_LABEL[selected]}: x {offset.x.toFixed(2)}, y {offset.y.toFixed(2)}
            </div>
            <div className="text-white/40">limit ±{BUTTON_OFFSET_LIMIT}</div>
            <button
              className="mt-2 rounded bg-white/10 px-2 py-1 font-bold text-white"
              onClick={() => save.updateSettings({buttonPositions: {...s.buttonPositions, [selected]: {x: 0, y: 0}}})}
            >
              Reset button
            </button>
          </div>
        </div>
      </section>

      <button className="self-start rounded bg-white/10 px-3 py-2 text-sm font-bold" onClick={() => save.updateSettings({...defaultSettings(), loadout: s.loadout})}>
        Reset all settings
      </button>
    </div>
  );
}
