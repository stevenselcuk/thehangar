import {
  encountersReducer,
  type EncountersAction,
  type EncountersSliceState,
} from '@/state/slices/encountersSlice.ts';
import seedrandom from 'seedrandom';
import { beforeEach, describe, expect, it } from 'vitest';

import { JANITOR_ARC_FINAL, JANITOR_ARC_LOGS } from '@/data/arcs.ts';
import { ACTION_LOGS } from '@/data/flavor.ts';
import { createInitialState } from '@/state/initialState';

describe('encountersSlice', () => {
  let initialState: EncountersSliceState;

  beforeEach(() => {
    Math.random = seedrandom('test-encounters');

    initialState = createInitialState() as unknown as EncountersSliceState;
    initialState.logs = [];
  });

  describe('OBSERVE_SEDAN', () => {
    it('should trigger EVENT_BLACK_SEDAN_OBSERVE', () => {
      const action: EncountersAction = {
        type: 'OBSERVE_SEDAN',
        payload: {},
      };

      const result = encountersReducer(initialState, action);

      expect(result.resources.suspicion).toBe(5);
      expect(result.resources.experience).toBe(150);
      expect(result.activeEvent).toBeDefined();
      expect(result.activeEvent?.id).toBe('EVENT_BLACK_SEDAN_OBSERVE');
      expect(result.logs[0].type).toBe('story');
    });
  });

  describe('JANITOR_INTERACTION', () => {
    it('should clear janitor present flag', () => {
      const action: EncountersAction = {
        type: 'JANITOR_INTERACTION',
        payload: {},
      };

      const result = encountersReducer(initialState, action);

      expect(result.flags.janitorPresent).toBe(false);
      expect(result.logs).toHaveLength(1);
    });
  });

  describe('the Janitor arc', () => {
    const meet = (state: EncountersSliceState) =>
      encountersReducer(state, { type: 'JANITOR_INTERACTION', payload: {} });

    it('walks hint, card, his eyes, farewell', () => {
      let s = meet(initialState);
      expect(s.logs[0].text).toBe(ACTION_LOGS.JANITOR_GIVES_HINT);
      expect(s.flags.janitorArcStage).toBe(1);

      s = meet(s);
      expect(s.inventory.foundRetiredIDCard).toBe(true);
      expect(s.flags.janitorArcStage).toBe(2);

      // He waits until the player has read the personnel log.
      s = meet(s);
      expect(s.logs[0].text).toBe(JANITOR_ARC_LOGS.WAITING);
      expect(s.flags.janitorArcStage).toBe(2);

      s = { ...s, flags: { ...s.flags, storyFlags: { readPersonnelLog: true } } };
      const sanityBefore = s.resources.sanity;
      s = meet(s);
      expect(s.logs[0].text).toBe(ACTION_LOGS.JANITOR_STARES);
      expect(s.flags.isAfraid).toBe(true);
      expect(s.resources.sanity).toBe(sanityBefore - 25);
      expect(s.flags.janitorArcStage).toBe(3);

      s = meet(s);
      expect(s.logs[0].text).toBe(JANITOR_ARC_LOGS.FAREWELL);
      expect(s.flags.storyFlags.janitorFarewell).toBe(true);
      expect(s.flags.janitorArcStage).toBe(JANITOR_ARC_FINAL);
    });

    it('knows when the card already came from somewhere else', () => {
      const s = { ...initialState, flags: { ...initialState.flags, janitorArcStage: 1 } };
      s.inventory = { ...s.inventory, foundRetiredIDCard: true };
      const result = meet(s);
      expect(result.logs[0].text).toBe(JANITOR_ARC_LOGS.KNOWS_CARD);
      expect(result.flags.janitorArcStage).toBe(2);
    });

    it('his stare cannot kill the player', () => {
      const s = {
        ...initialState,
        flags: {
          ...initialState.flags,
          janitorArcStage: 2,
          storyFlags: { readPersonnelLog: true },
        },
        resources: { ...initialState.resources, sanity: 10 },
      };
      expect(meet(s).resources.sanity).toBe(1);
    });
  });

  describe('Immutability', () => {
    it('should not mutate original state', () => {
      const action: EncountersAction = {
        type: 'OBSERVE_SEDAN',
        payload: {},
      };

      const originalSuspicion = initialState.resources.suspicion;
      encountersReducer(initialState, action);

      expect(initialState.resources.suspicion).toBe(originalSuspicion);
    });
  });
});
