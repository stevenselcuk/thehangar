import { createContext, useContext } from 'react';
import { getXpForNextLevel } from '../logic/levels.ts';

/**
 * The player's experience inside the current level (it resets on level up,
 * see tickLogic), for ActionButton to say how far off a locked action is.
 * Undefined outside the provider, in which case the button only names the
 * level.
 */
const PlayerXpContext = createContext<number | undefined>(undefined);

export const PlayerXpProvider = PlayerXpContext.Provider;

export const usePlayerXp = (): number | undefined => useContext(PlayerXpContext);

/**
 * XP still needed to reach `targetLevel` from `level` with `experience`
 * already banked toward the next level. 0 when already there; Infinity when
 * the target is past the level cap.
 */
export const xpToReachLevel = (level: number, experience: number, targetLevel: number): number => {
  if (targetLevel <= level) return 0;
  let total = 0;
  for (let l = level; l < targetLevel; l++) total += getXpForNextLevel(l);
  return Math.max(0, total - experience);
};

/** "Requires Level 4 — 1,230 XP to go" (or just the level if XP is unknown). */
export const formatUnlockHint = (
  level: number,
  experience: number | undefined,
  requiredLevel: number
): string => {
  const head = `Requires Level ${requiredLevel}`;
  if (experience === undefined || !Number.isFinite(level)) return head;
  const remaining = xpToReachLevel(level, experience, requiredLevel);
  if (!Number.isFinite(remaining)) return head;
  return `${head} — ${Math.ceil(remaining).toLocaleString('en-US')} XP to go`;
};
