import { produce } from 'immer';
import { petEvents } from '../../data/petEvents.ts';
import { GameEvent, GameState, LogMessage, PetState } from '../../types';

export type PetAction =
  | { type: 'PET_CAT' }
  | { type: 'FEED_CAT'; payload: { itemId: string } }
  | { type: 'PLAY_WITH_CAT'; payload: { itemId: string } }
  | { type: 'CHECK_PET_STATUS' }
  | { type: 'PET_RANDOM_MOVE' };

interface PetSliceState {
  pet: PetState;
  inventory: GameState['inventory'];
  resources: GameState['resources'];
  logs: LogMessage[];
  activeEvent: GameState['activeEvent'];
}

const LOCATIONS: PetState['location'][] = ['HANGAR', 'OFFICE', 'CANTEEN', 'TOOLROOM'];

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
        if (roll < 0.6) {
          addLog(draft, `You pet ${draft.pet.name}, and his fur is coarse but warm.`, 'story');
          draft.resources.sanity = Math.min(100, draft.resources.sanity + 5);
        } else if (roll < 0.9 && startPetEvent(draft, 'petInteraction')) {
          // The scene's choice carries the sanity and focus effects.
        } else if (roll < 0.9) {
          addLog(
            draft,
            `You pet ${draft.pet.name}, and he vibrates at a frequency that makes your teeth itch.`,
            'story'
          );
          draft.resources.sanity = Math.max(0, draft.resources.sanity - 2);
          draft.resources.suspicion = Math.max(0, draft.resources.suspicion - 1);
        } else {
          addLog(draft, `${draft.pet.name} nips at your hand.`, 'story');
        }
        draft.pet.trust = Math.min(100, draft.pet.trust + 2);
      }

      draft.pet.cooldowns.pet = now + 1000 * 60 * 5; // 5 min cooldown
      break;
    }

    case 'FEED_CAT': {
      const { itemId } = action.payload;
      const now = Date.now();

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
          if (!startPetEvent(draft, 'feedInteraction', 'CAT_EATS_TUNA')) {
            addLog(draft, `${draft.pet.name} devours the tuna instantly.`, 'story');
            draft.resources.sanity = Math.min(100, draft.resources.sanity + 5);
          }
        }
      } else if (itemId === 'vending_sardines' || itemId === 'tuna') {
        draft.pet.hunger = Math.max(0, draft.pet.hunger - 30);
        draft.pet.trust = Math.min(100, draft.pet.trust + 5);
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

      if (draft.resources.sanity < 30) {
        addLog(
          draft,
          `${draft.pet.name} chases the dot into the shadow under the wing. The dot does not come back out. Neither, for a minute, does he.`,
          'story'
        );
        draft.resources.sanity = Math.max(0, draft.resources.sanity - 3);
      } else {
        addLog(
          draft,
          `${draft.pet.name} hunts the red dot across the floor with total seriousness. You forget the clock for a while.`,
          'story'
        );
        draft.resources.focus = Math.min(100, draft.resources.focus + 10);
      }
      draft.pet.trust = Math.min(100, draft.pet.trust + 3);
      draft.pet.cooldowns.play = now + 1000 * 60 * 10; // 10 min cooldown
      break;
    }

    case 'PET_RANDOM_MOVE': {
      const roll = Math.random();
      draft.pet.hunger = Math.min(100, draft.pet.hunger + 0.5);

      if (draft.pet.flags.isSleeping) {
        // A sleeping cat stays put; one call in three he wakes.
        if (roll < 0.33) draft.pet.flags.isSleeping = false;
        break;
      }

      if (roll < 0.2) {
        // 20% chance to move if this action is called (caller controls frequency)
        const newLoc = LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)];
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
  }
});
