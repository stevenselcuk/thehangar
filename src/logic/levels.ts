import { GAME_CONSTANTS } from '../data/constants.ts';

/**
 * The first levels are long on purpose: the game opens piece by piece inside
 * them (see data/unlocks.ts), so level 1 lands after the first act, roughly
 * thirty task cards in, not eight. From level 5 on the old curve holds.
 */
const EARLY_LEVEL_XP = [1800, 2200, 2500, 2800, 2900];

export const getXpForNextLevel = (level: number): number => {
  if (level >= GAME_CONSTANTS.MAX_LEVEL) return Infinity;
  return EARLY_LEVEL_XP[level] ?? 500 * (level + 1);
};

export const getLevelUpLog = (newLevel: number): string => {
  if (newLevel <= 5) {
    return `[LEVEL UP] The routine feels less daunting. You're getting the hang of this.`;
  }
  if (newLevel <= 10) {
    return `[LEVEL UP] You know the sounds of this hangar better than your own heartbeat. The groans are familiar now.`;
  }
  if (newLevel <= 20) {
    return `[LEVEL UP] You don't just fix the machines anymore. You feel what they need. The distinction between metal and flesh is... blurring.`;
  }
  return `[LEVEL UP] The hangar accepts you. You are a part of its structure now.`;
};
