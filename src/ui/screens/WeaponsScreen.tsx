import {isWeaponUnlocked, activeLoadoutIds, toggleLoadout} from '../../combat/Loadout';
import {WEAPON_CATALOG} from '../../combat/WeaponCatalog';
import type {SaveService} from '../../save/SaveService';
import {useSave} from '../useSave';
import {MenuLayout, PlayerStats} from './MenuLayout';

export function WeaponsScreen({save, onBack}: {save: SaveService; onBack: () => void}) {
  useSave(save);
  const level = save.progress.level;
  const equipped = activeLoadoutIds(level, save.settings.loadout);
  return (
    <MenuLayout title="Weapons" onBack={onBack} right={<PlayerStats level={level} currency={save.progress.currency} />}>
      <p className="mb-3 text-xs text-white/60">Choose the weapons you carry into a mission. At least one must stay equipped.</p>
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
            <section key={w.id} className={`flex flex-col gap-2 rounded-lg border p-3 ${on ? 'border-emerald-400/60 bg-emerald-500/10' : 'border-white/10 bg-white/5'} ${unlocked ? '' : 'opacity-60'}`}>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">{w.displayName}</h2>
                <span className={`rounded px-2 py-0.5 text-xs font-bold uppercase ${unlocked ? 'bg-emerald-500/30 text-emerald-200' : 'bg-white/10 text-white/50'}`}>
                  {unlocked ? 'Unlocked' : `Level ${w.unlock.type === 'level' ? w.unlock.value : 1}`}
                </span>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 font-mono text-xs">
                {stats.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-white/60">{k}</dt>
                    <dd className="text-right tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
              <button
                className="mt-1 rounded bg-emerald-500 px-3 py-2 text-sm font-bold text-black disabled:bg-white/10 disabled:text-white/40"
                disabled={!unlocked || (on && equipped.length === 1)}
                onClick={() => save.updateSettings({loadout: toggleLoadout(level, save.settings.loadout, w.id)})}
              >
                {!unlocked ? 'Locked' : on ? 'Equipped' : 'Equip'}
              </button>
            </section>
          );
        })}
      </div>
    </MenuLayout>
  );
}
