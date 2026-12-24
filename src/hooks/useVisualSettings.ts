import { useSyncExternalStore } from 'react';

/**
 * Player-facing visual FX settings (CRT overlay, cursor glow).
 * Lives in localStorage only: it is a device preference, not game state.
 */
export interface VisualSettings {
  crtEnabled: boolean;
  /** 0–100, scales scanline/vignette/flicker strength */
  crtIntensity: number;
  /** Animated scanline roll + flicker. Off by default under prefers-reduced-motion. */
  crtAnimated: boolean;
  cursorEnabled: boolean;
  soundEnabled: boolean;
  /** 0–100, master volume for every sound effect */
  soundVolume: number;
  /** Play the minigame in front of actions that have one. Off = plain action. */
  minigamesEnabled: boolean;
  /** Phosphor colour of the whole interface. */
  phosphor: Phosphor;
}

export type Phosphor = 'green' | 'amber';
export const PHOSPHORS: readonly Phosphor[] = ['green', 'amber'];

export const VISUAL_SETTINGS_KEY = 'hangar_visual_settings_v1';

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const getDefaultVisualSettings = (): VisualSettings => {
  const reduced = prefersReducedMotion();
  return {
    crtEnabled: true,
    crtIntensity: reduced ? 50 : 100,
    crtAnimated: !reduced,
    cursorEnabled: !reduced,
    soundEnabled: true,
    soundVolume: 100,
    minigamesEnabled: true,
    phosphor: 'green',
  };
};

const clampIntensity = (n: unknown, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n)
    ? Math.min(100, Math.max(0, Math.round(n)))
    : fallback;

const read = (): VisualSettings => {
  const defaults = getDefaultVisualSettings();
  try {
    const raw = localStorage.getItem(VISUAL_SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<VisualSettings>;
    return {
      crtEnabled: typeof parsed.crtEnabled === 'boolean' ? parsed.crtEnabled : defaults.crtEnabled,
      crtIntensity: clampIntensity(parsed.crtIntensity, defaults.crtIntensity),
      crtAnimated:
        typeof parsed.crtAnimated === 'boolean' ? parsed.crtAnimated : defaults.crtAnimated,
      cursorEnabled:
        typeof parsed.cursorEnabled === 'boolean' ? parsed.cursorEnabled : defaults.cursorEnabled,
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : defaults.soundEnabled,
      soundVolume: clampIntensity(parsed.soundVolume, defaults.soundVolume),
      minigamesEnabled:
        typeof parsed.minigamesEnabled === 'boolean'
          ? parsed.minigamesEnabled
          : defaults.minigamesEnabled,
      phosphor: PHOSPHORS.includes(parsed.phosphor as Phosphor)
        ? (parsed.phosphor as Phosphor)
        : defaults.phosphor,
    };
  } catch {
    return defaults;
  }
};

let current: VisualSettings | null = null;
const listeners = new Set<() => void>();

/** Point every colour ramp at the chosen phosphor (see styles.css). */
const applyPhosphor = (p: Phosphor) => {
  if (typeof document !== 'undefined') document.documentElement.dataset.theme = p;
};

const getSnapshot = (): VisualSettings => {
  if (!current) {
    current = read();
    applyPhosphor(current.phosphor);
  }
  return current;
};

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export const setVisualSettings = (patch: Partial<VisualSettings>) => {
  current = { ...getSnapshot(), ...patch };
  current.crtIntensity = clampIntensity(current.crtIntensity, 100);
  current.soundVolume = clampIntensity(current.soundVolume, 100);
  try {
    localStorage.setItem(VISUAL_SETTINGS_KEY, JSON.stringify(current));
  } catch {
    // storage full / disabled: keep the in-memory value
  }
  applyPhosphor(current.phosphor);
  listeners.forEach((l) => l());
};

export const resetVisualSettings = () => {
  try {
    localStorage.removeItem(VISUAL_SETTINGS_KEY);
  } catch {
    // ignore
  }
  current = getDefaultVisualSettings();
  applyPhosphor(current.phosphor);
  listeners.forEach((l) => l());
};

/** Non-hook read, for code outside React (sound playback). */
export const getVisualSettings = (): VisualSettings => getSnapshot();

export const useVisualSettings = (): VisualSettings =>
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
