import { getVisualSettings } from '../hooks/useVisualSettings.ts';

/** Volume after the player's sound settings, or 0 when sound is off. */
export const effectiveVolume = (volume: number): number => {
  const { soundEnabled, soundVolume } = getVisualSettings();
  if (!soundEnabled) return 0;
  return Math.min(1, Math.max(0, volume * (soundVolume / 100)));
};

/** Fire-and-forget sound effect that respects the sound settings. */
export const playSfx = (url: string, volume = 0.5): void => {
  const v = effectiveVolume(volume);
  if (v <= 0) return;
  try {
    const audio = new Audio(url);
    audio.volume = v;
    audio.play().catch(() => {});
  } catch {
    // audio unavailable
  }
};
