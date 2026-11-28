import saveConfig from './saveConfig.json';

export type ButtonId = 'fire' | 'reload' | 'swap' | 'ability1' | 'ability2' | 'pause';

export const BUTTON_IDS = saveConfig.buttons as readonly ButtonId[];

export interface ButtonOffset {
  x: number;
  y: number;
}

export interface GameSettings {
  /** 0..1, independent of sfxVolume. */
  musicVolume: number;
  /** 0..1, independent of musicVolume. */
  sfxVolume: number;
  controlSensitivity: number;
  aimAssistStrength: number;
  buttonPositions: Record<ButtonId, ButtonOffset>;
  /** Weapon ids the player chose to carry; empty means every unlocked weapon. */
  loadout: string[];
}

export const SETTING_RANGES = {
  musicVolume: saveConfig.settings.musicVolume,
  sfxVolume: saveConfig.settings.sfxVolume,
  controlSensitivity: saveConfig.settings.controlSensitivity,
  aimAssistStrength: saveConfig.settings.aimAssistStrength,
} as const;

export const BUTTON_OFFSET_LIMIT = saveConfig.settings.buttonOffsetLimit;

function defaultButtons(): Record<ButtonId, ButtonOffset> {
  return Object.fromEntries(BUTTON_IDS.map((id) => [id, {x: 0, y: 0}])) as Record<ButtonId, ButtonOffset>;
}

export function defaultSettings(): GameSettings {
  return {
    musicVolume: SETTING_RANGES.musicVolume.default,
    sfxVolume: SETTING_RANGES.sfxVolume.default,
    controlSensitivity: SETTING_RANGES.controlSensitivity.default,
    aimAssistStrength: SETTING_RANGES.aimAssistStrength.default,
    buttonPositions: defaultButtons(),
    loadout: [],
  };
}

function clamp(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, min), max) : fallback;
}

/** Never throws: anything missing, mistyped or out of range falls back to a default or is clamped. */
export function sanitizeSettings(raw: unknown): GameSettings {
  const d = defaultSettings();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  const num = (key: keyof typeof SETTING_RANGES) => clamp(r[key], SETTING_RANGES[key].min, SETTING_RANGES[key].max, SETTING_RANGES[key].default);
  const positions = (r.buttonPositions && typeof r.buttonPositions === 'object' ? r.buttonPositions : {}) as Record<string, Partial<ButtonOffset> | undefined>;
  const buttonPositions = defaultButtons();
  for (const id of BUTTON_IDS) {
    buttonPositions[id] = {
      x: clamp(positions[id]?.x, -BUTTON_OFFSET_LIMIT, BUTTON_OFFSET_LIMIT, 0),
      y: clamp(positions[id]?.y, -BUTTON_OFFSET_LIMIT, BUTTON_OFFSET_LIMIT, 0),
    };
  }
  return {
    musicVolume: num('musicVolume'),
    sfxVolume: num('sfxVolume'),
    controlSensitivity: num('controlSensitivity'),
    aimAssistStrength: num('aimAssistStrength'),
    buttonPositions,
    loadout: Array.isArray(r.loadout) ? [...new Set(r.loadout.filter((s): s is string => typeof s === 'string'))] : [],
  };
}
