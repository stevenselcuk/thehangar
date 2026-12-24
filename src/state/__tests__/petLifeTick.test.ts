import { afterEach, describe, expect, it, vi } from 'vitest';
import { TabType } from '../../types.ts';
import { createMinimalGameState } from '../../utils/testHelpers.ts';
import { composeTick } from '../reducerComposer.ts';

describe('F.O.D. life through composeTick', () => {
  afterEach(() => vi.restoreAllMocks());

  it('writes the daily visit back to resources and logs', () => {
    const s = createMinimalGameState();
    s.pet.flags.hasMet = true;
    s.pet.trust = 20;
    s.pet.lastVisitDay = 1;
    s.time.shiftCycle = 4; // day 2
    s.resources.rivets = 0;
    const before = s.logs.length;
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const next = composeTick(s, 100, TabType.HANGAR);
    expect(next.pet.lastVisitDay).toBe(2);
    expect(next.resources.rivets).toBe(3);
    expect(next.logs.length).toBeGreaterThan(before);
  });

  it('writes the VOID return back to story flags', () => {
    const s = createMinimalGameState();
    s.pet.flags.hasMet = true;
    s.pet.location = 'VOID';
    s.pet.voidReturnAt = 0;
    s.resources.kardexFragments = 0;
    vi.spyOn(Math, 'random').mockReturnValue(0.99); // no wandering off afterwards
    const next = composeTick(s, 100, TabType.HANGAR);
    expect(next.pet.location).toBe('TOOLROOM');
    expect(next.flags.storyFlags.fod_void_seen).toBe(true);
    expect(next.resources.kardexFragments).toBe(1);
  });
});
