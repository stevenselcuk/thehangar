import { produce } from 'immer';

import { getReaction } from '../../data/chemicalInteractions.ts';
import { MASTER_ARC_LOGS, MASTER_ARC_NOTES_STAGE, MASTER_FLAGS } from '../../data/arcs.ts';
import { ACTION_LOGS, MASTER_LORE, TOOLROOM_MASTER_DIALOUGE } from '../../data/flavor.ts';
import { DURABLE_KIT_IDS } from '../../data/items.ts';
import { addLogToDraft } from '../../services/logService.ts';
import { Inventory, LogMessage, ResourceState, RotableItem } from '../../types.ts';

/**
 * Inventory Slice - Manages toolroom, rotables, and equipment
 *
 * Handles:
 * - Rotable lifecycle (register, repair, harvest, dispose)
 * - Tool checkout and condition management
 * - Consumable dispensing
 * - Paint mixing and sonic cleaning
 * - Calibration minigame state
 * - Toolroom Master interactions
 */

// ===== STATE INTERFACE =====

export interface InventorySliceState {
  inventory: Inventory;
  personalInventory: Record<string, number>;
  rotables: RotableItem[];
  toolConditions: Record<string, number>;
  flags: {
    toolroomMasterPissed: boolean;
    activeComponentFailure: string | null;
    toolroomMasterArcStage: number;
    storyFlags: Record<string, boolean>;
  };
  resources: ResourceState;
  hfStats: {
    noiseExposure: number;
    socialStress: number;
    efficiencyBoost: number;
    toolroomMasterCooldown: number;
  };
  calibrationMinigame: {
    active: boolean;
    toolId: string | null;
    toolLabel: string | null;
  };
  activeEvent: unknown | null;
  stats: {
    rotablesRepaired: number;
  };
  logs: LogMessage[];
  toolroom: {
    status: 'OPEN' | 'CLOSED' | 'AUDIT' | 'LUNCH';
    unavailableTools: string[];
    nextStatusChange: number;
  };
}

// ===== ACTION TYPES =====

export type InventoryAction =
  | { type: 'HARVEST_ROTABLE'; payload: { rotableId: string } }
  | { type: 'DISPOSE_ROTABLE'; payload: { rotableId: string } }
  | { type: 'REPAIR_ROTABLE'; payload: { rotableId: string } }
  | { type: 'GET_TOOLROOM_ITEM'; payload: { key: string; label: string; pn: string } }
  | { type: 'RETURN_TOOLROOM_ITEM'; payload: { key: string; label: string } }
  | {
      type: 'DISPENSE_CONSUMABLE';
      payload: { id: string; label: string; unit: string; cost: number };
    }
  | { type: 'USE_ITEM'; payload: { id: string; label: string } }
  | { type: 'REGISTER_ROTABLE'; payload: { label: string; pn: string } }
  | { type: 'MIX_PAINT'; payload: Record<string, unknown> }
  | { type: 'SONIC_CLEAN'; payload: Record<string, unknown> }
  | { type: 'REPAIR_TOOL'; payload: { id: string; label: string } }
  | { type: 'START_CALIBRATION_MINIGAME'; payload: { key: string; label: string } }
  | {
      type: 'FINISH_CALIBRATION_MINIGAME';
      payload: { toolId: string; result: 'perfect' | 'good' | 'fail' };
    }
  | { type: 'ASK_MASTER_LORE'; payload: Record<string, unknown> }
  | { type: 'TOOLROOM_MASTER_TALK'; payload: Record<string, unknown> }
  | {
      type: 'UPDATE_TOOLROOM_STATUS';
      payload: { status: 'OPEN' | 'CLOSED' | 'AUDIT' | 'LUNCH'; nextChange: number };
    }
  | { type: 'NPC_TOOL_ACTION'; payload: { toolId: string; action: 'CHECKOUT' | 'RETURN' } }
  | { type: 'SORT_HARDWARE'; payload?: Record<string, unknown> }
  | { type: 'MIX_CHEMICALS'; payload: { ingredients: string[] } };

// ===== HELPER FUNCTIONS =====

/**
 * Generate a random serial number
 */
export const generateSerialNumber = (): string => {
  return `SN-${Math.random().toString(36).substr(2, 8).toUpperCase()}`;
};

/**
 * Check if a rotable should be untraceable (5% chance)
 */
export const isUntraceableRotable = (): boolean => {
  return Math.random() < 0.05;
};

/**
 * Check if a rotable should be red-tagged (8% chance)
 */
export const isRedTaggedRotable = (): boolean => {
  return Math.random() < 0.08;
};

/**
 * Calculate random titanium yield from harvesting (10-24)
 */
export const calculateTitaniumYield = (): number => {
  return 10 + Math.floor(Math.random() * 15);
};

/**
 * Calculate random fiberglass yield from harvesting (5-14)
 */
export const calculateFiberglassYield = (): number => {
  return 5 + Math.floor(Math.random() * 10);
};

/**
 * Get random lore from Toolroom Master
 */
export const getRandomMasterLore = (): string => {
  return MASTER_LORE[Math.floor(Math.random() * MASTER_LORE.length)];
};

/**
 * Get random dialogue from Toolroom Master
 */
export const getRandomMasterDialogue = (): string => {
  return TOOLROOM_MASTER_DIALOUGE[Math.floor(Math.random() * TOOLROOM_MASTER_DIALOUGE.length)];
};

// ===== REDUCER =====

export const inventoryReducer = produce((draft: InventorySliceState, action: InventoryAction) => {
  const addLog = (
    text: string,
    type: 'info' | 'warning' | 'error' | 'story' | 'vibration' | 'levelup' = 'info'
  ) => {
    addLogToDraft(draft.logs, text, type, Date.now());
  };

  switch (action.type) {
    case 'HARVEST_ROTABLE': {
      const { rotableId } = action.payload;
      draft.rotables = draft.rotables.filter((r) => r.id !== rotableId);
      draft.resources.titanium += calculateTitaniumYield();
      draft.resources.fiberglass += calculateFiberglassYield();
      addLog(ACTION_LOGS.HARVEST_SUCCESS, 'story');
      break;
    }

    case 'DISPOSE_ROTABLE': {
      const { rotableId } = action.payload;
      if (draft.resources.credits >= 500) {
        draft.resources.credits -= 500;
        draft.rotables = draft.rotables.filter((r) => r.id !== rotableId);
        draft.resources.suspicion = Math.max(0, draft.resources.suspicion - 25);
        addLog(ACTION_LOGS.DISPOSE_SUCCESS, 'story');
      } else {
        addLog(
          "The Master scoffs. 'My services aren't cheap. Come back when you have the credits.'",
          'warning'
        );
      }
      break;
    }

    case 'REPAIR_ROTABLE': {
      const { rotableId } = action.payload;
      const rotableToRepair = draft.rotables.find((r) => r.id === rotableId);

      if (rotableToRepair && draft.resources.alclad >= 50 && draft.resources.credits >= 25) {
        draft.resources.alclad -= 50;
        draft.resources.credits -= 25;
        draft.rotables = draft.rotables.map((r) =>
          r.id === rotableId ? { ...r, condition: 100 } : r
        );
        addLog(`REPAIRED: ${rotableToRepair.label} brought back to optimal condition.`, 'story');

        // Clear component failure event if this was the failed component
        if (draft.flags.activeComponentFailure === rotableId) {
          draft.flags.activeComponentFailure = null;
          draft.activeEvent = null;
          addLog(`Operational drag on ${rotableToRepair.label} has been eliminated.`, 'info');
        }

        draft.stats.rotablesRepaired += 1;
      } else {
        addLog('REPAIR FAILED: Insufficient resources.', 'error');
        // Note: Focus refund handled by cost validation in caller
      }
      break;
    }

    case 'GET_TOOLROOM_ITEM': {
      const { key, label, pn } = action.payload;

      if (draft.toolroom.status !== 'OPEN') {
        addLog(`Toolroom is ${draft.toolroom.status}. Cannot check out tools.`, 'warning');
        return;
      }

      if (draft.toolroom.unavailableTools.includes(key)) {
        addLog(`Item ${label} is currently checked out by another technician.`, 'warning');
        return;
      }

      if (key) {
        (draft.inventory as unknown as Record<string, unknown>)[key] = true;
        draft.toolConditions[key] = 100;
        addLog(`CHECK-OUT: ${label}. (P/N: ${pn}). Master signed the tag.`, 'info');
      }
      break;
    }

    case 'RETURN_TOOLROOM_ITEM': {
      const { key, label } = action.payload;

      if (draft.toolroom.status !== 'OPEN') {
        addLog(`Toolroom is ${draft.toolroom.status}. Cannot return tools.`, 'warning');
        return;
      }

      if (key && (draft.inventory as unknown as Record<string, unknown>)[key]) {
        // Remove from inventory
        delete (draft.inventory as unknown as Record<string, unknown>)[key];
        // We don't necessarily need to delete from toolConditions as checkout resets it to 100
        addLog(`RETURNED: ${label}. Tag cleared.`, 'info');
      } else {
        addLog(`Error: You don't have ${label} to return.`, 'error');
      }
      break;
    }

    case 'DISPENSE_CONSUMABLE': {
      const { id, label, unit, cost } = action.payload;
      if (DURABLE_KIT_IDS.has(id)) {
        const kit = draft.inventory as unknown as Record<string, boolean>;
        if (kit[id]) {
          addLog(`You already have ${label}.`, 'warning');
        } else if (draft.resources.credits >= cost) {
          draft.resources.credits -= cost;
          kit[id] = true;
          addLog(`DISPENSED: ${label}. Added to your kit.`, 'info');
        } else {
          addLog('CREDIT LIMIT EXCEEDED.', 'error');
        }
        break;
      }
      if (draft.resources.credits >= cost) {
        draft.resources.credits -= cost;
        const currentAmount =
          ((draft.resources as unknown as Record<string, unknown>)[id] as number) || 0;
        (draft.resources as unknown as Record<string, unknown>)[id] = currentAmount + 1;
        addLog(`DISPENSED: ${label}. 1 ${unit} added to kit.`, 'info');
      } else {
        addLog('CREDIT LIMIT EXCEEDED.', 'error');
        // Note: Focus refund handled by cost validation in caller
      }
      break;
    }

    case 'USE_ITEM': {
      const { id, label } = action.payload;
      // Check if item exists
      // TS cast hack because draft.resources is strictly typed but we treat consumables dynamically sometimes
      const currentAmount =
        ((draft.resources as unknown as Record<string, unknown>)[id] as number) || 0;

      if (currentAmount > 0) {
        // Remove one
        (draft.resources as unknown as Record<string, unknown>)[id] = currentAmount - 1;

        // Apply effects
        let used = false;

        if (id === 'paracetamol') {
          addLog('You take a Paracetamol. The headache subsides slightly.', 'info');
          draft.resources.health = Math.min(100, draft.resources.health + 5);
          used = true;
        } else if (id === 'ibuprofen') {
          addLog('You take an Ibuprofen. The swelling in your joints decreases.', 'info');
          draft.resources.health = Math.min(100, draft.resources.health + 10);
          used = true;
        } else if (id === 'naproxen') {
          addLog('You take a Naproxen. You feel tougher.', 'info');
          draft.resources.health = Math.min(100, draft.resources.health + 15);
          used = true;
        } else if (id === 'ketamine') {
          addLog('You inject the Ketamine. The hangar dissolves into geometry.', 'vibration');
          draft.resources.health = Math.min(100, draft.resources.health + 50);
          draft.resources.sanity = Math.max(0, draft.resources.sanity - 20);
          draft.resources.focus = Math.max(0, draft.resources.focus - 20);
          used = true;
        } else if (id === 'firstAidKit') {
          addLog('You apply the First Aid Kit. Bandages, antiseptic, instant ice.', 'info');
          draft.resources.health = Math.min(100, draft.resources.health + 25);
          used = true;
        }

        if (!used) {
          addLog(`You used ${label}, but nothing happened.`, 'warning');
        }
      } else {
        addLog(`You don't have any ${label}.`, 'warning');
      }
      break;
    }

    case 'REGISTER_ROTABLE': {
      const { label, pn } = action.payload;
      const isSus = isUntraceableRotable();
      const isRed = isRedTaggedRotable();
      const newSN = isSus ? 'UNTRACEABLE' : generateSerialNumber();

      const newRotable: RotableItem = {
        id: Math.random().toString(36),
        label,
        pn,
        sn: newSN,
        condition: isRed ? 0 : 100,
        isInstalled: false,
        isUntraceable: isSus,
        isRedTagged: isRed,
        history: [],
        manufactureDate: Date.now(),
      };

      draft.rotables.push(newRotable);

      if (isRed) {
        addLog(`RED TAG: ${label} acquired. It's beyond repair.`, 'error');
      } else if (isSus) {
        addLog(ACTION_LOGS.UNTRACEABLE_FOUND, 'vibration');
        draft.resources.suspicion += 15;
      } else {
        addLog(`REGISTERED: ${label} (S/N: ${newSN})`, 'info');
      }
      break;
    }

    case 'MIX_PAINT': {
      if (draft.resources.mek >= 1) {
        draft.resources.mek -= 1;
        draft.inventory.mixedTouchUpPaint = 100;
        addLog(ACTION_LOGS.MIX_PAINT, 'warning');
        draft.hfStats.noiseExposure += 5;
      } else {
        addLog('ERROR: MEK SOLVENT DEPLETED.', 'error');
      }
      break;
    }

    case 'SONIC_CLEAN': {
      if (draft.inventory.sonicCleaner) {
        addLog(ACTION_LOGS.SONIC_CLEAN, 'vibration');
        draft.hfStats.socialStress += 10;
        draft.resources.experience += 50;
      }
      break;
    }

    case 'REPAIR_TOOL': {
      const { id, label } = action.payload;
      if (draft.resources.alclad >= 30) {
        draft.resources.alclad -= 30;
        draft.toolConditions[id] = 100;
        addLog(`Serviced: ${label}. Calibration verified.`, 'info');
      }
      break;
    }

    case 'START_CALIBRATION_MINIGAME': {
      const { key, label } = action.payload;
      if (draft.resources.credits >= 40) {
        draft.resources.credits -= 40;
        draft.calibrationMinigame = {
          active: true,
          toolId: key,
          toolLabel: label,
        };
      }
      break;
    }

    case 'FINISH_CALIBRATION_MINIGAME': {
      const { toolId, result } = action.payload;
      draft.calibrationMinigame = {
        active: false,
        toolId: null,
        toolLabel: null,
      };

      // A cylinder of calibration gas turns a good reading into a perfect one.
      let reading = result;
      if (reading === 'good' && (draft.resources.calibrationGas || 0) > 0) {
        draft.resources.calibrationGas -= 1;
        addLog(
          'You bleed the calibration gas through the line. The reading settles dead on.',
          'info'
        );
        reading = 'perfect';
      }

      if (reading === 'perfect') {
        addLog(ACTION_LOGS.CALIBRATION_PERFECT, 'levelup');
        draft.toolConditions[toolId] = 100;
        draft.hfStats.efficiencyBoost = 30000;
      } else if (reading === 'good') {
        addLog(ACTION_LOGS.CALIBRATION_GOOD, 'info');
        draft.toolConditions[toolId] = 100;
      } else {
        addLog(ACTION_LOGS.CALIBRATION_FAIL, 'error');
        // The pressure standard catches the drift early: less damage.
        const damage = draft.inventory.pressureStandard ? 10 : 25;
        draft.toolConditions[toolId] = Math.max(0, draft.toolConditions[toolId] - damage);
        if (draft.inventory.referenceTransducer) {
          // A reference reading shows the Master the tool was off before you touched it.
          addLog(
            "You show the Master the reference transducer's reading. He grunts. Not your fault, this time.",
            'info'
          );
        } else {
          draft.flags.toolroomMasterPissed = true;
          draft.hfStats.toolroomMasterCooldown = 300000; // 5 minutes
        }
      }
      break;
    }

    case 'ASK_MASTER_LORE': {
      if (!draft.flags.toolroomMasterPissed) {
        // His arc (data/arcs.ts): the old stories in order, then Hemlock's notes.
        const stage = draft.flags.toolroomMasterArcStage || 0;
        if (stage < MASTER_ARC_NOTES_STAGE) {
          addLog(MASTER_LORE[stage], 'story');
          draft.flags.toolroomMasterArcStage = stage + 1;
        } else if (stage === MASTER_ARC_NOTES_STAGE) {
          if (draft.flags.storyFlags?.[MASTER_FLAGS.queriedHemlock]) {
            addLog(MASTER_ARC_LOGS.NOTES, 'story');
            draft.flags.storyFlags = { ...draft.flags.storyFlags, [MASTER_FLAGS.notes]: true };
            draft.flags.toolroomMasterArcStage = stage + 1;
          } else {
            addLog(MASTER_ARC_LOGS.NOT_YET, 'story');
          }
        } else {
          addLog(getRandomMasterLore(), 'story');
        }
      } else {
        addLog(
          'The Master just glares at you and goes back to polishing a wrench. Probably best to leave him be.',
          'info'
        );
        // Note: Focus refund handled by cost validation in caller
      }
      break;
    }

    case 'TOOLROOM_MASTER_TALK': {
      const dialogue = getRandomMasterDialogue();
      addLog(dialogue, 'info');
      draft.resources.sanity = Math.min(100, draft.resources.sanity + 2);
      break;
    }

    case 'UPDATE_TOOLROOM_STATUS': {
      const { status, nextChange } = action.payload;
      draft.toolroom.status = status;
      draft.toolroom.nextStatusChange = nextChange;

      let msg = '';
      switch (status) {
        case 'CLOSED':
          msg = 'Toolroom is now CLOSED.';
          break;
        case 'AUDIT':
          msg = 'Toolroom is under AUDIT. No issues or returns.';
          break;
        case 'LUNCH':
          msg = 'Master is at LUNCH. Come back later.';
          break;
        case 'OPEN':
          msg = 'Toolroom is OPEN for business.';
          break;
      }
      addLog(msg, status === 'OPEN' ? 'info' : 'warning');
      break;
    }

    case 'NPC_TOOL_ACTION': {
      const { toolId, action: toolAction } = action.payload;
      if (toolAction === 'CHECKOUT') {
        if (!draft.toolroom.unavailableTools.includes(toolId)) {
          draft.toolroom.unavailableTools.push(toolId);
        }
      } else {
        draft.toolroom.unavailableTools = draft.toolroom.unavailableTools.filter(
          (id) => id !== toolId
        );
      }
      break;
    }

    case 'SORT_HARDWARE': {
      if (draft.resources.focus < 20) {
        addLog('Focus too low to sort hardware.', 'warning');
        return;
      }
      draft.resources.focus -= 20;

      const roll = Math.random();
      if (roll < 0.2) {
        addLog(
          'You separate the AN3 bolts from the AN4s. One of them is warm to the touch.',
          'story'
        );
        draft.resources.experience += 100;
        draft.resources.credits += 10;
      } else if (roll < 0.4) {
        addLog(
          'You organize the washers. You find a human tooth mixed in with the spacers. You ignore it.',
          'vibration'
        );
        draft.resources.experience += 120;
        draft.resources.credits += 10;
        draft.resources.sanity = Math.max(0, draft.resources.sanity - 5);
      } else if (roll < 0.6) {
        addLog(
          'The Master nods as you align the wrenches. The shadows under the workbench seem to recede slightly.',
          'story'
        );
        draft.resources.experience += 110;
        draft.resources.credits += 15;
      } else if (roll < 0.8) {
        addLog('You count the rivets. 50... 51... 50... 49? You stop counting.', 'vibration');
        draft.resources.experience += 100;
        draft.resources.credits += 10;
        draft.resources.sanity = Math.max(0, draft.resources.sanity - 2);
      } else {
        addLog(
          "Sorting the scrap bin. You find a piece of fuselage with your name scratched into it. It's an old scratch.",
          'story'
        );
        draft.resources.experience += 150;
        draft.resources.credits += 10;
        draft.resources.sanity = Math.max(0, draft.resources.sanity - 10);
      }
      break;
    }

    case 'MIX_CHEMICALS': {
      const { ingredients } = action.payload;
      if (ingredients.length !== 2) {
        addLog('You need exactly two ingredients to mess around with chemistry.', 'warning');
        return;
      }

      const [itemA, itemB] = ingredients;
      // Check resources
      // Assuming ingredients are resource keys like 'skydrol', 'mek'
      // Need a way to map them or assume they match resource keys or inventory keys

      const reaction = getReaction(itemA, itemB);

      if (reaction) {
        addLog(`REACTION: ${reaction.description}`, 'warning');
        if (reaction.audio) {
          // Play audio if we had a system
        }

        // Apply effects
        if (reaction.effects) {
          Object.entries(reaction.effects).forEach(([key, val]) => {
            // TS hack for dynamic key access on draft.resources
            const resKey = key as keyof typeof draft.resources;
            if (resKey in draft.resources && typeof val === 'number') {
              (draft.resources as unknown as Record<string, number>)[resKey] += val;
            }
          });
        }

        if (reaction.result === 'ELDRITCH_BIRTH') {
          draft.resources.contaminatedSkydrol = (draft.resources.contaminatedSkydrol || 0) + 10;
          addLog('You have created... something. It is now in the contaminated storage.', 'story');
        }
      } else {
        addLog('Nothing happened. Boring.', 'info');
      }
      break;
    }
  }
});
