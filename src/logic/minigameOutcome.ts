import { MINIGAME_DEFS, MinigameResult } from '../data/minigames.ts';
import { GameState, ResourceState } from '../types.ts';

/** Resources whose gains are not a "reward" and so are never scaled. */
const UNSCALED = new Set<keyof ResourceState>([
  'level',
  'focus',
  'suspicion',
  'sanity',
  'syndicateReputation',
  'unionReputation',
]);

export const GAIN_MULTIPLIER: Record<MinigameResult, number> = {
  perfect: 1.5,
  good: 1,
  fail: 0.35,
};

const SUSPICION_MULTIPLIER: Record<MinigameResult, number> = {
  perfect: 0.5,
  good: 1,
  fail: 1.5,
};

type AddLog = (text: string, type: 'info' | 'levelup' | 'error' | 'warning') => void;

/**
 * Scales what an action just gave by how well its minigame went.
 * `before` is a copy of the resources taken before the action ran.
 */
export const applyMinigameOutcome = (
  draft: GameState,
  before: ResourceState,
  type: string,
  result: MinigameResult,
  addLog: AddLog
): void => {
  const def = MINIGAME_DEFS[type];
  if (!def) return;
  const r = draft.resources as unknown as Record<string, number>;
  const b = before as unknown as Record<string, number>;
  // A level-up resets experience mid-action: leave that one alone.
  const levelledUp = draft.resources.level !== before.level;

  const gain = GAIN_MULTIPLIER[result];
  if (gain !== 1) {
    for (const key of Object.keys(b)) {
      if (UNSCALED.has(key as keyof ResourceState)) continue;
      if (levelledUp && key === 'experience') continue;
      const was = b[key];
      const now = r[key];
      if (typeof was !== 'number' || typeof now !== 'number') continue;
      const delta = now - was;
      if (delta <= 0) continue;
      const scaled = delta * gain;
      r[key] = was + (Number.isInteger(delta) ? Math.round(scaled) : scaled);
    }
  }

  const sus = draft.resources.suspicion - before.suspicion;
  if (sus > 0) {
    draft.resources.suspicion = Math.min(
      100,
      before.suspicion + sus * SUSPICION_MULTIPLIER[result]
    );
  }

  if (result === 'perfect') {
    addLog(def.perfectLog, 'levelup');
  } else if (result === 'fail') {
    draft.resources.sanity = Math.max(0, draft.resources.sanity - 3);
    addLog(def.failLog, 'warning');
  }
};
