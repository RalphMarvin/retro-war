import {GameButton, Modal, useMenuNavigation} from '../components';

interface PauseMenuProps {
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onExit: () => void;
}

export function PauseMenu({onResume, onRestart, onSettings, onExit}: PauseMenuProps) {
  const items: {label: string; code: string; action: () => void; variant: 'primary' | 'secondary' | 'danger'}[] = [
    {label: 'Resume', code: '01', action: onResume, variant: 'primary'},
    {label: 'Restart mission', code: '02', action: onRestart, variant: 'secondary'},
    {label: 'Settings', code: '03', action: onSettings, variant: 'secondary'},
    {label: 'Abort to menu', code: '04', action: onExit, variant: 'danger'},
  ];

  const {bindItem} = useMenuNavigation({
    count: items.length,
    onSelect: (i) => items[i]?.action(),
    onBack: onResume,
  });

  return (
    <Modal title="Mission Paused" subtitle="System Standby // Esc to Resume" onClose={onResume}>
      <nav aria-label="Pause menu" className="flex flex-col gap-2">
        {items.map((item, idx) => (
          <GameButton
            key={item.label}
            variant={item.variant}
            size="md"
            prefix={item.code}
            onClick={item.action}
            {...bindItem(idx)}
          >
            {item.label}
          </GameButton>
        ))}
      </nav>
    </Modal>
  );
}
