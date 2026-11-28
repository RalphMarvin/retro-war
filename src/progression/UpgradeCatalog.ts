import upgradesJson from './upgrades.json';

export type UpgradeAttribute = 'maxHealth' | 'armor' | 'reloadMultiplier' | 'damageMultiplier' | 'magazineMultiplier' | 'accuracy';

/** Static upgrade data (§10.4). `value` is added to the attribute per purchased level. */
export interface UpgradeDefinition {
  id: string;
  name: string;
  description: string;
  cost: number;
  /** Extra cost per level already owned; 0 or omitted for a flat price. */
  costStep?: number;
  requiredLevel: number;
  attribute: UpgradeAttribute;
  value: number;
  maxLevel: number;
}

const ATTRIBUTES: readonly UpgradeAttribute[] = ['maxHealth', 'armor', 'reloadMultiplier', 'damageMultiplier', 'magazineMultiplier', 'accuracy'];

export function validateUpgrades(defs: readonly UpgradeDefinition[]): void {
  const seen = new Set<string>();
  for (const u of defs) {
    const bad = (msg: string): never => {
      throw new Error(`Invalid upgrade "${u.id}": ${msg}`);
    };
    if (!u.id) throw new Error('Upgrade missing id');
    if (seen.has(u.id)) bad('duplicate id');
    seen.add(u.id);
    if (!u.name || !u.description) bad('missing name or description');
    if (!(u.cost >= 0)) bad('cost must be >= 0');
    if (u.costStep !== undefined && !(u.costStep >= 0)) bad('costStep must be >= 0');
    if (!Number.isInteger(u.requiredLevel) || u.requiredLevel < 1) bad('requiredLevel must be a positive integer');
    if (!ATTRIBUTES.includes(u.attribute)) bad(`unknown attribute "${u.attribute}"`);
    if (!(u.value > 0)) bad('value must be > 0');
    if (!Number.isInteger(u.maxLevel) || u.maxLevel < 1) bad('maxLevel must be a positive integer');
  }
}

export const UPGRADE_CATALOG: readonly UpgradeDefinition[] = upgradesJson.upgrades as UpgradeDefinition[];
validateUpgrades(UPGRADE_CATALOG);

export function getUpgrade(id: string, catalog: readonly UpgradeDefinition[] = UPGRADE_CATALOG): UpgradeDefinition | undefined {
  return catalog.find((u) => u.id === id);
}
