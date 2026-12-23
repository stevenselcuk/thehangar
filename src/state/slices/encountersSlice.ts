import { produce } from 'immer';
import { JANITOR_ARC_FINAL, JANITOR_ARC_LOGS, JANITOR_FLAGS } from '../../data/arcs.ts';
import { ACTION_LOGS } from '../../data/flavor.ts';
import { addLogToDraft } from '../../services/logService.ts';
import { GameState } from '../../types.ts';
import { createEventFromTemplate } from './eventsSlice.ts';

/**
 * encountersSlice.ts - Special Encounters Domain
 *
 * Handles:
 * - Sedan observation (The Suits' vehicle)
 * - Janitor interactions
 *
 * State mutations:
 * - resources (experience, sanity, suspicion)
 * - inventory (foundRetiredIDCard)
 * - flags (isAfraid, janitorPresent)
 * - hfStats (fearTimer)
 * - logs array
 */

// ==================== TYPE DEFINITIONS ====================

export interface EncountersSliceState {
  resources: GameState['resources'];
  inventory: GameState['inventory'];
  flags: GameState['flags'];
  hfStats: GameState['hfStats'];
  logs: GameState['logs'];
  activeEvent: GameState['activeEvent'];
}

export type EncountersAction =
  | { type: 'OBSERVE_SEDAN'; payload: Record<string, unknown> }
  | { type: 'JANITOR_INTERACTION'; payload: Record<string, unknown> };

// ==================== REDUCER ====================

export const encountersReducer = (
  state: EncountersSliceState,
  action: EncountersAction
): EncountersSliceState => {
  return produce(state, (draft) => {
    const addLog = (
      text: string,
      type: 'info' | 'warning' | 'error' | 'story' | 'levelup' | 'vibration' | 'flavor' = 'info'
    ) => {
      addLogToDraft(draft.logs, text, type, Date.now());
    };

    switch (action.type) {
      case 'OBSERVE_SEDAN': {
        const event = createEventFromTemplate('story_event', 'EVENT_BLACK_SEDAN_OBSERVE');
        if (event) {
          draft.activeEvent = event;
          draft.resources.suspicion = Math.min(100, draft.resources.suspicion + 5);
          draft.resources.experience += 150;
          addLog('You focus your lens on the black sedan...', 'story');
        } else {
          addLog('The sedan is gone.', 'info');
        }
        break;
      }

      case 'JANITOR_INTERACTION': {
        // Each meeting moves the Janitor's arc on by one stage (data/arcs.ts).
        draft.flags.janitorPresent = false;
        const stage = draft.flags.janitorArcStage || 0;
        const storyFlags = draft.flags.storyFlags;

        if (stage === 0) {
          addLog(ACTION_LOGS.JANITOR_GIVES_HINT, 'story');
          draft.flags.janitorArcStage = 1;
        } else if (stage === 1) {
          if (draft.inventory.foundRetiredIDCard) {
            addLog(JANITOR_ARC_LOGS.KNOWS_CARD, 'story');
          } else {
            addLog(ACTION_LOGS.JANITOR_GIVES_ITEM, 'story');
            draft.inventory.foundRetiredIDCard = true;
          }
          draft.flags.janitorArcStage = 2;
        } else if (stage === 2) {
          if (!storyFlags[JANITOR_FLAGS.readPersonnelLog]) {
            addLog(JANITOR_ARC_LOGS.WAITING, 'story');
          } else {
            // He has seen you read it. Now he lets you see what he sees.
            addLog(ACTION_LOGS.JANITOR_STARES, 'vibration');
            draft.resources.sanity = Math.max(1, draft.resources.sanity - 25);
            draft.flags.isAfraid = true;
            draft.hfStats.fearTimer = 45000;
            draft.flags.janitorArcStage = 3;
          }
        } else if (stage === 3) {
          addLog(JANITOR_ARC_LOGS.FAREWELL, 'story');
          draft.flags.storyFlags = { ...storyFlags, [JANITOR_FLAGS.farewell]: true };
          draft.resources.sanity = Math.min(100, draft.resources.sanity + 10);
          draft.flags.janitorArcStage = JANITOR_ARC_FINAL;
        } else {
          addLog(JANITOR_ARC_LOGS.GONE, 'info');
        }
        break;
      }
    }
  });
};
