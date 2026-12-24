import React, { useEffect } from 'react';
import { ENDINGS } from '../data/endings.ts';
import { getEndingAvailability } from '../logic/storyState.ts';
import { aircraftData } from '../data/aircraft.ts';
import { DURABLE_KIT_IDS, itemsData } from '../data/items.ts';
import { JOB_DEFER_SUSPICION } from '../state/slices/eventsSlice.ts';
import { missingToolFor, ROOKIE_TASK_LIST } from '../data/rookieTasks.ts';
import { AircraftType, GameState, Inventory, SuitType, TabType } from '../types.ts';
import ActionButton from './ActionButton.tsx';
import AogTab from './AogTab.tsx';
import BackshopsTab from './BackshopsTab.tsx';
import CanteenTab from './CanteenTab.tsx';
import HRFloorTab from './HRFloorTab.tsx';
import OfficeTab from './OfficeTab.tsx';
import TerminalTab from './TerminalTab.tsx';
import TrainingTab from './TrainingTab.tsx';

import { locationTriggers } from '../data/locationTriggers';
// Import level helpers
import { getActionRequiredLevel } from '../data/featureRegistry';
import { checkLocationRequirements } from '../logic/locationRequirements';
import { isActionUnlocked } from '../services/LevelManager';
import { calculateFocusModifier } from '../logic/focusSurcharge.ts';
import {
  hasDyePenetrantQualification,
  missingNdtRequirement,
  type NdtAction,
} from '../logic/ndtGating.ts';
import { ROUTED_ACTIONS } from '../state/routedActions.ts';
import { FocusCostModifierProvider, PlayerLevelProvider } from './FocusCostContext.ts';
import { PlayerXpProvider } from './PlayerXpContext.ts';
import { useActionHotkeys } from '../hooks/useActionHotkeys.ts';
import BackroomModal from './BackroomModal';
import ComponentInspectionModal from './ComponentInspectionModal';
import PetInteraction from './PetInteraction';
import ProcurementModal from './ProcurementModal';
import ToolroomStatusWidget from './ToolroomStatusWidget';
import Reveal from './reveal/Reveal.tsx';
import { useReveal } from './reveal/RevealContext.ts';

const PhotoModal = React.lazy(() => import('./PhotoModal.tsx'));

/** Where to find each work-order material, for a card that is short of it. */
const MATERIAL_SOURCES: Record<string, string> = {
  rivets: 'Apron FOD Sweep (Apron), 15 a sweep',
  alclad: 'Orbital Sanding (Structures Shop), or the night crew',
  titanium: 'Scrap for Titanium on the Rotables Shelf (Toolroom)',
  skydrol: 'the consumables bin (Toolroom)',
  crystallineResonators: 'Backshops',
  bioFilament: 'Backshops',
};

const ActionPanel: React.FC<{
  activeTab: TabType;
  state: GameState;
  onAction: (t: string, p?: Record<string, unknown>) => void;
  onOpenBulletinBoard: () => void;
}> = ({ activeTab, state, onAction, onOpenBulletinBoard }) => {
  const [isPhotoModalOpen, setIsPhotoModalOpen] = React.useState(false);
  const [isBackroomOpen, setIsBackroomOpen] = React.useState(false);
  const [isProcurementOpen, setIsProcurementOpen] = React.useState(false);
  const [isComponentModalOpen, setIsComponentModalOpen] = React.useState(false);

  const reveal = useReveal();
  const panelRef = React.useRef<HTMLDivElement>(null);

  // 1-9 press the first nine enabled buttons on screen; R repeats the last.
  useActionHotkeys(panelRef);

  // Auto-scroll to top when new event or scenario appears
  React.useEffect(() => {
    if ((state.activeEvent || state.activeScenario) && panelRef.current) {
      panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [state.activeEvent, state.activeScenario]);

  // Close modals when switching tabs
  React.useEffect(() => {
    setIsBackroomOpen(false);
    setIsProcurementOpen(false);
    setIsComponentModalOpen(false);

    // Check for location triggers
    if (Math.random() > 0.3) return;

    let loc = '';
    if (activeTab === TabType.HANGAR) loc = 'HANGAR';
    if (activeTab === TabType.APRON_LINE) loc = 'APRON';

    if (loc) {
      const relevantTriggers = locationTriggers.filter((t) => t.location === loc);
      const trigger = relevantTriggers.find((t) => Math.random() < t.chance);
      if (trigger) {
        onAction('LOG_FLAVOR', { text: trigger.text });
      }
    }
  }, [activeTab, onAction]);

  // Effect to release photo modal when event changes
  // Effect to release photo modal when event changes
  useEffect(() => {
    if (state.activeEvent?.imagePath) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsPhotoModalOpen(true);
    }
  }, [state.activeEvent?.id, state.activeEvent?.imagePath]);

  // Check location requirements
  const locationCheck = React.useMemo(
    () => checkLocationRequirements(activeTab, state.inventory),
    [activeTab, state.inventory]
  );
  const showLocationWarning = !locationCheck.satisfied || locationCheck.missingSoft.length > 0;

  // Helper to generate props for level-locked actions
  const getLockedProps = (actionId: string) => {
    if (isActionUnlocked(actionId, state)) return {};
    const reqLevel = getActionRequiredLevel(actionId);
    // A level lock is explained by ActionButton itself (it has actionId and
    // the XP context); only a lock on other prerequisites needs words here.
    const levelLocked = state.resources.level < reqLevel;
    return {
      disabled: true,
      ...(levelLocked ? {} : { description: '[LOCKED] Prerequisites not met.' }),
      className: 'opacity-40 border-zinc-800 text-zinc-400 grayscale cursor-not-allowed',
    };
  };

  // Helper for actions gated on a certification rather than a level.
  // A certification refusal is explained on the button, in the same shape as
  // the level lock, rather than leaving the player a dead control. The rule
  // itself (what's required) lives in ndtGating.ts, shared with the
  // reducers; only the wording of the refusal is local to the button.
  const getCertLockedProps = (actionId: NdtAction) => {
    const reason = missingNdtRequirement(actionId, state.inventory);
    if (!reason) return {};

    const description =
      reason === 'MISSING_SCANNER'
        ? '[LOCKED] Requires the HFEC Scanner from the toolroom.'
        : actionId === 'PERFORM_HFEC_SCAN'
          ? '[LOCKED] Requires an Eddy Current or HFEC certification.'
          : actionId === 'PERFORM_DYE_PENETRANT'
            ? '[LOCKED] Requires a dye penetrant qualification.'
            : '[LOCKED] Requires NDT Level I certification.';

    return {
      disabled: true,
      description,
      className: 'opacity-40 border-zinc-800 text-zinc-600 grayscale cursor-not-allowed',
    };
  };

  // Helper to check for hazard-blocked actions
  const getHazardLockedProps = (actionId: string) => {
    const activeHazards = state.activeHazards || [];
    for (const hazard of activeHazards) {
      if (hazard.effects.tarmacActionsDisabled) {
        const blockedActions = [
          'MARSHALLING',
          'FOD_SWEEP',
          'AIRCRAFT_ACTION',
          'SERVICE_LAVATORY',
          'SCAVENGE_GALLEYS',
          'WATCH_RUNWAY',
          // DEICING not explicitly in UI yet but good to list
        ];

        // Check if the generic 'AIRCRAFT_ACTION' covers specific buttons or if we need to check button contexts
        // The buttons usually call onAction('AIRCRAFT_ACTION', ...) so passing 'AIRCRAFT_ACTION' is correct for them.
        // For others like 'MARSHALLING' it matches the action string.

        if (blockedActions.includes(actionId)) {
          return {
            disabled: true,
            description: `[SUSPENDED] ${hazard.name} - Operations Halted`,
            className:
              'opacity-50 border-red-900/50 text-red-800/50 cursor-not-allowed bg-red-950/10 strip-hazard',
          };
        }
      }
    }
    return {};
  };

  const renderActiveEvent = () => {
    if (!state.activeEvent) return null;
    const event = state.activeEvent;
    const isStoryEvent = event.type === 'story_event';
    const progress = event.totalTime > 0 ? (event.timeLeft / event.totalTime) * 100 : 0;

    let borderColor = 'border-amber-600';
    let textColor = 'text-amber-500';
    let bgColor = 'bg-amber-950/10';

    if (event.type === 'audit') {
      borderColor = event.suitType === SuitType.CORPORATE ? 'border-purple-600' : 'border-red-600';
      textColor = event.suitType === SuitType.CORPORATE ? 'text-purple-400' : 'text-red-500';
      bgColor = event.suitType === SuitType.CORPORATE ? 'bg-purple-950/10' : 'bg-red-950/10';
    } else if (event.type === 'accident' || event.type === 'component_failure') {
      borderColor = 'border-red-800';
      textColor = 'text-red-600 font-black';
      bgColor = 'bg-red-950/20 vibrate';
    } else if (event.type === 'eldritch_manifestation' || event.type === 'canteen_incident') {
      borderColor = event.type === 'canteen_incident' ? 'border-emerald-900' : 'border-purple-900';
      textColor = event.type === 'canteen_incident' ? 'text-emerald-400' : 'text-purple-500 ';
      bgColor =
        event.type === 'canteen_incident'
          ? 'bg-emerald-950/10 flicker'
          : 'bg-purple-950/20 vibrate';
    } else if (event.type === 'story_event') {
      borderColor = 'border-amber-600/60';
      textColor = 'text-amber-400';
      bgColor = 'bg-amber-950/10';
    }

    return (
      <div
        key={event.id}
        className={`mb-8 p-5 border-2 ${borderColor} ${bgColor} relative  transition-all ${bgColor.includes('vibrate') ? '' : 'ui-event-in'}`}
      >
        {!isStoryEvent && (
          <div
            className={`absolute top-0 left-0 h-1.5 ${borderColor.replace('border', 'bg')}`}
            style={{ width: `${progress}%` }}
          />
        )}
        <div className="flex justify-between items-start mb-3">
          <h4 className={`text-xs ${textColor} font-bold uppercase tracking-[0.2em] flicker`}>
            {event.title}
          </h4>
          {event.type !== 'component_failure' && !isStoryEvent && (
            <span className="text-[8px] opacity-50 font-mono tracking-tighter">
              {Math.ceil(event.timeLeft / 1000)}s TO COMPLY
            </span>
          )}
        </div>
        <div className="text-[10px] text-zinc-400 mb-4 leading-relaxed border-l-2 border-current pl-2">
          "{event.description}"
        </div>

        {/* Image Examination - Always visible if image exists */}
        {(event.imagePath || event.id === 'FOUND_PHOTO_EVENT') && (
          <div className="mb-4">
            <ActionButton
              label="EXAMINE ARTIFACT"
              onClick={() => setIsPhotoModalOpen(true)}
              className="border-amber-600/50 hover:bg-amber-900/20 text-amber-500 w-full"
              description="Analyze the object closely."
            />
          </div>
        )}

        {/* Actions / Choices */}
        {event.choices && event.choices.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4">
            {event.choices.map((choice) => {
              const resourceKey = choice.cost?.resource as keyof GameState['resources'];
              const disabled = choice.cost && state.resources[resourceKey] < choice.cost.amount;
              return (
                <ActionButton
                  actionId="RESOLVE_EVENT"
                  key={choice.id}
                  label={choice.label}
                  onClick={() => onAction('RESOLVE_EVENT', { choiceId: choice.id })}
                  disabled={disabled}
                  cost={
                    choice.cost
                      ? {
                          label: choice.cost.resource.substring(0, 3).toUpperCase(),
                          value: choice.cost.amount,
                        }
                      : undefined
                  }
                />
              );
            })}
          </div>
        ) : event.requiredAction && ROUTED_ACTIONS.has(event.requiredAction) ? (
          <div
            className={`mt-4 border-2 ${borderColor} bg-black/40 px-4 py-3 text-[10px] uppercase tracking-[0.15em] ${textColor}`}
          >
            {/* The authored instruction, not the enum name: "AIRCRAFT ACTION"
                tells the player neither what the maintenance task is nor
                which tab the button lives on. requiredActionLabel carries
                both; the humanised id is only a fallback for an event that
                never authored one. */}
            Required: {event.requiredActionLabel || event.requiredAction.replace(/_/g, ' ')}
            <div className="mt-1 text-[9px] normal-case tracking-normal text-zinc-500">
              Complete this task before the timer expires.
            </div>
          </div>
        ) : (
          /* Fallback / Discard for informative events.
             Also the deliberate landing place for an event whose
             requiredAction names something composeAction cannot route: there
             is no task the player could perform, so the placard above would
             be a guaranteed timeout with no counterplay. DISCARD keeps the
             event losable-but-escapable; eventsSlice lets this dispatch
             through for the same reason. */
          <div className="mt-4">
            <ActionButton
              actionId="RESOLVE_EVENT"
              label="DISCARD"
              onClick={() => onAction('RESOLVE_EVENT')}
              className="border-zinc-700 hover:bg-zinc-900/20 text-zinc-500 w-full"
              description="Ignore the anomaly and return to work."
            />
          </div>
        )}
      </div>
    );
  };

  const renderActiveScenario = () => {
    if (!state.activeScenario) return null;
    const scenario = state.activeScenario;

    return (
      <div className="mb-8 p-6 border-2 border-blue-500/50 bg-blue-950/40 relative transition-all ui-event-in z-50">
        <div className="flex justify-between items-start mb-4 border-b border-blue-500/30 pb-2">
          <h4 className="text-sm text-blue-400 font-bold uppercase tracking-[0.2em] animate-pulse">
            Unforeseen Situation
          </h4>
          <span className="text-[9px] text-blue-300/50 font-mono tracking-tighter">
            REF: {scenario.id}
          </span>
        </div>
        <div className="text-sm text-blue-100 mb-6 leading-relaxed border-l-4 border-blue-600 pl-4 bg-black/20 p-4">
          "{scenario.description}"
        </div>

        <div className="grid grid-cols-1 gap-3 mt-4">
          {scenario.choices.map((choice, idx) => (
            <ActionButton
              actionId="RESOLVE_SCENARIO"
              key={idx}
              label={choice.text}
              onClick={() => onAction('RESOLVE_SCENARIO', { choiceIndex: idx })}
              className="border-blue-800 hover:bg-blue-900/60 text-left justify-start pl-4 py-4 text-blue-200"
            />
          ))}
        </div>
      </div>
    );
  };

  const renderJobCard = () => {
    if (!state.activeJob || state.activeEvent) return null;
    const req = state.activeJob.requirements;
    const progress = (state.activeJob.timeLeft / state.activeJob.totalTime) * 100;
    const isRetrofit = state.activeJob.isRetrofit;

    return (
      <div
        className={`mb-8 p-5 border ${isRetrofit ? 'border-purple-600 bg-purple-950/10' : 'border-emerald-900/50 bg-emerald-950/5'} relative`}
      >
        <div
          className={`absolute top-0 left-0 h-0.5 ${isRetrofit ? 'bg-purple-400' : 'bg-emerald-600'}`}
          style={{ width: `${progress}%` }}
        />
        <div className="flex justify-between items-start mb-3">
          <h4
            className={`text-[10px] ${isRetrofit ? 'text-purple-400' : 'text-emerald-600'} font-bold uppercase tracking-wider`}
          >
            {isRetrofit ? 'Retrofit Work Order' : 'Work Order'}
          </h4>
          <span
            className={`text-[8px] ${isRetrofit ? 'text-purple-400' : 'text-emerald-600'} font-mono`}
          >
            ID: {state.activeJob.id}
          </span>
        </div>
        <p
          className={`text-[10px] ${isRetrofit ? 'text-purple-300' : 'text-emerald-600'} mb-4 leading-tight`}
        >
          "{state.activeJob.description}"
        </p>
        <div className="grid grid-cols-2 gap-3 mb-5 text-[9px] uppercase py-2 bg-black/20 px-3">
          {[
            { key: 'alclad', label: 'Alclad' },
            { key: 'rivets', label: 'Rivets' },
            { key: 'titanium', label: 'Titanium' },
            { key: 'crystallineResonators', label: 'Resonators' },
            { key: 'bioFilament', label: 'Bio-Filament' },
            { key: 'skydrol', label: 'Skydrol' },
          ].map((r) => {
            const reqVal = req[r.key as keyof typeof req] as number | undefined;
            if (!reqVal) return null;
            const currentVal =
              (state.resources[r.key as keyof typeof state.resources] as number) || 0;
            const hasEnough = currentVal >= reqVal;
            return (
              <div key={r.key} className={hasEnough ? 'text-emerald-500' : 'text-red-400'}>
                {r.label}: {Math.floor(currentVal)}/{reqVal}
                {!hasEnough && MATERIAL_SOURCES[r.key] && (
                  <span className="block text-[9px] text-zinc-400 normal-case">
                    Get more: {MATERIAL_SOURCES[r.key]}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <ActionButton
          actionId="COMPLETE_JOB"
          label="Sign Off"
          onClick={() => onAction('COMPLETE_JOB')}
          className={
            isRetrofit
              ? 'border-purple-500/50 hover:bg-purple-900/20'
              : 'border-emerald-700/50 hover:bg-emerald-900/20'
          }
          cost={{ label: 'FOCUS', value: 15 }}
          disabled={state.resources.focus < 15}
        />
        <ActionButton
          actionId="DEFER_JOB"
          label="Defer to Lead"
          onClick={() => onAction('DEFER_JOB')}
          description={`Hand the card back and draw another. +${JOB_DEFER_SUSPICION} Suspicion.`}
          className="border-zinc-700/50 hover:bg-zinc-900/40 text-zinc-400 mt-2"
        />
      </div>
    );
  };

  const renderContent = () => {
    // Check if pet is in current location
    // Mapping TabType to PetLocation
    let isPetHere = false;
    if (activeTab === TabType.HANGAR && state.pet.location === 'HANGAR') isPetHere = true;
    else if (activeTab === TabType.OFFICE && state.pet.location === 'OFFICE') isPetHere = true;
    else if (activeTab === TabType.CANTEEN && state.pet.location === 'CANTEEN') isPetHere = true;
    else if (activeTab === TabType.TOOLROOM && state.pet.location === 'TOOLROOM') isPetHere = true;

    const petWidget =
      isPetHere && state.pet.flags.hasMet ? (
        <PetInteraction state={state} onAction={onAction} />
      ) : null;

    switch (activeTab) {
      case TabType.STRUCTURE_SHOP:
        return (
          <div className="space-y-8">
            {/* Location Warnings */}
            {showLocationWarning && (
              <div className="mb-4">
                {locationCheck.missingRequired.map((item) => (
                  <div
                    key={item.key}
                    className="p-3 mb-2 bg-red-950/20 border-l-2 border-red-600 animate-pulse flex justify-between items-center"
                  >
                    <div>
                      <h5 className="text-[10px] font-bold text-red-500 uppercase tracking-widest">
                        RESTRICTED ACCESS
                      </h5>
                      <p className="text-[9px] text-red-400">MISSING: {item.label.toUpperCase()}</p>
                    </div>
                    <span className="text-[8px] text-red-600 font-mono uppercase">
                      {item.reason}
                    </span>
                  </div>
                ))}
                {locationCheck.missingSoft.map((item) => (
                  <div
                    key={item.key}
                    className="p-3 mb-2 bg-amber-950/20 border-l-2 border-amber-600 flex justify-between items-center"
                  >
                    <div>
                      <h5 className="text-[10px] font-bold text-amber-500 uppercase tracking-widest">
                        SAFETY ADVISORY
                      </h5>
                      <p className="text-[9px] text-amber-400">
                        RECOMMENDED: {item.label.toUpperCase()}
                      </p>
                    </div>
                    <span className="text-[8px] text-amber-600 font-mono uppercase">
                      {item.penalty}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <h3 className="text-xs text-emerald-500 uppercase tracking-widest border-b border-emerald-900/30 pb-2">
              Structures Lab
            </h3>
            {petWidget}
            <Reveal any={['INSTALL_RIVETS', 'ORBITAL_SAND']} className="grid grid-cols-2 gap-4">
              <ActionButton
                actionId="INSTALL_RIVETS"
                label="Install Rivets"
                onClick={() => onAction('INSTALL_RIVETS')}
                cooldown={400}
                cost={{ label: 'FOCUS', value: 25 }}
                disabled={state.resources.focus < 25}
                {...getLockedProps('INSTALL_RIVETS')}
              />
              <ActionButton
                actionId="ORBITAL_SAND"
                label="Orbital Sanding"
                onClick={() => onAction('ORBITAL_SAND')}
                cooldown={1000}
                disabled={!state.inventory.orbitalSander}
                cost={{ label: 'FOCUS', value: 10 }}
                description={
                  !state.inventory.orbitalSander
                    ? 'EQUIPMENT MISSING'
                    : 'Smooth out the Alclad plates.'
                }
                {...getLockedProps('ORBITAL_SAND')}
              />
            </Reveal>
            <Reveal any={['BUY_SHOP_ITEM', 'ui.procurement', 'ui.backroom']} className="">
              <h4 className="text-[10px] text-emerald-600 uppercase mb-4 font-bold border-l-2 border-emerald-900 pl-2">
                Equipment Procurement
              </h4>
              <div className="flex gap-2 mb-4">
                <Reveal id="ui.backroom">
                  <button
                    onClick={() => setIsBackroomOpen(!isBackroomOpen)}
                    className="flex-1 p-2 bg-emerald-900/20 border border-emerald-700/50 hover:bg-emerald-800/20 text-emerald-400 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
                  >
                    [BACKROOM]
                  </button>
                </Reveal>

                <Reveal id="ui.procurement">
                  <button
                    onClick={() => setIsProcurementOpen(true)}
                    className="flex-1 p-2 bg-emerald-900/20 border border-emerald-700/50 hover:bg-emerald-800/20 text-emerald-400 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
                  >
                    [CATALOG] Procurement
                  </button>
                </Reveal>
              </div>

              {isBackroomOpen && (
                <BackroomModal
                  state={state}
                  onAction={onAction}
                  onClose={() => setIsBackroomOpen(false)}
                />
              )}

              {isProcurementOpen && (
                <ProcurementModal
                  state={state}
                  onAction={onAction}
                  onClose={() => setIsProcurementOpen(false)}
                />
              )}

              {isComponentModalOpen && (
                <ComponentInspectionModal
                  state={state}
                  onAction={onAction}
                  onClose={() => setIsComponentModalOpen(false)}
                />
              )}

              <div className="grid grid-cols-1 gap-2">
                {itemsData.shop
                  .filter((i) => i.category === 'tool')
                  .map(
                    (item) =>
                      !state.inventory[item.id as keyof Inventory] && (
                        <ActionButton
                          actionId="BUY_SHOP_ITEM"
                          key={item.id}
                          label={`Buy ${item.label}`}
                          cost={{ label: 'Credits', value: item.cost }}
                          onClick={() =>
                            onAction('BUY_SHOP_ITEM', { item: item.id, cost: item.cost })
                          }
                          description={`P/N: ${item.pn}`}
                        />
                      )
                  )}
              </div>
            </Reveal>
          </div>
        );

      case TabType.TOOLROOM: {
        const masterStatusClass = state.flags.toolroomMasterPissed
          ? 'text-red-500 border-red-800 bg-red-950/20'
          : 'text-emerald-400 bg-emerald-950/20 border-emerald-900 hover:bg-emerald-900';

        const allToolMetadata = [
          ...itemsData.shop.map((t) => ({
            key: t.id,
            label: t.label,
            pn: t.pn,
            isCalibratable: false,
          })),
          ...itemsData.toolroom.map((t) => ({
            key: t.key,
            label: t.label,
            pn: t.pn,
            isCalibratable: true,
          })),
        ];

        const ownedToolsWithCondition = Object.keys(state.toolConditions)
          .filter((toolKey) => state.inventory[toolKey as keyof Inventory])
          .map((toolKey) => {
            const metadata = allToolMetadata.find((t) => t.key === toolKey);
            return {
              key: toolKey,
              label: metadata?.label || toolKey,
              pn: metadata?.pn || 'N/A',
              isCalibratable: metadata?.isCalibratable || false,
              condition: state.toolConditions[toolKey],
            };
          });

        const unownedToolroomTools = itemsData.toolroom.filter(
          (t) => !state.inventory[t.key as keyof Inventory]
        );

        return (
          <div className="space-y-6">
            <ToolroomStatusWidget state={state} />
            {petWidget}

            <div className="flex justify-between items-center border-b border-emerald-900/30 pb-2">
              <h3 className="text-xs text-emerald-500 uppercase tracking-widest">
                Master Toolroom Control
              </h3>
              <div className="flex items-center space-x-2">
                <span
                  className={`text-[8px] font-bold uppercase px-2 py-1 border ${masterStatusClass}`}
                >
                  {state.flags.toolroomMasterPissed ? 'STATUS: IRRITATED' : 'STATUS: CONTENT'}
                </span>
                <Reveal id="TOOLROOM_MASTER_TALK">
                  <button
                    onClick={() => onAction('TOOLROOM_MASTER_TALK')}
                    className={`text-[9px] px-2 py-1 border transition-all ${masterStatusClass}`}
                  >
                    TALK TO MASTER
                  </button>
                </Reveal>
              </div>
            </div>

            <ActionButton
              actionId="ASK_MASTER_LORE"
              label="Ask Master about the Old Days"
              onClick={() => onAction('ASK_MASTER_LORE')}
              disabled={state.flags.toolroomMasterPissed}
              description={
                state.flags.toolroomMasterPissed
                  ? "He's in a foul mood. Better not to bother him."
                  : "He's seen things. Maybe he'll talk if you're on his good side."
              }
              className="mb-0 text-sm"
            />

            <ActionButton
              actionId="SORT_HARDWARE"
              label="Sort Hardware Bin"
              onClick={() => onAction('SORT_HARDWARE')}
              cost={{ label: 'FOCUS', value: 20 }}
              description="Organize the chaos. The Master values order."
              className="mb-0 text-sm border-zinc-700/50 hover:bg-zinc-900/20 text-zinc-400"
            />

            {state.rotables.some((r) => !r.isInstalled) && (
              <Reveal
                any={['INSTALL_ROTABLE', 'HARVEST_ROTABLE']}
                className="p-4 border border-emerald-900 bg-zinc-950/40"
              >
                <h4 className="text-[10px] text-emerald-500 uppercase mb-4 font-bold tracking-widest border-l-2 border-emerald-600 pl-3">
                  Rotables Shelf
                </h4>
                <p className="text-[9px] text-zinc-400 mb-3">
                  Scrapping a unit strips it for titanium and fiberglass. Work orders that need that
                  unit will not find it on the shelf afterwards.
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {state.rotables
                    .filter((r) => !r.isInstalled)
                    .map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-3 p-2 border border-emerald-900/30 bg-black/40 text-[9px] uppercase"
                      >
                        <span className="text-emerald-400">
                          {r.label}{' '}
                          <span className="text-zinc-400">
                            S/N {r.sn} // {Math.round(r.condition)}%
                          </span>
                        </span>
                        <div className="flex gap-2">
                          {state.activeAircraft && (
                            <ActionButton
                              actionId="INSTALL_ROTABLE"
                              label="Fit to Aircraft"
                              onClick={() => onAction('INSTALL_ROTABLE', { rotableId: r.id })}
                              cost={{ label: 'FOCUS', value: 15 }}
                              disabled={
                                state.resources.focus < 15 || r.isRedTagged || r.condition <= 0
                              }
                              className="mb-0 py-1 w-auto"
                            />
                          )}
                          <ActionButton
                            actionId="HARVEST_ROTABLE"
                            label="Scrap for Titanium"
                            onClick={() => onAction('HARVEST_ROTABLE', { rotableId: r.id })}
                            cost={{ label: 'FOCUS', value: 30 }}
                            disabled={state.resources.focus < 30}
                            className="mb-0 py-1 w-auto"
                          />
                        </div>
                      </div>
                    ))}
                </div>
              </Reveal>
            )}

            <Reveal
              any={['REPAIR_TOOL', 'START_CALIBRATION_MINIGAME']}
              className="p-4 border border-emerald-900 bg-zinc-950/40"
            >
              <h4 className="text-[10px] text-emerald-500 uppercase mb-4 font-bold tracking-widest border-l-2 border-emerald-600 pl-3">
                Owned Tool Maintenance
              </h4>
              <div className="space-y-3">
                {ownedToolsWithCondition.length > 0 ? (
                  ownedToolsWithCondition.map((tool) => {
                    const condition = tool.condition || 0;
                    const condColor =
                      condition > 75
                        ? 'text-emerald-400'
                        : condition > 25
                          ? 'text-amber-400'
                          : 'text-red-500';

                    return (
                      <div key={tool.key} className="group relative">
                        <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-3 py-2 bg-[var(--bg)] border border-emerald-900 rounded-sm shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-20 w-64 text-center whitespace-normal">
                          <p className="text-[10px] text-emerald-500 uppercase tracking-tighter">
                            P/N: <span className="text-amber-500 font-bold">{tool.pn}</span>
                          </p>
                          <p className="text-[10px] text-emerald-500 uppercase tracking-tighter mt-1">
                            Exact Condition:{' '}
                            <span className="text-amber-500 font-bold">
                              {tool.condition.toFixed(4)}%
                            </span>
                          </p>
                        </div>
                        <div className="p-3 border border-emerald-900/30 bg-black/40">
                          <div className="flex justify-between items-center text-[9px] uppercase">
                            <span className="text-emerald-500 font-bold">{tool.label}</span>
                            <span className={condColor}>Cond: {condition.toFixed(1)}%</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 mt-2">
                            <ActionButton
                              actionId="REPAIR_TOOL"
                              label="Repair"
                              onClick={() =>
                                onAction('REPAIR_TOOL', { id: tool.key, label: tool.label })
                              }
                              disabled={condition >= 100 || state.resources.alclad < 30}
                              cost={{ label: 'AL', value: 30 }}
                              className="mb-0 text-[10px]"
                            />
                            {tool.isCalibratable && (
                              <ActionButton
                                actionId="START_CALIBRATION_MINIGAME"
                                label="Calibrate"
                                onClick={() => onAction('START_CALIBRATION_MINIGAME', tool)}
                                cost={{ label: 'CR', value: 40 }}
                                disabled={
                                  state.resources.credits < 40 || state.calibrationMinigame.active
                                }
                                className="mb-0 text-[10px]"
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-[9px] text-emerald-600 text-center py-4">
                    No tools with tracked conditions owned. Purchase or check-out tools to maintain
                    them here.
                  </p>
                )}
              </div>
            </Reveal>

            <Reveal id="GET_TOOLROOM_ITEM" className="p-4 border border-emerald-900 bg-zinc-950/40">
              <h4 className="text-[10px] text-emerald-500 uppercase mb-4 font-bold tracking-widest border-l-2 border-emerald-600 pl-3">
                Precision Tool Crib (Check-out)
              </h4>
              <div className="grid grid-cols-2 gap-3">
                {unownedToolroomTools.length > 0 ? (
                  unownedToolroomTools.map((tool) => (
                    <div
                      key={tool.id}
                      className="group relative p-2 border border-emerald-900/30 bg-black/40"
                    >
                      <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-3 py-2 bg-[var(--bg)] border border-emerald-900 rounded-sm shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-20 w-48 text-center whitespace-normal">
                        <p className="text-[10px] text-emerald-500 uppercase tracking-tighter">
                          P/N: <span className="text-amber-500 font-bold">{tool.pn}</span>
                        </p>
                      </div>
                      <div className="flex justify-between text-[9px] mb-2 uppercase">
                        <span className="text-emerald-500">{tool.label}</span>
                        <span className="text-zinc-400">LOCKED</span>
                      </div>
                      <ActionButton
                        actionId="GET_TOOLROOM_ITEM"
                        label={`Check Out`}
                        onClick={() => onAction('GET_TOOLROOM_ITEM', { ...tool })}
                        className="mb-0 py-1"
                      />
                    </div>
                  ))
                ) : (
                  <p className="text-[9px] text-emerald-600 text-center py-4">
                    All precision tools checked out.
                  </p>
                )}
              </div>
            </Reveal>

            <Reveal
              id="DISPENSE_CONSUMABLE"
              className="p-4 border border-emerald-900 bg-zinc-950/40"
            >
              <h4 className="text-[10px] text-emerald-500 uppercase mb-4 font-bold tracking-widest border-l-2 border-emerald-600 pl-3">
                Consumables Bin
              </h4>
              <div className="grid grid-cols-2 gap-3">
                {itemsData.consumables.map((c) => {
                  const isKit = DURABLE_KIT_IDS.has(c.id);
                  const owned = isKit && Boolean(state.inventory[c.id as keyof Inventory]);
                  const qty = Number(state.resources[c.id as keyof typeof state.resources] ?? 0);
                  return (
                    <div key={c.id} className="p-2 border border-emerald-900/30 bg-black/40">
                      <div className="flex justify-between text-[9px] mb-2 uppercase">
                        <span className="text-emerald-500">{c.label}</span>
                        <span className="text-emerald-400">
                          {isKit ? (owned ? 'OWNED' : 'NOT OWNED') : `Qty: ${qty}`}
                        </span>
                      </div>
                      <ActionButton
                        actionId="DISPENSE_CONSUMABLE"
                        label={owned ? 'In your kit' : `Dispense (P/N: ${c.pn})`}
                        onClick={() => onAction('DISPENSE_CONSUMABLE', { ...c })}
                        cost={owned ? undefined : { label: 'CR', value: c.cost }}
                        disabled={owned || state.resources.credits < (c.cost ?? 0)}
                        className="mb-0 py-1"
                      />
                    </div>
                  );
                })}
              </div>
            </Reveal>

            <Reveal
              any={['MIX_PAINT', 'SONIC_CLEAN']}
              className="p-4 border border-red-900 bg-black/40"
            >
              <h4 className="text-[10px] text-red-600 uppercase mb-4 font-bold tracking-widest border-l-2 border-red-600 pl-3">
                Nasty Stuff / Hazardous
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <ActionButton
                  actionId="MIX_PAINT"
                  label="Mix Touch-up Paint"
                  onClick={() => onAction('MIX_PAINT')}
                  description="Needs MEK. Hazardous fumes."
                  cost={{ label: 'MEK', value: 1 }}
                  className="border-red-900 text-red-400"
                />
                <ActionButton
                  actionId="SONIC_CLEAN"
                  label="Sonic Cleaning"
                  onClick={() => onAction('SONIC_CLEAN')}
                  disabled={!state.inventory.sonicCleaner}
                  description="Needs SNC-ULTRA. High noise."
                  cost={{ label: 'FOCUS', value: 10 }}
                />
              </div>
            </Reveal>
          </div>
        );
      }

      case TabType.APRON_LINE: {
        const activeAircraft = state.activeAircraft
          ? aircraftData.find((a) => a.id === state.activeAircraft!.id)
          : null;
        const assignedTask = state.activeAircraft?.task;
        const actionCosts = { TRANSIT_CHECK: 12, DAILY_CHECK: 25, ETOPS_CHECK: 40 };
        const taskCost = assignedTask ? actionCosts[assignedTask] : 0;

        return (
          <div className="space-y-6">
            <h3 className="text-xs text-emerald-500 uppercase tracking-widest border-b border-emerald-900/30 pb-2">
              Tarmac & Line Operations
            </h3>
            {petWidget}

            {activeAircraft && assignedTask ? (
              <div className="space-y-4">
                <h4 className="text-[10px] text-amber-500 uppercase font-bold tracking-widest border-l-2 border-amber-600 pl-3">
                  Current Assignment
                </h4>
                <div
                  className={`p-4 border ${activeAircraft.isSuspicious ? 'border-red-900 bg-red-950/10' : 'border-emerald-900/40 bg-black/40'}`}
                >
                  <h4
                    className={`text-sm ${activeAircraft.isSuspicious ? 'text-red-500' : 'text-emerald-600'} uppercase mb-2 font-bold tracking-widest`}
                  >
                    {activeAircraft.name}
                  </h4>
                  <p
                    className={`text-[10px] ${activeAircraft.isSuspicious ? 'text-red-500' : 'text-emerald-600'} mb-4`}
                  >
                    {activeAircraft.description}
                  </p>
                  <p className="text-[9px] uppercase text-amber-400 mb-4">
                    Assigned Task:{' '}
                    <span className="font-bold">{assignedTask.replace(/_/g, ' ')}</span>
                  </p>
                  <ActionButton
                    label={`Perform ${assignedTask.replace(/_/g, ' ')}`}
                    onClick={() =>
                      onAction('AIRCRAFT_ACTION', {
                        aircraftId: activeAircraft.id,
                        actionType: assignedTask,
                      })
                    }
                    cost={{ label: 'FOCUS', value: taskCost }}
                    className="border-amber-600 text-amber-400"
                    disabled={state.resources.focus < taskCost}
                    {...getHazardLockedProps('AIRCRAFT_ACTION')}
                  />
                  <div className="grid grid-cols-2 gap-3 mt-4">
                    <ActionButton
                      label="Read Flight Log"
                      onClick={() =>
                        onAction('AIRCRAFT_ACTION', {
                          aircraftId: activeAircraft.id,
                          actionType: 'READ_FLIGHT_LOG',
                        })
                      }
                      cost={{ label: 'FOCUS', value: 5 }}
                      {...getHazardLockedProps('AIRCRAFT_ACTION')}
                    />
                    {activeAircraft.id !== AircraftType.A300_CARGO && (
                      <ActionButton
                        label="Read Cabin Log"
                        onClick={() =>
                          onAction('AIRCRAFT_ACTION', {
                            aircraftId: activeAircraft.id,
                            actionType: 'READ_CABIN_LOG',
                          })
                        }
                        cost={{ label: 'FOCUS', value: 5 }}
                      />
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <Reveal
                id="GET_NEW_AIRCRAFT_TASK"
                className="p-4 border border-emerald-900/40 bg-black/40 text-center"
              >
                <h4 className="text-sm text-emerald-600 uppercase mb-4 font-bold tracking-widest">
                  Awaiting Assignment
                </h4>
                <p className="text-xs text-emerald-600 mb-6">
                  Report to the line lead to get your next task.
                </p>
                <ActionButton
                  actionId="GET_NEW_AIRCRAFT_TASK"
                  label="Get Next Assignment"
                  onClick={() => onAction('GET_NEW_AIRCRAFT_TASK')}
                  description="Receive a randomized aircraft and task for this shift."
                />
              </Reveal>
            )}

            {activeAircraft && (
              <div className="p-4 border border-emerald-900/40 bg-black/40">
                <h4 className="text-[10px] text-emerald-600 uppercase mb-4 font-bold tracking-widest">
                  Engineering Technical Services
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <ActionButton
                    label="Inspect Components"
                    onClick={() => setIsComponentModalOpen(true)}
                    description="Verify provenance and check for installed rotables."
                    className="border-emerald-700/50 text-emerald-400"
                  />
                  <ActionButton
                    actionId="DOWNLOAD_DATA"
                    label="Download Flight Data"
                    onClick={() =>
                      onAction('DOWNLOAD_DATA', { type: Math.random() > 0.5 ? 'FDR' : 'AIMS' })
                    }
                    cost={{ label: 'FOCUS', value: 10 }}
                    description="Connect to the Data Loader. Extract raw parameters."
                    className="border-blue-900/50 text-blue-400"
                  />
                </div>
              </div>
            )}

            <Reveal
              any={[
                'MARSHALLING',
                'FOD_SWEEP',
                'LISTEN_RADIO',
                'SMOKE_CIGARETTE',
                'DRINK_GALLEY_COFFEE',
                'SCAVENGE_GALLEYS',
                'WATCH_RUNWAY',
                'SMALL_TALK_CABIN',
                'SERVICE_LAVATORY',
                'OBSERVE_SEDAN',
              ]}
              className="p-4 border border-emerald-900/40 bg-black/40"
            >
              <h4 className="text-[10px] text-emerald-600 uppercase mb-4 font-bold tracking-widest">
                General Ramp Actions
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <ActionButton
                  actionId="MARSHALLING"
                  label="Marshal Aircraft"
                  onClick={() => onAction('MARSHALLING')}
                  cost={{ label: 'FOCUS', value: 15 }}
                  description="Guide aircraft to parking. Precision required."
                  {...getLockedProps('MARSHALLING')}
                  {...getHazardLockedProps('MARSHALLING')}
                />
                <ActionButton
                  actionId="FOD_SWEEP"
                  label="Apron FOD Sweep"
                  onClick={() => onAction('FOD_SWEEP')}
                  cost={{ label: 'FOCUS', value: 5 }}
                  description="Search for stray rivets and debris."
                  {...getHazardLockedProps('FOD_SWEEP')}
                />
                <ActionButton
                  actionId="LISTEN_RADIO"
                  label="Listen to Radio"
                  onClick={() => onAction('LISTEN_RADIO')}
                  cost={{ label: 'FOCUS', value: 0 }}
                  disabled={!state.inventory.radio}
                  description={
                    !state.inventory.radio
                      ? 'Radio required to listen to signals.'
                      : 'Tune into Line Maint. VHF 141.80. Listen for lead, A/C on ground, and... other signals.'
                  }
                  {...getLockedProps('LISTEN_RADIO')}
                />
                <ActionButton
                  actionId="SMOKE_CIGARETTE"
                  label={`Smoke A Cigarette ${state.personalInventory['winston_pack'] ? `(${state.personalInventory['winston_pack']})` : ''}`}
                  onClick={() => onAction('SMOKE_CIGARETTE')}
                  cooldown={120000}
                  disabled={(state.personalInventory['winston_pack'] || 0) < 1}
                  description={
                    (state.personalInventory['winston_pack'] || 0) > 0
                      ? 'Retreat to your truck for a smoke. +5 Focus, +5 Sanity. Reduces Stress & Fatigue.'
                      : 'You need a pack of smokes first. Check the Canteen.'
                  }
                  {...getLockedProps('SMOKE_CIGARETTE')}
                />
                <ActionButton
                  actionId="DRINK_GALLEY_COFFEE"
                  label="Drink Galley Coffee"
                  onClick={() => onAction('DRINK_GALLEY_COFFEE')}
                  cooldown={60000}
                  description="Find a leftover pot of coffee. Tastes like kerosene. +10 Focus, -5 Sanity."
                  {...getLockedProps('DRINK_GALLEY_COFFEE')}
                />
                <ActionButton
                  actionId="SCAVENGE_GALLEYS"
                  label="Scavenge Galleys"
                  onClick={() => onAction('SCAVENGE_GALLEYS')}
                  cost={{ label: 'FOC', value: 5 }}
                  description="HIGH RISK. Rummage through parked aircraft galleys for leftovers. Increases suspicion."
                  className="border-amber-800 text-amber-500"
                  {...getLockedProps('SCAVENGE_GALLEYS')}
                  {...getHazardLockedProps('SCAVENGE_GALLEYS')}
                />
                <ActionButton
                  actionId="WATCH_RUNWAY"
                  label="Watch Runway Landings"
                  onClick={() => onAction('WATCH_RUNWAY')}
                  cost={{ label: 'FOC', value: 2 }}
                  cooldown={30000}
                  description="Take a moment to watch the arrivals and judge the pilots' skills. A brief distraction."
                  {...getLockedProps('WATCH_RUNWAY')}
                  {...getHazardLockedProps('WATCH_RUNWAY')}
                />
                <ActionButton
                  actionId="SMALL_TALK_CABIN"
                  label="Small Talk (Cabin Crew)"
                  onClick={() => onAction('SMALL_TALK_CABIN')}
                  cost={{ label: 'FOCUS', value: 5 }}
                  description="Chat with flight attendants during turnaround. They notice things passengers don't."
                />
                <ActionButton
                  actionId="SERVICE_LAVATORY"
                  label="Service Lavatory"
                  onClick={() => onAction('SERVICE_LAVATORY')}
                  cost={{ label: 'FOCUS', value: 15 }}
                  description="A disgusting but necessary job. Sometimes things get left behind."
                  {...getHazardLockedProps('SERVICE_LAVATORY')}
                />
                <ActionButton
                  actionId="OBSERVE_SEDAN"
                  label="Observe Sedan"
                  onClick={() => onAction('OBSERVE_SEDAN')}
                  cost={{ label: 'FOCUS', value: 10 }}
                  description="That black sedan is always parked by the perimeter fence. Always empty. Watch it."
                  className="border-amber-800 text-amber-500"
                />
              </div>
            </Reveal>

            <Reveal
              any={['OBSERVE_CORROSION_CORNER', 'SCAVENGE_CORROSION_CORNER', ENDINGS.ALIEN.action]}
              className="mt-8 p-4 border border-zinc-700 bg-black/20"
            >
              <h4 className="text-[10px] text-zinc-400 uppercase mb-4 font-bold tracking-widest">
                Corrosion Corner
              </h4>
              <ActionButton
                actionId="OBSERVE_CORROSION_CORNER"
                label="Observe from Corrosion Corner"
                onClick={() => onAction('OBSERVE_CORROSION_CORNER')}
                cost={{ label: 'FOCUS', value: 10 }}
                description="Use the derelict airframes as cover to observe the tarmac for unusual activity."
              />
              {getEndingAvailability(state).ALIEN.available && (
                <ActionButton
                  actionId={ENDINGS.ALIEN.action}
                  label={ENDINGS.ALIEN.label}
                  onClick={() => onAction(ENDINGS.ALIEN.action)}
                  cost={{ label: 'FOCUS', value: 100 }}
                  disabled={state.resources.focus < 100}
                  description={ENDINGS.ALIEN.prompt}
                  className="mt-4 border-purple-500 text-purple-400 glow-pulse-border"
                />
              )}
              <ActionButton
                actionId="SCAVENGE_CORROSION_CORNER"
                label="Scavenge Old Airframes"
                onClick={() => onAction('SCAVENGE_CORROSION_CORNER')}
                cost={{ label: 'FOCUS', value: 40 }}
                description="HIGH RISK. Cannibalize parts from the grounded fleet. These components are untraceable and may be unstable."
                className="border-amber-800 text-amber-500"
              />
            </Reveal>

            <Reveal id="BUY_SHOP_ITEM" className="mt-8 p-4 border border-emerald-900 bg-black/20">
              <h4 className="text-[10px] text-emerald-600 uppercase mb-4 font-bold tracking-widest">
                External Fleet Support
              </h4>
              <div className="grid grid-cols-1 gap-2">
                {itemsData.shop
                  .filter((i) => i.category === 'line')
                  .map(
                    (item) =>
                      !state.inventory[item.id as keyof Inventory] && (
                        <ActionButton
                          actionId="BUY_SHOP_ITEM"
                          key={item.id}
                          label={`Purchase ${item.label}`}
                          cost={{ label: 'Credits', value: item.cost }}
                          onClick={() =>
                            onAction('BUY_SHOP_ITEM', { item: item.id, cost: item.cost })
                          }
                          description={`Heavy equipment P/N: ${item.pn}`}
                        />
                      )
                  )}
              </div>
            </Reveal>

            {isComponentModalOpen && (
              <ComponentInspectionModal
                state={state}
                onAction={onAction}
                onClose={() => setIsComponentModalOpen(false)}
              />
            )}
          </div>
        );
      }

      case TabType.HANGAR: {
        const finding = state.flags.ndtFinding;
        return (
          <div className="space-y-6">
            <Reveal id="ui.header">
              <h3 className="text-xs text-emerald-500 uppercase tracking-widest border-b border-emerald-900/30 pb-2">
                Maint. Bay 7 SITREP
              </h3>
            </Reveal>
            {petWidget}
            <Reveal id="ui.workorder">{renderJobCard()}</Reveal>

            {!state.activeJob && (
              <Reveal
                id="ui.workorder"
                className="p-5 border border-emerald-900/40 bg-black/40 text-center mb-8"
              >
                <h4 className="text-sm text-emerald-600 uppercase mb-4 font-bold tracking-widest">
                  Awaiting Work Order
                </h4>
                <p className="text-xs text-emerald-600 mb-6">
                  The hangar is quiet. Too quiet. Request a new job packet from the supervisor.
                </p>
                <ActionButton
                  actionId="START_STANDARD_JOB"
                  label="Request Work Order"
                  onClick={() => onAction('START_STANDARD_JOB')}
                  cost={{ label: 'FOCUS', value: 5 }}
                  description="Pull a standard maintenance task from the queue."
                />
              </Reveal>
            )}

            {/* Stage 0: before anything else exists, a few lines of terminal. */}
            {!reveal.has('ui.log') && (
              <div className="font-mono text-xs leading-relaxed space-y-1">
                <p className="text-emerald-500">&gt; SHIFT 01 // BAY 7</p>
                <p className="text-emerald-600">
                  &gt; A lead points at the floor without looking up.
                </p>
                <p className="text-emerald-600">
                  &gt; "Walk the FOD line. Bring back anything that isn't floor."
                </p>
              </div>
            )}

            {/* Apprentice Task Cards */}
            <Reveal
              any={ROOKIE_TASK_LIST.map((t) => `PERFORM_ROOKIE_TASK:${t.id}`)}
              className="p-5 border border-emerald-900/40 bg-black/30"
            >
              <Reveal id="ui.log">
                <h4 className="text-[10px] text-emerald-600 uppercase mb-2 font-bold tracking-widest border-l-2 border-emerald-700 pl-3">
                  Apprentice Task Cards
                </h4>
                <p className="text-[9px] text-emerald-600 mb-4">
                  Supervised work. Somebody else signs it off, but the hours are yours and the
                  logbook is the only thing the examiners read.
                </p>
              </Reveal>
              <div className="grid grid-cols-2 gap-3">
                {ROOKIE_TASK_LIST.map((task) => {
                  const missing = missingToolFor(task, state.inventory);
                  return (
                    <ActionButton
                      actionId="PERFORM_ROOKIE_TASK"
                      revealId={`PERFORM_ROOKIE_TASK:${task.id}`}
                      key={task.id}
                      label={task.label}
                      onClick={() => onAction('PERFORM_ROOKIE_TASK', { id: task.id })}
                      cost={{ label: 'FOCUS', value: task.focus }}
                      description={
                        missing
                          ? `[LOCKED] Requires ${String(missing).toUpperCase()}.`
                          : `${task.description} Logs ${task.hours} technical hour(s).`
                      }
                      disabled={!!missing}
                      className={
                        missing
                          ? 'opacity-40 border-zinc-800 text-zinc-600 grayscale cursor-not-allowed'
                          : 'border-emerald-900/60 text-emerald-500'
                      }
                    />
                  );
                })}
              </div>
            </Reveal>

            {/* Anomaly Analysis */}
            {state.anomalies.length > 0 && (
              <Reveal
                id="ANALYZE_ANOMALY"
                className="p-5 border-2 border-purple-800 bg-purple-950/20 animate-pulse"
              >
                <h4 className="text-[10px] text-purple-400 uppercase mb-4 font-bold tracking-widest border-l-2 border-purple-500 pl-3">
                  Anomaly Analysis Bench
                </h4>
                {state.anomalies.map((anomaly) => (
                  <div key={anomaly.id} className="mb-3 p-3 bg-black/30 border border-purple-900">
                    <p className="text-purple-300 font-bold">{anomaly.name}</p>
                    <p className="text-[9px] text-purple-400 mt-1">"{anomaly.description}"</p>
                  </div>
                ))}
                <ActionButton
                  actionId="ANALYZE_ANOMALY"
                  label="Analyze Anomaly"
                  onClick={() => onAction('ANALYZE_ANOMALY')}
                  cost={{ label: 'FOCUS/SAN', value: 60 }}
                  description="HIGH RISK. Attempt to deconstruct and understand the anomalous component. May yield rare resources or result in a containment breach."
                  className="border-purple-600 text-purple-300"
                />
              </Reveal>
            )}

            <Reveal
              any={['LISTEN_FUSELAGE', 'CHECK_REDACTED_LOGS']}
              className="p-5 border border-purple-900/60 bg-purple-950/10"
            >
              <h4 className="text-[10px] text-purple-400 uppercase mb-4 font-bold tracking-widest border-l-2 border-purple-500 pl-3">
                Investigation
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <ActionButton
                  actionId="LISTEN_FUSELAGE"
                  label="Listen to the Fuselage"
                  onClick={() => onAction('LISTEN_FUSELAGE')}
                  cost={{ label: 'SANITY', value: 20 }}
                  description="Press your ear against the cold skin of an aircraft. Listen for its secrets."
                />
                <ActionButton
                  actionId="CHECK_REDACTED_LOGS"
                  label="Check Redacted Log Entries"
                  onClick={() => onAction('CHECK_REDACTED_LOGS')}
                  cost={{ label: 'FOCUS', value: 30 }}
                  description="Use a flashlight to try and read through the black ink on old, physical logbooks."
                />
              </div>
            </Reveal>

            {/* NDT Section */}
            <Reveal
              any={[
                'PERFORM_NDT',
                'PERFORM_HFEC_SCAN',
                'PERFORM_BORESCOPE_INSPECTION',
                'PERFORM_DYE_PENETRANT',
                'QUALIFY_DYE_PENETRANT',
              ]}
              className="p-5 border border-blue-900/60 bg-blue-950/10"
            >
              <h4 className="text-[10px] text-blue-400 uppercase mb-4 font-bold tracking-widest border-l-2 border-blue-500 pl-3">
                Non-Destructive Testing (NDT)
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <ActionButton
                  actionId="PERFORM_NDT"
                  label="NDT Ultrasonic Scan"
                  onClick={() => onAction('PERFORM_NDT')}
                  cost={{ label: 'FOCUS', value: 20 }}
                  description="Detect subsurface structural fractures. Certified work: NDT Level I."
                  disabled={!!finding}
                  {...getCertLockedProps('PERFORM_NDT')}
                  {...getLockedProps('PERFORM_NDT')}
                />
                <ActionButton
                  actionId="PERFORM_HFEC_SCAN"
                  label="Perform HFEC Scan"
                  onClick={() => onAction('PERFORM_HFEC_SCAN')}
                  cost={{ label: 'FOCUS', value: 25 }}
                  description="Use High-Frequency Eddy Current to find cracks in conductive materials. Requires HFEC Scanner and an eddy current certification."
                  disabled={!!finding}
                  {...getCertLockedProps('PERFORM_HFEC_SCAN')}
                  {...getLockedProps('PERFORM_HFEC_SCAN')}
                />
                <ActionButton
                  actionId="PERFORM_BORESCOPE_INSPECTION"
                  label="Borescope Inspection"
                  onClick={() => onAction('PERFORM_BORESCOPE_INSPECTION')}
                  cost={{ label: 'FOCUS', value: 30 }}
                  description="Inspect engine internals for wear and foreign objects. Certified work: NDT Level I."
                  disabled={!!finding}
                  {...getCertLockedProps('PERFORM_BORESCOPE_INSPECTION')}
                  {...getLockedProps('PERFORM_BORESCOPE_INSPECTION')}
                />
                <ActionButton
                  actionId="PERFORM_DYE_PENETRANT"
                  label="Dye Penetrant Check"
                  onClick={() => onAction('PERFORM_DYE_PENETRANT')}
                  cost={{ label: 'FOCUS', value: 15 }}
                  description="Solvent clean, penetrant, developer. Surface-breaking defects only. Consumes 1 MEK. Requires the dye penetrant qualification."
                  disabled={!!finding}
                  {...getCertLockedProps('PERFORM_DYE_PENETRANT')}
                  {...getLockedProps('PERFORM_DYE_PENETRANT')}
                />
              </div>
              <div className="mt-3">
                {/* A qualification is held once and for good: the reducer
                    refuses a second request, so the button stops offering it
                    rather than charging focus for the refusal. */}
                <ActionButton
                  actionId="QUALIFY_DYE_PENETRANT"
                  label="Request Dye Penetrant Sign-Off"
                  onClick={() => onAction('QUALIFY_DYE_PENETRANT')}
                  cost={{ label: 'FOCUS', value: 10 }}
                  description={
                    hasDyePenetrantQualification(state.inventory)
                      ? 'Already signed off. The training record carries the initials.'
                      : 'Work a scrap panel under a senior technician until he initials your training record. No NDT Level I required.'
                  }
                  disabled={hasDyePenetrantQualification(state.inventory)}
                  {...getLockedProps('QUALIFY_DYE_PENETRANT')}
                />
              </div>
            </Reveal>

            {/* Findings Section */}
            {finding && (
              <div className="p-5 border-2 border-amber-800 bg-amber-950/20 animate-pulse">
                <h4 className="text-[10px] text-amber-400 uppercase mb-4 font-bold tracking-widest border-l-2 border-amber-500 pl-3">
                  Findings & Discrepancies
                </h4>
                <div className="mb-3 p-3 bg-black/30 border border-amber-900">
                  <p className="text-amber-300 font-bold uppercase text-sm">
                    [{finding.severity}] {finding.type} Finding
                  </p>
                  <p className="text-[10px] text-amber-400 mt-1">"{finding.description}"</p>
                </div>
                <ActionButton
                  actionId="CREATE_NON_ROUTINE_REPORT"
                  label="File Non-Routine Report"
                  onClick={() => onAction('CREATE_NON_ROUTINE_REPORT')}
                  description="Log the finding and generate a non-routine work card. This will clear the finding and allow further NDT work."
                  className="border-amber-600 text-amber-300"
                />
              </div>
            )}

            {/* Sub-Level Storage 3 Access */}
            {state.flags.sls3Unlocked && (
              <Reveal
                id="DESCEND_INTO_SLS3"
                className="p-5 border-2 border-red-900/60 bg-black/40 mt-6"
              >
                <h4 className="text-[10px] text-red-500 uppercase mb-4 font-bold tracking-widest border-l-2 border-red-600 pl-3">
                  Sub-Level Storage 3 Access
                </h4>
                <p className="text-[9px] text-red-500 mb-4">
                  A heavy steel hatch, almost completely hidden. The air that seeps from the cracks
                  smells of rust and ozone. This place is not on any official schematic.
                </p>
                <ActionButton
                  actionId="DESCEND_INTO_SLS3"
                  label="Descend into SLS-3"
                  onClick={() => onAction('DESCEND_INTO_SLS3')}
                  cost={{ label: 'FOC/SAN', value: 25 }}
                  description="EXTREME RISK. Explore the off-the-books sub-level. You might find valuable, untraceable components... or something else."
                  className="border-red-700 text-red-400"
                  cooldown={60000}
                />
              </Reveal>
            )}

            <Reveal
              id="ui.header"
              className="p-4 border border-emerald-900/20 bg-emerald-950/5 mt-4"
            >
              <h4 className="text-[10px] text-emerald-600 uppercase mb-2 font-bold tracking-widest">
                Hangar Environment
              </h4>
              <p className="text-[9px] text-emerald-600 opacity-60 mb-4">
                The massive steel rafters groan under the weight of the dark. Somewhere in the back,
                an APU is testing itself without a crew.
              </p>
              <ActionButton
                label="View Bulletin Board"
                onClick={onOpenBulletinBoard}
                description="Check the latest company news, staff rosters, and rumors."
                className="border-emerald-800/50 text-emerald-600"
              />
            </Reveal>
          </div>
        );
      }

      case TabType.CANTEEN:
        return (
          <>
            {petWidget}
            <CanteenTab state={state} onAction={onAction} />
          </>
        );
      case TabType.TERMINAL:
        return <TerminalTab state={state} onAction={onAction} />;
      case TabType.OFFICE:
        return (
          <>
            {petWidget}
            <OfficeTab state={state} onAction={onAction} />
          </>
        );
      case TabType.HR_FLOOR:
        return <HRFloorTab state={state} onAction={onAction} />;
      case TabType.BACKSHOPS:
        return <BackshopsTab state={state} onAction={onAction} />;
      case TabType.TRAINING:
        return <TrainingTab state={state} onAction={onAction} />;
      case TabType.AOG_DEPLOYMENT:
        return <AogTab state={state} onAction={onAction} />;
      default:
        return (
          <div className="text-center opacity-30 mt-20 text-xs tracking-widest">
            COMMUNICATION LOST
          </div>
        );
    }
  };

  return (
    <FocusCostModifierProvider
      value={calculateFocusModifier(state.hfStats?.fatigue, state.activeHazards || [])}
    >
      <PlayerLevelProvider value={state.resources.level}>
        <PlayerXpProvider value={state.resources.experience}>
          <div ref={panelRef} className="w-full">
            {renderActiveEvent()}
            {renderActiveScenario()}
            {renderContent()}
            {(state.activeEvent?.id === 'FOUND_PHOTO_EVENT' || state.activeEvent?.imagePath) && (
              <React.Suspense fallback={null}>
                <PhotoModal
                  isOpen={isPhotoModalOpen}
                  onClose={() => setIsPhotoModalOpen(false)}
                  imagePath={state.activeEvent?.imagePath || '/images/found_photo.png'}
                  title={state.activeEvent?.title || 'RECOVERED ARCHIVE #770'}
                  description={
                    state.activeEvent?.description ||
                    'DATE: UNKNOWN // SUBJECT: UNKNOWN // STATUS: CLASSIFIED'
                  }
                />
              </React.Suspense>
            )}
          </div>
        </PlayerXpProvider>
      </PlayerLevelProvider>
    </FocusCostModifierProvider>
  );
};

export default ActionPanel;
