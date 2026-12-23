import { beforeEach, describe, expect, it } from 'vitest';
import { createMinimalGameState } from '../../utils/testHelpers.ts';
import { loadState } from '../initialState.ts';

describe('old saves with earmuffs in resources', () => {
  beforeEach(() => localStorage.clear());

  it('load with the earmuffs worn', () => {
    const old = createMinimalGameState() as unknown as Record<string, Record<string, unknown>>;
    old.resources.earmuffs = 1;
    old.inventory.earmuffs = false;
    localStorage.setItem('k', JSON.stringify(old));
    expect(loadState('k').inventory.earmuffs).toBe(true);
  });
});
