import { MinigameResult } from '../../data/minigames.ts';

/** Props every minigame body gets from MinigameFrame once play starts. */
export interface MinigameBodyProps {
  /** 0 (easy) … 1 (brutal). Scale speed, window size, count and time from this. */
  difficulty: number;
  /** Call exactly once when the round is decided. */
  onFinish: (result: MinigameResult) => void;
  /** True when the OS asks for reduced motion: slow things down, skip shakes. */
  reducedMotion: boolean;
}
