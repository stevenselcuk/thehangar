import { produce } from 'immer';
import { AIRFRAME_CHECK_TASKS, aircraftData } from '../../data/aircraft.ts';
import { aircraftScenarios } from '../../data/aircraftScenarios.ts'; // Added import
import { ACTION_LOGS } from '../../data/flavor.ts';
import { checkComponentSynergy } from '../../logic/componentLogic.ts';
import { addLogToDraft } from '../../services/logService.ts';
import { ActiveAircraft, AircraftType, ChemicalProcess, GameState } from '../../types.ts';

// ==================== TYPE DEFINITIONS ====================

export interface AircraftSliceState {
  activeAircraft: GameState['activeAircraft'];
  resources: GameState['resources'];
  inventory: GameState['inventory'];
  personalInventory: Record<string, number>;
  flags: GameState['flags'];
  hfStats: GameState['hfStats'];
  logs: GameState['logs'];
  activeScenario: GameState['activeScenario']; // Added
  activeChemicalProcess: ChemicalProcess | null;
  rotables: GameState['rotables']; // Added for access to installed components
}

export type AircraftAction =
  | { type: 'GET_NEW_AIRCRAFT_TASK'; payload: Record<string, unknown> }
  | {
      type: 'AIRCRAFT_ACTION';
      payload: {
        aircraftId: string;
        actionType: string;
        triggerEvent?: (type: string, id?: string) => void;
      };
    }
  | {
      type: 'RESOLVE_SCENARIO';
      payload: { choiceIndex: number; triggerEvent?: (type: string, id?: string) => void };
    } // Added
  | { type: 'SERVICE_LAVATORY'; payload: Record<string, unknown> }
  | { type: 'SMALL_TALK_CABIN'; payload: { triggerEvent?: (type: string, id?: string) => void } }
  | { type: 'SMOKE_CIGARETTE'; payload: { triggerEvent?: (type: string, id?: string) => void } }
  | { type: 'DRINK_GALLEY_COFFEE'; payload: { triggerEvent?: (type: string, id?: string) => void } }
  | { type: 'SCAVENGE_GALLEYS'; payload: { triggerEvent?: (type: string, id?: string) => void } }
  | {
      type: 'WATCH_RUNWAY';
      payload: { triggerEvent?: (type: string, id?: string) => void } & Record<string, unknown>;
    }
  | { type: 'START_CHEMICAL_PROCESS'; payload: { component: string } }
  | {
      type: 'PERFORM_CHEMICAL_STEP';
      payload: { itemId: string; triggerEvent?: (type: string, id?: string) => void };
    }
  | { type: 'CHECK_CURE_PROGRESS'; payload: { timeDelta: number } }
  // New Actions
  | {
      type: 'RESEARCH_COMPONENT_HISTORY';
      payload: { rotableId: string; triggerEvent?: (type: string, id?: string) => void };
    }
  | {
      type: 'FABRICATE_PAPERWORK';
      payload: { rotableId: string; triggerEvent?: (type: string, id?: string) => void };
    }
  | {
      type: 'INSTALL_ROTABLE';
      payload: { rotableId: string };
    }
  | {
      type: 'REMOVE_ROTABLE';
      payload: { rotableId: string };
    }
  | {
      type: 'DOWNLOAD_DATA';
      payload: { type: 'FDR' | 'AIMS'; triggerEvent?: (type: string, id?: string) => void };
    }
  | {
      type: 'ANALYZE_DATA';
      payload: { triggerEvent?: (type: string, id?: string) => void };
    };

// ==================== HELPERS ====================

export const ROTABLE_INSTALL_FOCUS = 15;
export const ROTABLE_INSTALL_XP = 150;
/** Fitting a part with no paperwork to a live aircraft is noticed. */
export const UNTRACEABLE_INSTALL_SUSPICION = 8;

/**
 * Release the aircraft on the stand. Parts fitted to it go with it: they
 * are its parts now, not the shelf's.
 */
export const releaseActiveAircraft = (
  draft: AircraftSliceState,
  addLog: (text: string, type?: 'info' | 'story' | 'vibration') => void
) => {
  const tail = draft.activeAircraft?.id;
  draft.activeAircraft = null;
  if (!tail || !draft.rotables) return;
  const leaving = draft.rotables.filter((r) => r.isInstalled && r.installedOn === tail);
  if (leaving.length === 0) return;
  draft.rotables = draft.rotables.filter((r) => !(r.isInstalled && r.installedOn === tail));
  for (const r of leaving) {
    addLog(
      `${r.label} (S/N ${r.sn}) leaves with the aircraft. It is not your part any more.`,
      'info'
    );
  }
};

// ==================== REDUCER ====================

export const aircraftReducer = (
  state: AircraftSliceState,
  action: AircraftAction
): AircraftSliceState => {
  return produce(state, (draft) => {
    const addLog = (
      text: string,
      type: 'info' | 'warning' | 'error' | 'story' | 'levelup' | 'vibration' = 'info'
    ) => {
      addLogToDraft(draft.logs, text, type, Date.now());
    };

    switch (action.type) {
      case 'GET_NEW_AIRCRAFT_TASK': {
        if (draft.activeAircraft) break;

        const selectedAircraft = aircraftData[Math.floor(Math.random() * aircraftData.length)];

        const possibleTasks: ActiveAircraft['task'][] = ['TRANSIT_CHECK', 'DAILY_CHECK'];
        if (
          selectedAircraft.id === AircraftType.A330 ||
          selectedAircraft.id === AircraftType.B777_200ER
        ) {
          possibleTasks.push('ETOPS_CHECK');
        }

        const selectedTask = possibleTasks[Math.floor(Math.random() * possibleTasks.length)];

        draft.activeAircraft = { id: selectedAircraft.id, task: selectedTask };
        addLog(
          `ASSIGNMENT: Report to the ${selectedAircraft.name} to perform a ${selectedTask.replace(/_/g, ' ')}.`,
          'story'
        );
        break;
      }

      case 'AIRCRAFT_ACTION': {
        const { aircraftId, actionType, triggerEvent } = action.payload || {};
        const aircraft = aircraftData.find((a) => a.id === aircraftId);
        if (!aircraft) break;

        // Skip standard logic if scenario active (though UI should prevent this)
        if (draft.activeScenario) break;

        const baseRewards = {
          TRANSIT_CHECK: { xp: 120, credits: 25, alclad: 5, hours: 1 },
          DAILY_CHECK: { xp: 250, credits: 60, alclad: 10, hours: 2 },
          ETOPS_CHECK: { xp: 400, credits: 100, alclad: 0, suspicion: 5, hours: 4 },
          READ_FLIGHT_LOG: { xp: 60, credits: 0, alclad: 0, hours: 0 },
          READ_CABIN_LOG: { xp: 50, credits: 0, alclad: 0, hours: 0 },
        };

        const rewards = baseRewards[actionType as keyof typeof baseRewards];
        if (rewards) {
          draft.resources.experience += rewards.xp;
          draft.resources.credits += rewards.credits;
          draft.resources.alclad += rewards.alclad;
          if (rewards.hours > 0) {
            draft.resources.technicalLogbookHours += rewards.hours;
            addLog(
              `Logged ${rewards.hours} technical hour(s) working on the ${aircraft.name}.`,
              'info'
            );
          }
          if ('suspicion' in rewards && rewards.suspicion) {
            draft.resources.suspicion = Math.min(
              100,
              draft.resources.suspicion + rewards.suspicion
            );
          }
        }

        addLog(`${aircraft.name}: ${actionType.replace(/_/g, ' ')} complete.`, 'info');

        if (actionType === 'READ_FLIGHT_LOG' && aircraft.flightLogEntries.length > 0) {
          const logEntry =
            aircraft.flightLogEntries[Math.floor(Math.random() * aircraft.flightLogEntries.length)];
          addLog(logEntry, 'story');
        }

        if (actionType === 'READ_CABIN_LOG' && aircraft.cabinLogEntries.length > 0) {
          const logEntry =
            aircraft.cabinLogEntries[Math.floor(Math.random() * aircraft.cabinLogEntries.length)];
          addLog(logEntry, 'story');
        }

        if ((AIRFRAME_CHECK_TASKS as string[]).includes(actionType)) {
          // Scenario Trigger Logic
          const SCENARIO_CHANCE = 0.15; // 15% chance
          const acType = aircraft.id as AircraftType;
          if (
            !draft.activeScenario &&
            Math.random() < SCENARIO_CHANCE &&
            aircraftScenarios[acType] &&
            aircraftScenarios[acType].length > 0
          ) {
            const possibleScenarios = aircraftScenarios[acType];
            const chosenScenario =
              possibleScenarios[Math.floor(Math.random() * possibleScenarios.length)];

            // Check story flags? For now, no prerequisites on scenarios in data.
            draft.activeScenario = chosenScenario;
            // Don't clear activeAircraft yet inside scenario (wait for resolution? No, concurrent?)
            // Actually, scenario usually INTERRUPTS the flow.
            // But we already awarded rewards.
            // The scenario might happen "during" the check.
            // Let's keep activeAircraft active until scenario resolves or task completes.
            addLog('Wait... something is wrong.', 'vibration');
          } else {
            // Standard events
            const findingRoll = Math.random();

            // NEW: Apron Photo Events (Transit Check Specific)
            if (actionType === 'TRANSIT_CHECK' && triggerEvent) {
              if (Math.random() < 0.02) {
                triggerEvent('story_event', 'EVENT_TRANSIT_CRATE');
                addLog('You spot something unusual in the cargo hold...', 'story');
                return;
              } else if (Math.random() < 0.05) {
                triggerEvent('story_event', 'EVENT_BLACK_SEDAN_OBSERVE');
                addLog('Movement on the perimeter catches your eye.', 'story');
                return;
              }
            }

            if (
              actionType === 'DAILY_CHECK' &&
              (aircraft.id === AircraftType.A330 || aircraft.id === AircraftType.B777_200ER) &&
              findingRoll < 0.1 &&
              !draft.flags.ndtFinding
            ) {
              addLog(ACTION_LOGS.DAILY_CHECK_FINDING_DELAMINATION, 'vibration');
              draft.flags.ndtFinding = {
                type: 'Visual',
                severity: 'suspicious',
                description:
                  "Carbon-fibre aircraft don't fail like metal. On composite aircraft like this one, damage doesn't appear as sudden cracks. Instead, composites delaminate — individual layers separate internally under stress. This is detectable through NDT. Metal often fails by crack growth you can't see until it's critical. Composites fail by layer degradation you can track. This needs to be reported.",
              };
              draft.resources.sanity -= 10;
              draft.resources.experience += 200;
            } else if (Math.random() < 0.25 && triggerEvent) {
              // 25% chance of an event on a check
              const eventChoice =
                aircraft.eventPool[Math.floor(Math.random() * aircraft.eventPool.length)];
              if (eventChoice) {
                triggerEvent(eventChoice.type, eventChoice.id);
              }
            }
            releaseActiveAircraft(draft, addLog); // Task finishes if NO scenario
            addLog(
              `Task complete. The ${aircraft.name} is released. Report back for your next assignment.`,
              'story'
            );
          }
        }

        if (aircraft.isSuspicious) {
          draft.resources.suspicion = Math.min(100, draft.resources.suspicion + 2);
          addLog(
            'Working on this aircraft makes the hairs on your neck stand up. You feel watched.',
            'vibration'
          );
        }

        break;
      }

      case 'RESOLVE_SCENARIO': {
        const { choiceIndex, triggerEvent } = action.payload;
        if (!draft.activeScenario) break;

        const choice = draft.activeScenario.choices[choiceIndex];
        if (!choice) break;

        const outcome = choice.outcome;

        // Apply effects
        if (outcome.effects) {
          Object.entries(outcome.effects).forEach(([key, val]) => {
            const resourceKey = key as keyof GameState['resources'];
            if (resourceKey in draft.resources && typeof val === 'number') {
              draft.resources[resourceKey] += val;
            }
          });
        }

        // Log
        addLog(outcome.log, 'story');

        // Trigger event
        if (outcome.event && triggerEvent) {
          triggerEvent(outcome.event.type, outcome.event.id);
        }

        // Clear scenario and aircraft task
        draft.activeScenario = null;
        if (draft.activeAircraft) {
          // Assuming scenario happened during task, task is now effectively done or interrupted.
          // Let's release the aircraft.
          releaseActiveAircraft(draft, addLog);
          addLog('With the situation handled, you clear the aircraft for release.', 'info');
        }
        break;
      }

      case 'SERVICE_LAVATORY': {
        draft.resources.credits += 40;
        draft.resources.experience += 80;
        draft.resources.sanity -= 5;
        const lavRoll = Math.random();
        // The sphere is not luck. It waits in the waste tank for whoever
        // stared back at the Suit on the payphone line.
        if (draft.flags.storyFlags?.payphoneSuit && !draft.inventory.metallicSphere) {
          addLog(ACTION_LOGS.SERVICE_LAVATORY_FIND_SPHERE, 'vibration');
          draft.inventory.metallicSphere = true;
        } else if (lavRoll < 0.05 && !draft.inventory.foundRetiredIDCard) {
          addLog(ACTION_LOGS.SERVICE_LAVATORY_FIND_ID, 'story');
          draft.inventory.foundRetiredIDCard = true;
        } else {
          addLog(ACTION_LOGS.SERVICE_LAVATORY_SUCCESS, 'info');
        }
        break;
      }

      case 'SMALL_TALK_CABIN': {
        draft.resources.sanity = Math.min(100, draft.resources.sanity + 8);
        const cabinLogs = [
          'SMALL_TALK_CABIN_1',
          'SMALL_TALK_CABIN_2',
          'SMALL_TALK_CABIN_3',
          'SMALL_TALK_CABIN_4',
        ];
        const logKey = cabinLogs[Math.floor(Math.random() * cabinLogs.length)];
        addLog(ACTION_LOGS[logKey], 'story');

        if (Math.random() < 0.1 && action.payload?.triggerEvent) {
          action.payload.triggerEvent('incident', 'CABIN_LOG_DISCREPANCY');
        }
        break;
      }

      case 'SMOKE_CIGARETTE': {
        const packCount = draft.personalInventory['winston_pack'] || 0;
        if (packCount > 0) {
          draft.personalInventory['winston_pack'] -= 1;

          // Halve stress and fatigue
          draft.hfStats.socialStress = Math.floor(draft.hfStats.socialStress / 2);
          draft.hfStats.fatigue = Math.floor(draft.hfStats.fatigue / 2);

          draft.resources.sanity = Math.min(100, draft.resources.sanity + 5);
          draft.resources.focus = Math.min(100, draft.resources.focus + 5);

          addLog('You light up a Winston Light. The harsh smoke clears your head.', 'story');
        } else {
          addLog('You pat your pockets, but you are out of smokes.', 'warning');
        }
        break;
      }

      case 'DRINK_GALLEY_COFFEE': {
        draft.resources.focus = Math.min(100, draft.resources.focus + 10);
        draft.resources.sanity = Math.max(0, draft.resources.sanity - 5);
        addLog(ACTION_LOGS.DRINK_COFFEE, 'info');
        break;
      }

      case 'SCAVENGE_GALLEYS': {
        draft.resources.suspicion = Math.min(100, draft.resources.suspicion + 5);
        if (Math.random() > 0.3) {
          // 70% success
          addLog(ACTION_LOGS.SCAVENGE_SUCCESS_SANDWICH, 'story');
          draft.resources.credits += 15;
        } else {
          addLog(ACTION_LOGS.SCAVENGE_FAIL, 'info');
        }
        break;
      }

      case 'WATCH_RUNWAY': {
        const { triggerEvent } = action.payload as {
          triggerEvent?: (type: string, id?: string) => void;
        };
        draft.resources.experience += 20;
        draft.resources.focus = Math.min(100, draft.resources.focus + 5);
        const watchLogs = ['WATCH_RUNWAY_1', 'WATCH_RUNWAY_2', 'WATCH_RUNWAY_3', 'WATCH_RUNWAY_4'];
        const logKey = watchLogs[Math.floor(Math.random() * watchLogs.length)];
        addLog(ACTION_LOGS[logKey], 'info');

        // NEW: Photo Events for WATCH_RUNWAY
        if (triggerEvent) {
          const roll = Math.random();
          if (roll < 0.4) {
            triggerEvent('story_event', 'EVENT_VANISHING_MARSHALLER');
            addLog('You see a marshaller signaling in a closed bay...', 'vibration');
          } else if (roll < 0.6) {
            triggerEvent('story_event', 'EVENT_BLACK_SEDAN_OBSERVE');
          } else if (roll < 0.8) {
            triggerEvent('story_event', 'EVENT_SEDAN_HANDOFF');
            addLog('A vehicle stops near the landing gear of a parked heavy.', 'story');
          }
        }
        break;
      }

      case 'START_CHEMICAL_PROCESS': {
        const { component } = action.payload;
        if (draft.activeChemicalProcess) {
          addLog('A chemical process is already active.', 'warning');
          return;
        }
        draft.activeChemicalProcess = {
          id: Math.random().toString(36).substr(2, 9),
          targetComponent: component,
          stage: 'dirty',
          stepsCompleted: [],
          startTime: Date.now(),
          cureProgress: 0,
          contaminationRisk: 0,
          fumeLevel: 0,
          quality: 100,
        };
        addLog(`Started maintenance on ${component}. Surface is dirty and needs cleaning.`, 'info');
        break;
      }

      case 'PERFORM_CHEMICAL_STEP': {
        const { itemId, triggerEvent } = action.payload;
        const process = draft.activeChemicalProcess;

        if (!process) {
          addLog('No active chemical process to work on.', 'warning');
          return;
        }

        // Check for PPE
        const hasRespirator = (draft.resources.ppeMask || 0) > 0;
        const hasVentilation = (draft.resources.ventilationUnit || 0) > 0;

        // Fume/Health Check
        if (!hasRespirator || !hasVentilation) {
          process.fumeLevel += 20;
          if (Math.random() < 0.3) {
            draft.resources.health = Math.max(0, (draft.resources.health || 100) - 5);
            draft.resources.sanity = Math.max(0, draft.resources.sanity - 5);
            addLog("The fumes are making you dizzy. You utilize the 'safety squint'.", 'warning');
            if (triggerEvent && Math.random() < 0.1)
              triggerEvent('bureaucratic_horror', 'OSHA_VIOLATION');
          }
        }

        // State Machine
        if (itemId === 'mek') {
          if (process.stage === 'dirty') {
            process.stage = 'cleaned';
            process.stepsCompleted.push('MEK_CLEAN');
            addLog('Surface cleaned with MEK. Ready for primer.', 'info');
            draft.resources.mek = Math.max(0, draft.resources.mek - 1);
          } else {
            addLog("Didn't need cleaning, but you just wasted solvent.", 'warning');
            process.quality -= 10;
          }
        } else if (itemId === 'primer') {
          if (process.stage === 'cleaned') {
            process.stage = 'primed';
            process.stepsCompleted.push('PRIMER_APPLY');
            addLog('Primer applied. It needs to flash off before sealing.', 'info');
            draft.resources.primer = Math.max(0, (draft.resources.primer || 0) - 1);
          } else if (process.stage === 'dirty') {
            addLog("You didn't clean it first! The primer bubbles and lifts.", 'error');
            process.quality -= 50;
            process.stage = 'primed'; // Technically primed, but badly
          } else {
            addLog('Cannot apply primer now.', 'warning');
          }
        } else if (itemId === 'sealant') {
          if (process.stage === 'primed') {
            process.stage = 'curing';
            process.stepsCompleted.push('SEALANT_APPLY');
            addLog('Sealant applied. Curing process started.', 'info');
            draft.resources.sealant = Math.max(0, draft.resources.sealant - 1);
          } else if (process.stage === 'dirty' || process.stage === 'cleaned') {
            addLog("You skipped the primer! This won't stick.", 'error');
            process.quality -= 60;
            process.stage = 'curing';
          } else {
            addLog('Not ready for sealant.', 'warning');
          }
        } else {
          // Check reaction with existing steps?
          // Simplified for now
          addLog(`That item (${itemId}) doesn't seem useful here.`, 'warning');
        }
        break;
      }

      case 'CHECK_CURE_PROGRESS': {
        const { timeDelta } = action.payload;
        if (draft.activeChemicalProcess && draft.activeChemicalProcess.stage === 'curing') {
          // Base cure speed
          let cureSpeed = 1;
          if (draft.inventory['irLamp']) cureSpeed *= 3; // IR Lamp speeds it up

          draft.activeChemicalProcess.cureProgress += (timeDelta / 1000) * cureSpeed; // simplified

          if (draft.activeChemicalProcess.cureProgress >= 100) {
            draft.activeChemicalProcess.stage = 'cured';
            addLog(`Curing complete on ${draft.activeChemicalProcess.targetComponent}.`, 'levelup');
            // Reward
            draft.resources.experience += 200;
            draft.resources.credits += 50;
            draft.activeChemicalProcess = null;
          }
        }
        break;
      }

      case 'RESEARCH_COMPONENT_HISTORY': {
        const { rotableId } = action.payload;
        const rotable = draft.rotables?.find((r) => r.id === rotableId);

        if (rotable) {
          addLog(`Reviewing archival records for ${rotable.label} (SN: ${rotable.sn})...`, 'info');
          draft.resources.focus = Math.max(0, draft.resources.focus - 5);

          if (rotable.isUntraceable) {
            addLog(
              'ERR: RECORDS NOT FOUND. SYSTEM CORRUPTION DETECTED. The database refuses to acknowledge this serial number.',
              'error'
            );
            draft.resources.suspicion += 5;
          } else {
            // Logic to show history would go here, simplified to log for now
            // In a real UI we would open a modal with `rotable.history`
            addLog(
              `Records accessed. Manufactured: ${new Date(rotable.manufactureDate).getFullYear()}`,
              'info'
            );
            const historyEvents = rotable.history.length;
            addLog(`Component has ${historyEvents} recorded events in its lifecycle.`, 'info');
          }
        }
        break;
      }

      case 'FABRICATE_PAPERWORK': {
        const { rotableId } = action.payload;
        const rotableIndex = draft.rotables?.findIndex((r) => r.id === rotableId);

        if (rotableIndex !== undefined && rotableIndex !== -1 && draft.rotables) {
          const rotable = draft.rotables[rotableIndex];
          if (rotable.isUntraceable) {
            if (draft.resources.experience > 2000) {
              // Requirement
              draft.rotables[rotableIndex].isUntraceable = false;
              draft.rotables[rotableIndex].sn =
                `SN-F-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
              draft.rotables[rotableIndex].history.push({
                date: Date.now(),
                event: 'FALSIFIED',
                description: 'Form 8130-3 generated. Authorized by [REDACTED].',
              });

              draft.resources.suspicion += 10;
              draft.resources.sanity -= 5;
              addLog('Paperwork fabricated. It looks cleaner than the real thing.', 'story');
            } else {
              addLog(
                'You lack the bureaucratic knowledge to forgery this convincingly.',
                'warning'
              );
            }
          } else {
            addLog('This component already has valid paperwork.', 'info');
          }
        }
        break;
      }

      case 'INSTALL_ROTABLE': {
        const aircraft = draft.activeAircraft;
        const rotable = draft.rotables?.find((r) => r.id === action.payload.rotableId);
        if (!rotable) break;
        if (!aircraft) {
          addLog('There is no aircraft on the stand to fit it to.', 'warning');
          break;
        }
        if (rotable.isInstalled) break;
        if (rotable.isRedTagged || rotable.condition <= 0) {
          addLog(`The ${rotable.label} is tagged unserviceable. It stays on the shelf.`, 'warning');
          break;
        }
        if (draft.resources.focus < ROTABLE_INSTALL_FOCUS) {
          addLog('You are too tired to fit a component safely.', 'warning');
          break;
        }

        draft.resources.focus -= ROTABLE_INSTALL_FOCUS;
        draft.resources.experience += ROTABLE_INSTALL_XP;
        rotable.isInstalled = true;
        rotable.installedOn = aircraft.id;
        rotable.history.push({
          date: Date.now(),
          event: 'INSTALLED',
          description: `Fitted to ${aircraft.id}.`,
        });
        addLog(
          `${rotable.label} (S/N ${rotable.sn}) fitted, torqued and lockwired. Function check good.`,
          'info'
        );

        if (rotable.isUntraceable) {
          draft.resources.suspicion += UNTRACEABLE_INSTALL_SUSPICION;
          addLog(
            'The tech log asks for the Form 1. There is no Form 1. You write the serial number in anyway.',
            'warning'
          );
        }

        const fitted = draft.rotables.filter((r) => r.isInstalled && r.installedOn === aircraft.id);
        const synergy = checkComponentSynergy(fitted);
        if (synergy) {
          addLog(synergy.logMessage, 'vibration');
          if (synergy.sanityDrain) draft.resources.sanity -= synergy.sanityDrain;
          if (synergy.suspicionIncrease) draft.resources.suspicion += synergy.suspicionIncrease;
        }
        break;
      }

      case 'REMOVE_ROTABLE': {
        const rotable = draft.rotables?.find((r) => r.id === action.payload.rotableId);
        if (!rotable?.isInstalled) break;
        rotable.isInstalled = false;
        rotable.installedOn = undefined;
        rotable.history.push({
          date: Date.now(),
          event: 'REMOVED',
          description: 'Removed and returned to the shelf.',
        });
        addLog(`${rotable.label} removed, capped and put back on the shelf.`, 'info');
        break;
      }

      case 'DOWNLOAD_DATA': {
        // 40% chance of success
        if (Math.random() < 0.4) {
          const dataTypes = ['fdrData', 'aimsData', 'flightComputerMemory'];
          const type = dataTypes[
            Math.floor(Math.random() * dataTypes.length)
          ] as keyof GameState['resources'];
          draft.resources[type] += 1;
          addLog(`Download Complete. Acquired 1 unit of ${type}.`, 'levelup');
          draft.resources.focus -= 10;
        } else {
          addLog('Download Failed. Connection timed out or port corrupted.', 'warning');
          draft.resources.focus -= 5;
        }
        break;
      }

      case 'ANALYZE_DATA': {
        if (draft.resources.fdrData > 0 || draft.resources.aimsData > 0) {
          // Consume one
          if (draft.resources.fdrData > 0) draft.resources.fdrData--;
          else draft.resources.aimsData--;

          draft.resources.experience += 150;
          draft.resources.credits += 20; // Selling data logic? Or just "value generated"

          const roll = Math.random();
          if (roll < 0.1) {
            draft.resources.kardexFragments += 1;
            addLog(
              'Hidden within the flight parameters, you find a fragment of the Old Archives.',
              'levelup'
            );
          } else if (roll < 0.2) {
            addLog(
              'The altitude data shows the aircraft flying below ground level for 20 minutes.',
              'vibration'
            );
            draft.resources.sanity -= 5;
          } else {
            addLog('Analysis complete. Standard operational parameters logged.', 'info');
          }
        } else {
          addLog('No data available to analyze.', 'warning');
        }
        break;
      }
    }
  });
};
