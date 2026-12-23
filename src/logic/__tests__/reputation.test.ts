import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEventFromTemplate } from '../../state/slices/eventsSlice.ts';
import { procurementReducer } from '../../state/slices/procurementSlice.ts';
import { calculateNightCrewIncome } from '../../services/RewardCalculator.ts';
import { processTick } from '../tickLogic.ts';
import { createMinimalGameState } from '../../utils/testHelpers.ts';
import { blackMarketPrice, DOUBLE_DEALING_EVENT, DOUBLE_DEALING_FLAG } from '../reputation.ts';
import type { GameState } from '../../types.ts';

const standing = (unionReputation: number, syndicateReputation: number) => {
  const s = createMinimalGameState();
  s.resources.unionReputation = unionReputation;
  s.resources.syndicateReputation = syndicateReputation;
  return s;
};

describe('Union standing', () => {
  it('a trusted crew raises half the suspicion on the night shift', () => {
    const plain = calculateNightCrewIncome(standing(0, 0), 10).suspicion;
    const trusted = calculateNightCrewIncome(standing(50, 0), 10).suspicion;
    expect(trusted).toBeCloseTo(plain / 2);
  });
});

describe('Syndicate standing', () => {
  it('gives the black market price 20% off from 25', () => {
    expect(blackMarketPrice(1000, { syndicateReputation: 24 })).toBe(1000);
    expect(blackMarketPrice(1000, { syndicateReputation: 25 })).toBe(800);
  });

  it('charges that price when the order is placed', () => {
    const s = standing(0, 30);
    s.resources.credits = 2000;
    s.procurement.catalogueUnlockLevel = 2;
    const next = procurementReducer(
      {
        procurement: s.procurement,
        resources: s.resources,
        inventory: s.inventory,
        logs: [],
      } as never,
      {
        type: 'PLACE_ORDER',
        payload: {
          itemId: 'untraceable_fms',
          itemLabel: 'Untraceable FMS',
          cost: 1200,
          etaSeconds: 60,
          isBlackMarket: true,
        },
      }
    ) as unknown as { resources: GameState['resources'] };
    expect(next.resources.credits).toBe(2000 - 960);
  });
});

describe('both at once', () => {
  afterEach(() => vi.restoreAllMocks());

  it('the night crew confronts the player, every choice settles it', () => {
    const event = createEventFromTemplate('story_event', DOUBLE_DEALING_EVENT);
    expect(event?.choices).toHaveLength(3);
    for (const c of event?.choices || []) {
      expect(c.storyFlag?.key).toBe(DOUBLE_DEALING_FLAG);
      expect((c.effects?.unionReputation as number) < 0).toBe(true);
    }
  });

  it('only a player trusted by both is found out, and only once', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const seen: string[] = [];
    const trigger = (_: string, id?: string) => id && seen.push(id);
    const tick = (s: GameState) => processTick(s as never, 1000, trigger, 'HANGAR' as never);

    tick(standing(60, 0));
    expect(seen).not.toContain(DOUBLE_DEALING_EVENT);
    tick(standing(60, 30));
    expect(seen).toContain(DOUBLE_DEALING_EVENT);

    seen.length = 0;
    const settled = standing(60, 30);
    settled.flags.storyFlags = { [DOUBLE_DEALING_FLAG]: true };
    tick(settled);
    expect(seen).not.toContain(DOUBLE_DEALING_EVENT);
  });
});
