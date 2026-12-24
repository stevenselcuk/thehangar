import { addLogToDraft } from '../services/logService.ts';
import type { GameState, ProgressionState } from '../types.ts';
import { MANAGED_IDS, UNLOCKS, type UnlockDef, type UnlockTrigger } from '../data/unlocks.ts';

/** Actions that are plumbing, not play: they never count toward a reveal. */
const UNCOUNTED = new Set(['LOG_FLAVOR', 'IMPORT_STATE', 'ACTION_SPAM_PENALTY', 'UPDATE_STATE']);

export const createProgression = (): ProgressionState => ({ unlocked: {}, counts: {}, total: 0 });

/** Old saves and states built in tests may not carry progression yet. */
const ensure = (state: GameState): ProgressionState => {
  if (!state.progression) state.progression = createProgression();
  return state.progression;
};

export const recordAction = (
  state: GameState,
  type: string,
  payload?: Record<string, unknown>
): void => {
  if (UNCOUNTED.has(type) || type.startsWith('DEV_')) return;
  const p = ensure(state);
  p.counts[type] = (p.counts[type] ?? 0) + 1;
  const sub = payload && typeof payload.id === 'string' ? payload.id : null;
  if (sub) p.counts[`${type}:${sub}`] = (p.counts[`${type}:${sub}`] ?? 0) + 1;
  p.total += 1;
};

const readNumber = (state: GameState, key: string): number => {
  const r = (state.resources as unknown as Record<string, unknown>)[key];
  if (typeof r === 'number') return r;
  const h = (state.hfStats as unknown as Record<string, unknown>)[key];
  return typeof h === 'number' ? h : 0;
};

const readFlag = (state: GameState, key: string): boolean => {
  if (key.startsWith('story:')) return !!state.flags.storyFlags?.[key.slice(6)];
  return !!(state.flags as unknown as Record<string, unknown>)[key];
};

const playTime = (state: GameState): number => state.time?.totalPlayTime ?? 0;

export const triggerMet = (state: GameState, when: UnlockTrigger): boolean => {
  const p = ensure(state);
  if (when.level !== undefined && state.resources.level < when.level) return false;
  if (when.didAny !== undefined && p.total < when.didAny) return false;
  if (when.did) {
    for (const [k, n] of Object.entries(when.did)) if ((p.counts[k] ?? 0) < n) return false;
  }
  if (when.res) {
    for (const [k, n] of Object.entries(when.res)) if (readNumber(state, k) < n) return false;
  }
  if (when.flag && !readFlag(state, when.flag)) return false;
  if (when.after) {
    const at = p.unlocked[when.after];
    if (at === undefined) return false;
    if (when.wait && playTime(state) - at < when.wait) return false;
  }
  return true;
};

/**
 * Open everything whose trigger now holds. Runs on every tick; returns the
 * ids opened this time. One pass can chain (A opens, B is `after: A`).
 */
export const evaluateUnlocks = (state: GameState): string[] => {
  if (!state.resources || !state.flags || !state.logs) return [];
  const p = ensure(state);
  const opened: string[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const u of UNLOCKS) {
      if (p.unlocked[u.id] !== undefined) continue;
      if (!triggerMet(state, u.when)) continue;
      p.unlocked[u.id] = playTime(state);
      opened.push(u.id);
      if (u.log) addLogToDraft(state.logs, u.log, 'levelup');
      changed = true;
    }
  }
  return opened;
};

export const isRevealed = (progression: ProgressionState | undefined, id: string): boolean =>
  !MANAGED_IDS.has(id) || (progression?.unlocked[id] ?? undefined) !== undefined;

/** Level part of a trigger, following `after` links (for old saves). */
const levelOf = (u: UnlockDef, seen = new Set<string>()): number => {
  let lvl = u.when.level ?? 0;
  const parent = u.when.after;
  if (parent && !seen.has(parent)) {
    seen.add(parent);
    const def = UNLOCKS.find((d) => d.id === parent);
    if (def) lvl = Math.max(lvl, levelOf(def, seen));
  }
  return lvl;
};

/**
 * A save from before progressive reveal: open everything up to its level,
 * so nobody loses a button they already had.
 */
export const grandfatherProgression = (level: number): ProgressionState => {
  const p = createProgression();
  for (const u of UNLOCKS) if (levelOf(u) <= level) p.unlocked[u.id] = 0;
  return p;
};

export const unlockAll = (): ProgressionState => {
  const p = createProgression();
  for (const u of UNLOCKS) p.unlocked[u.id] = 0;
  return p;
};
