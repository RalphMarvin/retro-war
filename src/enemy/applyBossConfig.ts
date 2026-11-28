import type {BossConfig} from '../mission/MissionDefinition';
import type {EnemyDefinition} from './EnemyDefinition';

/** Returns a copy of `def` with a mission's boss overrides applied. The shared definition is never mutated. */
export function applyBossConfig(def: EnemyDefinition, cfg: BossConfig): EnemyDefinition {
  const out: EnemyDefinition = {...def};
  if (cfg.maxHealth !== undefined) out.maxHealth = cfg.maxHealth;
  if (def.boss) {
    const scale = cfg.damageScale ?? 1;
    out.boss = {
      ...def.boss,
      vulnerableTime: cfg.vulnerableTime ?? def.boss.vulnerableTime,
      patterns: def.boss.patterns.map((p) => ({...p, damage: p.damage * scale})),
    };
  }
  return out;
}
