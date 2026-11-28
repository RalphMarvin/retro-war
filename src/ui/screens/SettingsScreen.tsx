import type {SaveService} from '../../save/SaveService';
import {MenuLayout} from './MenuLayout';
import {SettingsPanel} from './SettingsPanel';

export function SettingsScreen({save, onBack}: {save: SaveService; onBack: () => void}) {
  return (
    <MenuLayout title="Settings" onBack={onBack}>
      <SettingsPanel save={save} />
    </MenuLayout>
  );
}
