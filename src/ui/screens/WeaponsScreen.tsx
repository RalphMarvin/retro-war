import {isWeaponUnlocked, activeLoadoutIds, toggleLoadout} from '../../combat/Loadout';
import {WEAPON_CATALOG} from '../../combat/WeaponCatalog';
import type {SaveService} from '../../save/SaveService';
import {Badge, GameButton, Panel} from '../components';
import {useSave} from '../useSave';
import {MenuLayout, PlayerStats} from './MenuLayout';

export function WeaponsScreen({save, onBack}: {save: SaveService; onBack: () => void}) {
  useSave(save);
  const level = save.progress.level;
  const equipped = activeLoadoutIds(level, save.settings.loadout);
  return (
    <MenuLayout title="Armory" onBack={onBack} right={<PlayerStats level={level} currency={save.progress.currency} />}>
      <p className="mb-3 font-mono text-xs uppercase tracking-wider text-ink-muted">
        Select active combat loadout. Minimum one weapon required.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {WEAPON_CATALOG.map((w) => {
          const unlocked = isWeaponUnlocked(w, level);
          const on = equipped.includes(w.id);
          const stats: [string, string][] = [
            ['Damage', `${w.baseDamage}${w.projectilesPerShot > 1 ? ` ×${w.projectilesPerShot}` : ''}`],
            ['Fire rate', `${w.fireRate}/s${w.automatic ? ' auto' : ''}`],
            ['Magazine', String(w.magazineSize)],
            ['Reload', `${w.reloadDuration}s`],
            ['Range', String(w.effectiveRange)],
            ['Spread', `${w.spread}°`],
          ];
          return (
            <Panel
              key={w.id}
              accent={on ? 'amber' : 'none'}
              className={`flex flex-col gap-2.5 p-3.5 ${unlocked ? '' : 'opacity-55'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold uppercase tracking-wider text-ink">{w.displayName}</h2>
                <Badge tone={unlocked ? (on ? 'amber' : 'success') : 'neutral'}>
                  {unlocked ? (on ? 'Equipped' : 'Unlocked') : `LVL ${w.unlock.type === 'level' ? w.unlock.value : 1}`}
                </Badge>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-xs">
                {stats.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="uppercase text-ink-muted">{k}</dt>
                    <dd className="text-right tabular-nums text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
              <GameButton
                variant={on ? 'primary' : 'secondary'}
                size="sm"
                className="mt-auto"
                disabled={!unlocked || (on && equipped.length === 1)}
                onClick={() => save.updateSettings({loadout: toggleLoadout(level, save.settings.loadout, w.id)})}
              >
                {!unlocked ? 'Locked' : on ? 'Equipped' : 'Equip'}
              </GameButton>
            </Panel>
          );
        })}
      </div>
    </MenuLayout>
  );
}
