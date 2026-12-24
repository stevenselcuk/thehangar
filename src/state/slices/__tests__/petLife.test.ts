import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameState, PetState } from '../../../types';
import {
  getFavouriteSpot,
  getGameDay,
  getPetMood,
  moodTarget,
  petReducer,
  VOID_MIN_TRUST,
} from '../petSlice';

const createState = (pet: Partial<PetState> = {}) => ({
  pet: {
    name: 'F.O.D.',
    trust: 40,
    hunger: 30,
    location: 'HANGAR' as PetState['location'],
    cooldowns: { pet: 0, feed: 0, play: 0 },
    flags: { hasMet: true, isSleeping: false, isStaringAtNothing: false, foundGift: null },
    ...pet,
  } as PetState,
  inventory: {} as unknown as GameState['inventory'],
  resources: {
    sanity: 50,
    suspicion: 0,
    focus: 50,
    canned_tuna: 1,
    kardexFragments: 0,
    rivets: 0,
    steelWire: 0,
    credits: 0,
  } as unknown as GameState['resources'],
  logs: [] as GameState['logs'],
  activeEvent: null as GameState['activeEvent'],
  flags: { storyFlags: {} as Record<string, boolean> },
});

const tick = (s: Parameters<typeof petReducer>[0], delta = 1000, day = 1, now = Date.now()) =>
  petReducer(s, { type: 'PET_TICK', payload: { delta, day, now } });

describe('F.O.D. life', () => {
  afterEach(() => vi.restoreAllMocks());

  describe('defaults for old saves', () => {
    it('reads a missing mood as content and a missing spot as the toolroom', () => {
      const s = createState();
      expect(getPetMood(s.pet)).toBe('content');
      expect(getFavouriteSpot(s.pet)).toBe('TOOLROOM');
    });

    it('counts three shifts to a day', () => {
      expect(getGameDay(undefined)).toBe(1);
      expect(getGameDay({ shiftCycle: 3 })).toBe(1);
      expect(getGameDay({ shiftCycle: 4 })).toBe(2);
      expect(getGameDay({ shiftCycle: 7 })).toBe(3);
    });
  });

  describe('mood', () => {
    it('drifts towards how he is kept', () => {
      const s = createState();
      expect(moodTarget(s)).toBe('content');
      expect(moodTarget({ ...s, pet: { ...s.pet, hunger: 80 } })).toBe('agitated');
      expect(moodTarget({ ...s, pet: { ...s.pet, trust: 5 } })).toBe('aloof');
      expect(moodTarget({ ...s, resources: { ...s.resources, sanity: 20 } })).toBe('curious');
    });

    it('changes on a tick when the drift roll hits', () => {
      const s = createState({ hunger: 90, mood: 'content', lastVisitDay: 1, trust: 10 });
      vi.spyOn(Math, 'random').mockReturnValue(0);
      expect(tick(s).pet.mood).toBe('agitated');
    });

    it('feeding calms him', () => {
      const s = createState({ mood: 'agitated', hunger: 60 });
      const next = petReducer(s, { type: 'FEED_CAT', payload: { itemId: 'canned_tuna' } });
      expect(next.pet.mood).toBe('content');
    });

    it('an aloof cat only tolerates petting', () => {
      const s = createState({ mood: 'aloof' });
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const next = petReducer(s, { type: 'PET_CAT' });
      expect(next.resources.sanity).toBe(52);
      expect(next.pet.trust).toBe(41);
      expect(next.logs[0].text).toMatch(/tolerates it/);
    });

    it('an agitated cat bites more often', () => {
      const s = createState({ mood: 'agitated' });
      vi.spyOn(Math, 'random').mockReturnValue(0.75);
      const next = petReducer(s, { type: 'PET_CAT' });
      expect(next.logs[0].text).toMatch(/nips/);
    });
  });

  describe('favourite spot', () => {
    it('petting him in his spot gives a little more', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.1);
      const away = petReducer(createState(), { type: 'PET_CAT' });
      const home = petReducer(createState({ location: 'TOOLROOM' }), { type: 'PET_CAT' });
      expect(home.resources.sanity).toBeGreaterThan(away.resources.sanity);
      expect(home.pet.trust).toBeGreaterThan(away.pet.trust);
      expect(home.logs[0].text).toMatch(/his spot/);
    });

    it('playing with him in his spot gives more focus', () => {
      const s = createState({ location: 'OFFICE', favouriteSpot: 'OFFICE' });
      s.inventory = { laser_pointer: true } as unknown as GameState['inventory'];
      const next = petReducer(s, { type: 'PLAY_WITH_CAT', payload: { itemId: 'laser_pointer' } });
      expect(next.resources.focus).toBe(65);
    });

    it('he tends to walk back to it', () => {
      const s = createState({ location: 'CANTEEN', hunger: 80 });
      // Move roll, then the pull towards his spot.
      vi.spyOn(Math, 'random')
        .mockReturnValueOnce(0.1)
        .mockReturnValueOnce(0.1)
        .mockReturnValue(0.9);
      expect(petReducer(s, { type: 'PET_RANDOM_MOVE' }).pet.location).toBe('TOOLROOM');
    });
  });

  describe('daily visit', () => {
    it('starts counting on the first tick without a visit', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.99);
      const next = tick(createState(), 1000, 4);
      expect(next.pet.lastVisitDay).toBe(4);
      expect(next.logs).toHaveLength(0);
    });

    it('leaves something once when the day turns over, and not again that day', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const s = createState({ lastVisitDay: 1, trust: 25 }); // below the VOID's trust
      const visited = tick(s, 1000, 2);
      expect(visited.pet.lastVisitDay).toBe(2);
      expect(visited.logs).toHaveLength(1);
      expect(visited.resources.rivets).toBe(3);

      const again = tick(visited, 1000, 2);
      expect(again.logs).toHaveLength(1);
    });

    it('an untrusting cat brings nothing', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.99);
      const s = createState({ lastVisitDay: 1, trust: 5 });
      const next = tick(s, 1000, 2);
      expect(next.logs).toHaveLength(1);
      expect(next.resources).toEqual(s.resources);
    });
  });

  describe('the VOID', () => {
    it('is rare: one second of eligibility almost never sends him', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.001);
      const next = tick(createState({ lastVisitDay: 1, trust: VOID_MIN_TRUST }));
      expect(next.pet.location).toBe('HANGAR');
    });

    it('needs trust', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const next = tick(createState({ lastVisitDay: 1, trust: VOID_MIN_TRUST - 1 }));
      expect(next.pet.location).toBe('HANGAR');
    });

    it('he goes, stays gone, and comes back with something', () => {
      const now = 1_000_000;
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const gone = tick(createState({ lastVisitDay: 1, trust: 50 }), 1000, 1, now);
      expect(gone.pet.location).toBe('VOID');
      expect(gone.pet.voidReturnAt).toBeGreaterThan(now);
      expect(gone.logs[0].type).toBe('story');

      // He cannot be petted, fed or moved while gone, and does not get hungry.
      const petted = petReducer(gone, { type: 'PET_CAT' });
      expect(petted.pet.trust).toBe(gone.pet.trust);
      const moved = petReducer(gone, { type: 'PET_RANDOM_MOVE' });
      expect(moved.pet.location).toBe('VOID');
      expect(moved.pet.hunger).toBe(gone.pet.hunger);

      vi.spyOn(Math, 'random').mockReturnValue(0.99);
      const stillGone = tick(gone, 1000, 1, now + 1000);
      expect(stillGone.pet.location).toBe('VOID');

      const back = tick(stillGone, 1000, 1, gone.pet.voidReturnAt! + 1);
      expect(back.pet.location).toBe('TOOLROOM');
      expect(back.pet.voidReturnAt).toBeNull();
      expect(back.pet.voidVisits).toBe(1);
      expect(back.resources.kardexFragments).toBe(1);
      expect(back.resources.sanity).toBeGreaterThanOrEqual(gone.resources.sanity);
      expect(back.flags!.storyFlags.fod_void_seen).toBe(true);
      expect(back.flags!.storyFlags.fod_void_task_card).toBe(true);
    });

    it('each return leaves a different clue', () => {
      const s = createState({ location: 'VOID', voidReturnAt: 0, voidVisits: 1 });
      const back = tick(s);
      expect(back.flags!.storyFlags.fod_void_brass_tag).toBe(true);
      expect(back.flags!.storyFlags.fod_void_task_card).toBeUndefined();
    });
  });
});
