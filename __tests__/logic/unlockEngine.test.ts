import { describe, expect, it } from 'vitest';
import { UNLOCKS, UNLOCK_BY_ID } from '@/data/unlocks';
import {
  createProgression,
  evaluateUnlocks,
  grandfatherProgression,
  isRevealed,
  recordAction,
} from '@/logic/unlockEngine';
import { createInitialState } from '@/state/initialState';
import type { GameState } from '@/types';

const fresh = (): GameState => {
  const s = createInitialState();
  s.progression = createProgression();
  return s;
};

describe('unlock data', () => {
  it('has unique ids', () => {
    expect(new Set(UNLOCKS.map((u) => u.id)).size).toBe(UNLOCKS.length);
  });

  it('only chains to ids that exist', () => {
    for (const u of UNLOCKS) {
      if (u.when.after)
        expect(UNLOCK_BY_ID[u.when.after], `${u.id} -> ${u.when.after}`).toBeDefined();
    }
  });
});

describe('unlock engine', () => {
  it('starts a new game with one task card and nothing else', () => {
    const s = fresh();
    evaluateUnlocks(s);
    expect(Object.keys(s.progression.unlocked)).toEqual(['PERFORM_ROOKIE_TASK:ROOKIE_FOD_WALK']);
    expect(isRevealed(s.progression, 'ui.header')).toBe(false);
    expect(isRevealed(s.progression, 'ui.log')).toBe(false);
  });

  it('opens the log after the first action, with a log line', () => {
    const s = fresh();
    const logsBefore = s.logs.length;
    recordAction(s, 'PERFORM_ROOKIE_TASK', { id: 'ROOKIE_FOD_WALK' });
    const opened = evaluateUnlocks(s);
    expect(opened).toContain('ui.log');
    expect(s.logs.length).toBeGreaterThan(logsBefore);
    expect(s.progression.counts['PERFORM_ROOKIE_TASK:ROOKIE_FOD_WALK']).toBe(1);
  });

  it('waits on play time for `after` + `wait`', () => {
    const s = fresh();
    s.progression.unlocked['tab.CANTEEN'] = 1000;
    s.time.totalPlayTime = 1000 + 30_000;
    evaluateUnlocks(s);
    expect(isRevealed(s.progression, 'NAP_TABLE')).toBe(false);
    s.time.totalPlayTime = 1000 + 61_000;
    evaluateUnlocks(s);
    expect(isRevealed(s.progression, 'NAP_TABLE')).toBe(true);
  });

  it('does not count plumbing actions', () => {
    const s = fresh();
    recordAction(s, 'LOG_FLAVOR', { text: 'x' });
    expect(s.progression.total).toBe(0);
  });

  it('never closes what is open', () => {
    const s = fresh();
    s.progression.unlocked['tab.OFFICE'] = 5;
    evaluateUnlocks(s);
    expect(isRevealed(s.progression, 'tab.OFFICE')).toBe(true);
  });

  it('treats unmanaged ids as always open', () => {
    expect(isRevealed(createProgression(), 'RESOLVE_EVENT')).toBe(true);
  });

  it('gives an old save everything up to its level', () => {
    const p = grandfatherProgression(5);
    expect(p.unlocked['tab.TOOLROOM']).toBeDefined();
    expect(p.unlocked['ui.header']).toBeDefined();
    expect(p.unlocked['tab.STRUCTURE_SHOP']).toBeDefined();
    expect(p.unlocked['PERFORM_NDT']).toBeUndefined();
  });
});
