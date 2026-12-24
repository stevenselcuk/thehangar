import { produce } from 'immer';
import { petEvents } from '../../data/petEvents.ts';
import {
  fillPetText,
  PET_DAILY_VISITS,
  PET_LOCATION_NAMES,
  PET_MOODS,
  PET_SNUB_LINES,
  PET_VOID_DEPARTURES,
  PET_VOID_ECHOES,
  PET_VOID_RETURNS,
} from '../../data/petLife.ts';
import { GameEvent, GameState, LogMessage, PetMood, PetState } from '../../types';

export interface PetTickPayload {
  /** Real milliseconds since the last tick. */
  delta: number;
  /** Current in-game day (see getGameDay). */
  day: number;
  now?: number;
}

export type PetAction =
  | { type: 'PET_CAT' }
  | { type: 'FEED_CAT'; payload: { itemId: string } }
  | { type: 'PLAY_WITH_CAT'; payload: { itemId: string } }
  | { type: 'CHECK_PET_STATUS' }
  | { type: 'PET_RANDOM_MOVE' }
  | { type: 'PET_TICK'; payload: PetTickPayload };

interface PetSliceState {
  pet: PetState;
  inventory: GameState['inventory'];
  resources: GameState['resources'];
  logs: LogMessage[];
  activeEvent: GameState['activeEvent'];
  /** Needed only by PET_TICK, for the VOID's story flags. */
  flags?: Pick<GameState['flags'], 'storyFlags'>;
}

type PetRoom = Exclude<PetState['location'], 'VOID'>;
const LOCATIONS: PetRoom[] = ['HANGAR', 'OFFICE', 'CANTEEN', 'TOOLROOM'];

/** Three 8-hour shifts to an in-game day. */
export const SHIFTS_PER_DAY = 3;
export const getGameDay = (time: Pick<GameState['time'], 'shiftCycle'> | undefined): number =>
  Math.floor(((time?.shiftCycle || 1) - 1) / SHIFTS_PER_DAY) + 1;

export const DEFAULT_FAVOURITE_SPOT: PetRoom = 'TOOLROOM';
export const getFavouriteSpot = (pet: PetState): PetRoom =>
  pet.favouriteSpot && pet.favouriteSpot !== ('VOID' as string)
    ? pet.favouriteSpot
    : DEFAULT_FAVOURITE_SPOT;
export const getPetMood = (pet: PetState): PetMood =>
  pet.mood && PET_MOODS.includes(pet.mood) ? pet.mood : 'content';
export const isInFavouriteSpot = (pet: PetState): boolean => pet.location === getFavouriteSpot(pet);

/** Chance a move goes to his spot rather than a random room. */
const FAVOURITE_SPOT_PULL = 0.4;
/** Per second: his mood is re-read about once every three minutes. */
export const MOOD_DRIFT_RATE = 1 / 180;
/** Per second, when he is eligible: about once in four hours of play. */
export const VOID_DEPARTURE_RATE = 1 / (4 * 60 * 60);
/** Trust he needs before he lets you notice that he goes. */
export const VOID_MIN_TRUST = 30;
const VOID_MIN_ABSENCE_MS = 4 * 60 * 1000;
const VOID_MAX_ABSENCE_MS = 9 * 60 * 1000;
/** Trust he needs before the daily visit brings anything. */
export const VISIT_MIN_TRUST = 15;

const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length) % items.length];

/** Where his mood is heading, given how he is kept. */
export const moodTarget = (draft: Pick<PetSliceState, 'pet' | 'resources'>): PetMood => {
  if (draft.pet.hunger >= 70) return 'agitated';
  if (draft.pet.trust < 20) return 'aloof';
  if (draft.resources.sanity < 35) return 'curious';
  return 'content';
};

/** Trust at which F.O.D. starts bringing the player things. */
export const GIFT_TRUST = 50;

// Helper to log
const addLog = (
  draft: PetSliceState,
  text: string,
  type: 'info' | 'story' | 'warning' = 'info'
) => {
  draft.logs.unshift({
    id: Date.now().toString(),
    text,
    type,
    timestamp: Date.now(),
  });
  if (draft.logs.length > 50) draft.logs.pop();
};

type PetEventPool = keyof typeof petEvents;

/**
 * Opens one of the cat's scenes (petEvents) as the active event. They are
 * story events, so they never time out. Returns false, and opens nothing,
 * when another event is already on screen or the id is unknown.
 */
export const startPetEvent = (
  draft: { activeEvent: GameState['activeEvent'] },
  pool: PetEventPool,
  id?: string
): boolean => {
  if (draft.activeEvent) return false;
  const templates = petEvents[pool];
  const template = id
    ? templates.find((t) => t.id === id)
    : templates[Math.floor(Math.random() * templates.length)];
  if (!template) return false;
  draft.activeEvent = { ...template, timeLeft: 0, totalTime: 0 } as GameEvent;
  return true;
};

export const petReducer = produce((draft: PetSliceState, action: PetAction) => {
  switch (action.type) {
    case 'PET_CAT': {
      const now = Date.now();
      if (draft.pet.location === 'VOID') {
        addLog(
          draft,
          `There is no cat here. There is a warm patch on the floor, the shape of one.`
        );
        return;
      }
      if (now < draft.pet.cooldowns.pet) {
        addLog(draft, `${draft.pet.name} is not in the mood right now.`, 'warning');
        return;
      }
      if (draft.pet.flags.isSleeping) {
        addLog(draft, `${draft.pet.name} is asleep. You let him be.`, 'info');
        return;
      }

      if (draft.pet.trust < 10) {
        addLog(draft, `${draft.pet.name} backs away hissing. He doesn't trust you yet.`, 'story');
        draft.pet.trust = Math.min(100, draft.pet.trust + 1);
      } else if (draft.pet.flags.foundGift === 'kardexFragments') {
        // He has been waiting with it.
        addLog(
          draft,
          `${draft.pet.name} drops a chewed memory chip at your boots. It still has a KARDEX part number on it.`,
          'story'
        );
        draft.resources.kardexFragments = (draft.resources.kardexFragments || 0) + 1;
        draft.pet.flags.foundGift = null;
        draft.pet.trust = Math.min(100, draft.pet.trust + 2);
      } else {
        const roll = Math.random();
        const mood = getPetMood(draft.pet);
        const inSpot = isInFavouriteSpot(draft.pet);
        // Curious: more likely to turn it into a scene. Agitated: more teeth.
        const purrBelow = mood === 'curious' ? 0.45 : 0.6;
        const nipFrom = mood === 'agitated' ? 0.7 : 0.9;
        if (mood === 'aloof' && roll < 0.5) {
          addLog(
            draft,
            `${draft.pet.name} tolerates it, briefly, looking somewhere past your shoulder.`,
            'story'
          );
          draft.resources.sanity = Math.min(100, draft.resources.sanity + 2);
          draft.pet.trust = Math.min(100, draft.pet.trust + 1);
          draft.pet.cooldowns.pet = now + 1000 * 60 * 5;
          return;
        }
        if (roll < purrBelow) {
          const bonus = (mood === 'content' ? 2 : 0) + (inSpot ? 3 : 0);
          addLog(
            draft,
            `You pet ${draft.pet.name}, and his fur is coarse but warm.` +
              (inSpot ? ' He is in his spot, and allows it for longer than usual.' : ''),
            'story'
          );
          draft.resources.sanity = Math.min(100, draft.resources.sanity + 5 + bonus);
          if (inSpot) draft.pet.trust = Math.min(100, draft.pet.trust + 1);
          if (mood === 'agitated') draft.pet.mood = 'content';
        } else if (roll < nipFrom && startPetEvent(draft, 'petInteraction')) {
          // The scene's choice carries the sanity and focus effects.
        } else if (roll < nipFrom) {
          addLog(
            draft,
            `You pet ${draft.pet.name}, and he vibrates at a frequency that makes your teeth itch.`,
            'story'
          );
          draft.resources.sanity = Math.max(0, draft.resources.sanity - 2);
          draft.resources.suspicion = Math.max(0, draft.resources.suspicion - 1);
        } else {
          addLog(draft, `${draft.pet.name} nips at your hand.`, 'story');
          draft.pet.mood = 'agitated';
        }
        draft.pet.trust = Math.min(100, draft.pet.trust + 2);
      }

      draft.pet.cooldowns.pet = now + 1000 * 60 * 5; // 5 min cooldown
      break;
    }

    case 'FEED_CAT': {
      const { itemId } = action.payload;
      const now = Date.now();
      if (draft.pet.location === 'VOID') {
        addLog(draft, `You set the food down. Nobody comes for it. You leave it there anyway.`);
        return;
      }

      if (now < draft.pet.cooldowns.feed) {
        addLog(draft, `${draft.pet.name} is not hungry.`, 'warning');
        return;
      }

      const resourceKey = itemId as keyof PetSliceState['resources'];
      const stock = draft.resources[resourceKey];
      if (typeof stock === 'number' && stock <= 0) {
        addLog(draft, `You have no ${itemId.replace(/_/g, ' ')} left.`, 'warning');
        return;
      }

      if (itemId === 'canned_tuna') {
        if (draft.resources.sanity < 30) {
          // He sees something in the corner that you cannot.
          draft.pet.mood = 'agitated';
          if (!startPetEvent(draft, 'feedInteraction', 'CAT_REJECTS_FOOD')) {
            addLog(
              draft,
              `${draft.pet.name} hisses at the empty corner and will not eat.`,
              'story'
            );
          }
        } else {
          draft.pet.hunger = Math.max(0, draft.pet.hunger - 40);
          draft.pet.trust = Math.min(100, draft.pet.trust + 10);
          draft.pet.mood = 'content';
          if (!startPetEvent(draft, 'feedInteraction', 'CAT_EATS_TUNA')) {
            addLog(draft, `${draft.pet.name} devours the tuna instantly.`, 'story');
            draft.resources.sanity = Math.min(100, draft.resources.sanity + 5);
          }
        }
      } else if (itemId === 'vending_sardines' || itemId === 'tuna') {
        draft.pet.hunger = Math.max(0, draft.pet.hunger - 30);
        draft.pet.trust = Math.min(100, draft.pet.trust + 5);
        draft.pet.mood = 'content';
      } else {
        addLog(draft, `${draft.pet.name} sniffs it and looks offended.`, 'story');
        draft.pet.trust = Math.max(0, draft.pet.trust - 1);
      }

      if (typeof stock === 'number') {
        (draft.resources[resourceKey] as number) = stock - 1;
      }

      draft.pet.cooldowns.feed = now + 1000 * 60 * 60; // 1 hour cooldown
      break;
    }

    case 'PLAY_WITH_CAT': {
      const now = Date.now();
      if (now < draft.pet.cooldowns.play) {
        addLog(draft, `${draft.pet.name} ignores the red dot. He has seen it before.`, 'warning');
        return;
      }
      if (action.payload.itemId !== 'laser_pointer' || !draft.inventory.laser_pointer) return;
      if (draft.pet.location === 'VOID') {
        addLog(
          draft,
          `The red dot crosses an empty floor. Something, somewhere, is still watching it.`
        );
        return;
      }

      if (draft.resources.sanity < 30) {
        addLog(
          draft,
          `${draft.pet.name} chases the dot into the shadow under the wing. The dot does not come back out. Neither, for a minute, does he.`,
          'story'
        );
        draft.resources.sanity = Math.max(0, draft.resources.sanity - 3);
        draft.pet.mood = 'agitated';
      } else {
        const inSpot = isInFavouriteSpot(draft.pet);
        addLog(
          draft,
          `${draft.pet.name} hunts the red dot across the floor with total seriousness. You forget the clock for a while.` +
            (inSpot ? ' He brings it back to his spot every time.' : ''),
          'story'
        );
        draft.resources.focus = Math.min(100, draft.resources.focus + 10 + (inSpot ? 5 : 0));
        draft.pet.mood = 'curious';
      }
      draft.pet.trust = Math.min(100, draft.pet.trust + 3);
      draft.pet.cooldowns.play = now + 1000 * 60 * 10; // 10 min cooldown
      break;
    }

    case 'PET_RANDOM_MOVE': {
      // In the VOID he does not move, get hungry, or nap. PET_TICK brings him back.
      if (draft.pet.location === 'VOID') break;
      const roll = Math.random();
      draft.pet.hunger = Math.min(100, draft.pet.hunger + 0.5);

      if (draft.pet.flags.isSleeping) {
        // A sleeping cat stays put; one call in three he wakes.
        if (roll < 0.33) draft.pet.flags.isSleeping = false;
        break;
      }

      if (roll < 0.2) {
        // 20% chance to move if this action is called (caller controls frequency)
        const pull = Math.random();
        const newLoc =
          pull < FAVOURITE_SPOT_PULL
            ? getFavouriteSpot(draft.pet)
            : LOCATIONS[Math.floor(Math.random() * LOCATIONS.length) % LOCATIONS.length];
        if (newLoc !== draft.pet.location) {
          draft.pet.location = newLoc;
        }
      } else if (roll < 0.3 && draft.pet.hunger < 60) {
        // A fed cat naps.
        draft.pet.flags.isSleeping = true;
      }

      // He stares at what the player is starting to see.
      draft.pet.flags.isStaringAtNothing = draft.resources.sanity < 40;

      if (!draft.pet.flags.foundGift && draft.pet.trust >= GIFT_TRUST && Math.random() < 0.05) {
        draft.pet.flags.foundGift = 'kardexFragments';
      }
      break;
    }

    case 'PET_TICK': {
      petTick(draft, action.payload);
      break;
    }
  }
});

/**
 * Time-driven life: mood drift, the daily visit, and the VOID. Rates are per
 * real second so the tick frequency does not matter.
 */
const petTick = (draft: PetSliceState, { delta, day, now = Date.now() }: PetTickPayload) => {
  const pet = draft.pet;
  const seconds = Math.max(0, delta) / 1000;

  // The VOID: coming back.
  if (pet.location === 'VOID') {
    const returnAt = pet.voidReturnAt ?? 0;
    if (now >= returnAt) {
      returnFromVoid(draft);
    } else if (Math.random() < seconds / 120) {
      // About once in two minutes of absence, something answers for him.
      const echo = fillPetText(pick(PET_VOID_ECHOES), pet.name);
      if (!draft.logs.some((l) => l.text === echo)) addLog(draft, echo, 'story');
    }
    return;
  }

  // Mood drift.
  if (Math.random() < MOOD_DRIFT_RATE * seconds) {
    // Mostly towards how he is kept; sometimes because he is a cat.
    pet.mood = Math.random() < 0.75 ? moodTarget(draft) : pick(PET_MOODS);
  }

  if (!pet.flags.hasMet) return;

  // Daily visit. A save that never had one starts counting from today.
  if (pet.lastVisitDay === undefined) {
    pet.lastVisitDay = day;
  } else if (day > pet.lastVisitDay) {
    pet.lastVisitDay = day;
    dailyVisit(draft);
  }

  // The VOID: going.
  if (
    !pet.flags.isSleeping &&
    !pet.flags.foundGift &&
    pet.trust >= VOID_MIN_TRUST &&
    Math.random() < VOID_DEPARTURE_RATE * seconds
  ) {
    addLog(draft, fillPetText(pick(PET_VOID_DEPARTURES), pet.name), 'story');
    pet.location = 'VOID';
    pet.voidReturnAt =
      now + VOID_MIN_ABSENCE_MS + Math.random() * (VOID_MAX_ABSENCE_MS - VOID_MIN_ABSENCE_MS);
  }
};

const dailyVisit = (draft: PetSliceState) => {
  const pet = draft.pet;
  if (pet.trust < VISIT_MIN_TRUST || getPetMood(pet) === 'aloof') {
    addLog(draft, fillPetText(pick(PET_SNUB_LINES), pet.name), 'info');
    return;
  }
  const pool = PET_DAILY_VISITS.filter((v) => pet.trust >= (v.minTrust ?? 0));
  const visit = pick(pool);
  addLog(draft, fillPetText(visit.text, pet.name), 'story');
  for (const [key, amount] of Object.entries(visit.reward)) {
    const k = key as keyof typeof visit.reward;
    const current = draft.resources[k] || 0;
    draft.resources[k] =
      k === 'sanity' || k === 'focus' ? Math.min(100, current + amount) : current + amount;
  }
};

const returnFromVoid = (draft: PetSliceState) => {
  const pet = draft.pet;
  const visits = pet.voidVisits ?? 0;
  const spot = getFavouriteSpot(pet);
  const ret = PET_VOID_RETURNS[Math.min(visits, PET_VOID_RETURNS.length - 1)];

  pet.location = spot;
  pet.voidReturnAt = null;
  pet.voidVisits = visits + 1;
  pet.mood = 'aloof';
  pet.flags.isStaringAtNothing = false;

  addLog(draft, fillPetText(ret.text, pet.name, PET_LOCATION_NAMES[spot]), 'story');
  draft.resources.kardexFragments = (draft.resources.kardexFragments || 0) + 1;
  draft.resources.sanity = Math.min(100, draft.resources.sanity + 3);
  if (draft.flags) {
    if (!draft.flags.storyFlags) draft.flags.storyFlags = {};
    draft.flags.storyFlags.fod_void_seen = true;
    draft.flags.storyFlags[ret.storyFlag] = true;
  }
};
