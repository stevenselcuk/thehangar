import { describe, expect, it } from 'vitest';
import {
  ENDING_LEVEL,
  getEndingAvailability,
  getEndingEpilogue,
  StoryStateView,
} from '../storyState.ts';
import { createMinimalGameState } from '../../utils/testHelpers.ts';

const at40 = (
  storyFlags: Record<string, boolean> = {},
  resources: Partial<StoryStateView['resources']> = {},
  sphere = false
): StoryStateView => {
  const s = createMinimalGameState();
  s.resources.level = ENDING_LEVEL;
  s.resources.suspicion = 0;
  s.resources.syndicateReputation = 0;
  s.resources.unionReputation = 0;
  Object.assign(s.resources, resources);
  s.flags.storyFlags = storyFlags;
  s.inventory.metallicSphere = sphere;
  return s;
};

describe('getEndingAvailability', () => {
  it('opens nothing before the final level', () => {
    const s = at40({ srfAcceptedRole: true }, { syndicateReputation: 100 }, true);
    s.resources.level = ENDING_LEVEL - 1;
    const a = getEndingAvailability(s);
    expect([a.ALIEN.available, a.GOVT.available, a.CRAZY.available]).toEqual([false, false, false]);
  });

  it('always leaves madness open at the final level, so no run dead-ends', () => {
    expect(getEndingAvailability(at40()).CRAZY.available).toBe(true);
  });

  describe('GOVT', () => {
    it('recruits a player the Syndicate trusts, who kept their head down and stayed clean', () => {
      expect(
        getEndingAvailability(at40({}, { syndicateReputation: 25, suspicion: 29 })).GOVT.available
      ).toBe(true);
    });

    it('needs Syndicate standing', () => {
      expect(getEndingAvailability(at40({}, { syndicateReputation: 24 })).GOVT.available).toBe(
        false
      );
    });

    it('is closed to anyone who looked up at the mezzanine', () => {
      const s = at40({ confrontedSuits: true }, { syndicateReputation: 80 });
      expect(getEndingAvailability(s).GOVT.available).toBe(false);
    });

    it('is closed above the suspicion ceiling', () => {
      const s = at40({}, { syndicateReputation: 80, suspicion: 30 });
      expect(getEndingAvailability(s).GOVT.available).toBe(false);
    });

    it('is closed to a union loyalist', () => {
      const s = at40({}, { syndicateReputation: 80, unionReputation: 50 });
      const govt = getEndingAvailability(s).GOVT;
      expect(govt.available).toBe(false);
      expect(govt.reason).toMatch(/union/i);
    });
  });

  describe('ALIEN', () => {
    it('opens for a player who accepted their role and holds the sphere', () => {
      expect(getEndingAvailability(at40({ srfAcceptedRole: true }, {}, true)).ALIEN.available).toBe(
        true
      );
    });

    it('opens for a player who faced both the payphone Suit and the Archivist', () => {
      const s = at40({ payphoneSuit: true, metArchivist: true }, {}, true);
      expect(getEndingAvailability(s).ALIEN.available).toBe(true);
    });

    it('is not opened by one encounter alone', () => {
      expect(getEndingAvailability(at40({ payphoneSuit: true }, {}, true)).ALIEN.available).toBe(
        false
      );
    });

    it('needs the sphere', () => {
      expect(getEndingAvailability(at40({ srfAcceptedRole: true })).ALIEN.available).toBe(false);
    });
  });
});

describe('getEndingEpilogue', () => {
  it('writes one line per choice the player made, in a fixed order', () => {
    const lines = getEndingEpilogue(
      at40({ confrontedSuits: true, srfWhistleblower: true }, { unionReputation: 60 })
    );
    expect(lines).toEqual([
      'You looked up at the mezzanine. They remember your face.',
      'You copied the records. They were never found.',
      'The night crew still asks after you.',
    ]);
  });

  it('notes the mezzanine even when the player never looked', () => {
    expect(getEndingEpilogue(at40())).toEqual([
      'You never looked up at the mezzanine. They noted that, too.',
    ]);
  });

  it('remembers the Janitor and Hemlock', () => {
    const lines = getEndingEpilogue(at40({ janitorFarewell: true, hemlockNotes: true }));
    expect(lines).toContain('The cold spot by the canteen tables is gone. Someone still mops it.');
    expect(lines).toContain(
      "Hemlock's notes went into the box with your things. Nobody opened it."
    );
  });
});
