import type {CSSProperties} from 'react';
import type {AbilitySlotSnapshot} from '../player/PlayerAbilities';
import {ActionButton} from './ActionButton';

const SHORT: Record<string, string> = {invisibility: 'INV', energyShield: 'SHD'};

interface AbilityButtonProps {
  slot: AbilitySlotSnapshot;
  className?: string;
  style?: CSSProperties;
  onPress: () => void;
}

/** Ability trigger with a cooldown overlay that drains upward and a seconds readout. */
export function AbilityButton({slot, className = '', style, onPress}: AbilityButtonProps) {
  const cooling = slot.state === 'cooldown';
  const active = slot.state === 'active';
  return (
    <div className={className} style={style}>
      <ActionButton
        label={<span className="font-mono text-xs">{slot.id ? (SHORT[slot.id] ?? slot.name.slice(0, 3).toUpperCase()) : '-'}</span>}
        className={`h-full w-full overflow-hidden ${active ? 'border-shield bg-shield/35 shadow-glow-shield' : ''} ${cooling || slot.state === 'empty' ? 'opacity-60' : ''}`}
        onPress={onPress}
      />
      {cooling && (
        <>
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-full bg-black/60"
            style={{height: `${slot.cooldownFraction * 100}%`}}
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-xs font-bold text-white tabular-nums">
            {Math.ceil(slot.remaining)}
          </div>
        </>
      )}
    </div>
  );
}
