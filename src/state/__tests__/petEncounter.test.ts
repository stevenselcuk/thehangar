import { afterEach, describe, expect, it, vi } from 'vitest';
import { TabType } from '../../types.ts';
import { createMinimalGameState } from '../../utils/testHelpers.ts';
import { composeTick } from '../reducerComposer.ts';

const withCat = (location: 'HANGAR' | 'OFFICE') => {
  const s = createMinimalGameState();
  s.resources.level = 5;
  s.pet.location = location;
  s.pet.flags.hasMet = true;
  s.pet.flags.isSleeping = false;
  s.activeEvent = null;
  return s;
};

describe('F.O.D. random encounters', () => {
  afterEach(() => vi.restoreAllMocks());

  it('starts one of his scenes when he is in the room the player is in', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const next = composeTick(withCat('HANGAR'), 1000, TabType.HANGAR);
    expect(['CAT_HUNTING', 'CAT_SLEEPING_ON_DOCS']).toContain(next.activeEvent?.id);
  });

  it('does not reach into another room', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    // (A roll of 0 also walks him to the hangar, so the player stands in the canteen.)
    const next = composeTick(withCat('OFFICE'), 1000, TabType.CANTEEN);
    expect(next.activeEvent?.id ?? '').not.toMatch(/^CAT_/);
  });
});
