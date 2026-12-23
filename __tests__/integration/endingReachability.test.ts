import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/state/gameReducer.ts';
import { aircraftReducer, AircraftSliceState } from '@/state/slices/aircraftSlice.ts';
import { createMinimalGameState } from '@/utils/testHelpers.ts';
import { ENDING_LEVEL } from '@/logic/storyState.ts';
import type { GameState } from '@/types.ts';

const fire = (state: GameState, action: string) =>
  gameReducer(state, { type: 'ACTION', payload: { type: action, payload: {} } });

const finalShift = (): GameState => {
  const state = createMinimalGameState();
  state.resources.level = ENDING_LEVEL;
  state.resources.suspicion = 0;
  state.resources.syndicateReputation = 0;
  state.resources.unionReputation = 0;
  state.flags.storyFlags = {};
  return state;
};

describe('ending reachability', () => {
  it('reaches madness at the final level with nothing else earned', () => {
    expect(fire(finalShift(), 'TRIGGER_CRAZY_ENDING').flags.endingTriggered).toBe('CRAZY');
  });

  it('reaches the Suits for a Syndicate-trusted player who never looked up', () => {
    const state = finalShift();
    state.resources.syndicateReputation = 60;
    expect(fire(state, 'TRIGGER_GOVT_ENDING').flags.endingTriggered).toBe('GOVT');
  });

  it('refuses the Suits to a player who has not earned them, and says why', () => {
    const next = fire(finalShift(), 'TRIGGER_GOVT_ENDING');
    expect(next.flags.endingTriggered).toBeNull();
    expect(next.logs[0].text).toBe('Nobody has vouched for you.');
  });

  it('reaches the stars by staring back at the payphone and keeping what the lavatory gives', () => {
    const state = finalShift();
    state.flags.storyFlags = { payphoneSuit: true, metArchivist: true };
    state.inventory.metallicSphere = false;

    const serviced = aircraftReducer(state as unknown as AircraftSliceState, {
      type: 'SERVICE_LAVATORY',
      payload: {},
    });
    expect(serviced.inventory.metallicSphere).toBe(true);

    const next = fire({ ...state, inventory: serviced.inventory }, 'TRIGGER_ALIEN_ENDING');
    expect(next.flags.endingTriggered).toBe('ALIEN');
  });

  it('refuses every ending before the final level', () => {
    const state = finalShift();
    state.resources.level = ENDING_LEVEL - 1;
    expect(fire(state, 'TRIGGER_CRAZY_ENDING').flags.endingTriggered).toBeNull();
  });
});

describe('the final shift', () => {
  it('lets a frayed player through the hangar doors alive, to choose an ending', async () => {
    const { eventsData } = await import('@/data/events.ts');
    const { isDead } = await import('@/logic/deathConditions.ts');
    const reveal = eventsData.story_event.find((e) => e.id === 'TRUTH_REVEAL')!;

    const state = finalShift();
    state.resources.sanity = 30;
    state.activeEvent = { ...reveal, timeLeft: 0, totalTime: 0 };
    const next = gameReducer(state, {
      type: 'ACTION',
      payload: { type: 'RESOLVE_EVENT', payload: { choiceId: reveal.choices![0].id } },
    });

    expect(isDead(next.resources)).toBe(false);
  });
});
