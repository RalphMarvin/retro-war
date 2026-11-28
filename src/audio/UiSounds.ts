import {runningContext, unlockAudio} from './AudioHub';
import {CUES} from './SoundCues';
import {playTones} from './tonePlayer';

/** Plays a click on any button press (which is also the user gesture that unlocks audio). Returns an uninstall function. */
export function installUiSounds(target: Pick<Document, 'addEventListener' | 'removeEventListener'> = document): () => void {
  const onPress = (e: Event) => {
    unlockAudio();
    const el = e.target as Element | null;
    if (!el?.closest?.('button, [role="button"]')) return;
    const ctx = runningContext();
    if (ctx) playTones(ctx, CUES.uiClick);
  };
  target.addEventListener('pointerdown', onPress, true);
  return () => target.removeEventListener('pointerdown', onPress, true);
}
