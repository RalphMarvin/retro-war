import {useState} from 'react';
import {BUTTON_IDS, BUTTON_OFFSET_LIMIT, type AimMode, type ButtonId, SETTING_RANGES, defaultSettings} from '../../save/GameSettings';
import type {SaveService} from '../../save/SaveService';
import {GameButton, Panel, Slider} from '../components';
import {useSave} from '../useSave';

const BUTTON_LABEL: Record<ButtonId, string> = {fire: 'Fire', reload: 'Reload', swap: 'Switch weapon', ability1: 'Ability 1', ability2: 'Ability 2', pause: 'Pause'};
const NUDGE = 0.02;

type SliderKey = keyof typeof SETTING_RANGES;
const SLIDERS: {key: SliderKey; label: string; format: (v: number) => string}[] = [
  {key: 'musicVolume', label: 'Music volume', format: (v) => `${Math.round(v * 100)}%`},
  {key: 'sfxVolume', label: 'Sound effects volume', format: (v) => `${Math.round(v * 100)}%`},
  {key: 'controlSensitivity', label: 'Control sensitivity', format: (v) => `×${v.toFixed(2)}`},
];

const AIM_MODES: {value: AimMode; label: string; description: string}[] = [
  {value: 'auto', label: 'Auto Aim', description: 'Locks and steers toward the best visible target. Fire remains manual.'},
  {value: 'manual', label: 'Manual Aim', description: 'Direct, unassisted aiming with the current controls.'},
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
    <div className="flex flex-col gap-4 text-ink">
      <div className="grid gap-3 sm:grid-cols-2">
        {SLIDERS.map(({key, label, format}) => {
          const r = SETTING_RANGES[key];
          return (
            <Slider
              key={key}
              label={label}
              min={r.min}
              max={r.max}
              step={0.05}
              value={s[key]}
              displayValue={format(s[key])}
              onChange={(val) => save.updateSettings({[key]: val})}
            />
          );
        })}
      </div>

      <Panel className="p-3.5">
        <h3 className="mb-2.5 font-mono text-xs font-bold uppercase tracking-[0.2em] text-accent">Aim Mode</h3>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Aim mode">
          {AIM_MODES.map((mode) => {
            const active = s.aimMode === mode.value;
            return (
              <button
                key={mode.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => save.updateSettings({aimMode: mode.value})}
                className={`border px-3 py-2.5 text-left transition-colors clip-corner-sm ${
                  active ? 'border-accent bg-accent/15 shadow-glow-accent' : 'border-white/15 bg-panel/70 hover:border-white/30'
                }`}
              >
                <span className={`block font-display text-sm font-bold uppercase tracking-wider ${active ? 'text-accent-bright' : 'text-ink'}`}>{mode.label}</span>
                <span className="mt-1 block font-mono text-[10px] leading-relaxed text-ink-muted">{mode.description}</span>
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel className="p-3.5">
        <h3 className="mb-2.5 font-mono text-xs font-bold uppercase tracking-[0.2em] text-accent">HUD Button Calibration</h3>
        <div className="flex flex-wrap gap-1.5">
          {BUTTON_IDS.map((id) => (
            <GameButton
              key={id}
              variant={id === selected ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setSelected(id)}
            >
              {BUTTON_LABEL[id]}
            </GameButton>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-4">
          <div className="grid grid-cols-3 gap-1">
            {[
              ['', null],
              ['▲', [0, -NUDGE]],
              ['', null],
              ['◀', [-NUDGE, 0]],
              ['', null],
              ['▶', [NUDGE, 0]],
              ['', null],
              ['▼', [0, NUDGE]],
              ['', null],
            ].map(([label, delta], i) =>
              delta ? (
                <GameButton
                  key={i}
                  variant="secondary"
                  size="sm"
                  className="h-9 w-9 justify-center px-0"
                  aria-label={`Move ${BUTTON_LABEL[selected]}`}
                  onClick={() => moveButton((delta as number[])[0], (delta as number[])[1])}
                >
                  {label as string}
                </GameButton>
              ) : (
                <span key={i} />
              ),
            )}
          </div>
          <div className="font-mono text-xs text-ink-muted">
            <div className="text-ink">
              {BUTTON_LABEL[selected]}: <span className="text-accent-bright">x {offset.x.toFixed(2)}, y {offset.y.toFixed(2)}</span>
            </div>
            <div className="text-[10px] uppercase tracking-wider opacity-60">limit ±{BUTTON_OFFSET_LIMIT}</div>
            <GameButton
              variant="secondary"
              size="sm"
              className="mt-2"
              onClick={() => save.updateSettings({buttonPositions: {...s.buttonPositions, [selected]: {x: 0, y: 0}}})}
            >
              Reset button
            </GameButton>
          </div>
        </div>
      </Panel>

      <GameButton
        variant="danger"
        size="sm"
        className="self-start"
        onClick={() => save.updateSettings({...defaultSettings(), loadout: s.loadout})}
      >
        Reset all settings
      </GameButton>
    </div>
  );
}
