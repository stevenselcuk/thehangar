import { SYSTEM_LOGS } from '../data/flavor.ts';
import { createProgression, grandfatherProgression } from '../logic/unlockEngine.ts';
import { selectJobPool } from '../data/jobs.ts';
import { getAllUnlockedFlags, getMilestoneForLevel } from '../data/levelMilestones.ts';
import { vendingData } from '../data/vending.ts';
import { GameState, JobCard } from '../types.ts';
import { sanitizeGameState } from './stateValidator.ts';

/**
 * Merges saved data onto a defaults object, keeping only keys that exist on
 * the defaults object. Plain object spread merge (`{ ...defaults, ...saved }`)
 * fills in missing fields but can never remove one: if a schema field was
 * later deleted, a save written while it still existed reintroduces it as an
 * orphan key on every load. This allowlist merge guarantees both directions:
 * a field missing from `saved` takes the default, and a field present in
 * `saved` but absent from `defaultsObj` is dropped.
 */
const mergeKnownFields = <T extends object>(defaultsObj: T, saved: unknown): T => {
  const merged: T = { ...defaultsObj };
  if (saved && typeof saved === 'object') {
    (Object.keys(defaultsObj) as (keyof T)[]).forEach((key) => {
      if (key in (saved as object)) {
        merged[key] = (saved as T)[key];
      }
    });
  }
  return merged;
};

export const generateVendingPrices = (): Record<string, number> => {
  const prices: Record<string, number> = {};
  vendingData.forEach((item) => {
    if (item.cost === 0) {
      prices[item.id] = 0;
    } else {
      prices[item.id] = Math.floor(Math.random() * 26) + 5;
    }
  });
  return prices;
};

/**
 * Raise a work order for a technician at `level`.
 *
 * The pool is tier-filtered exactly as START_STANDARD_JOB filters it: a
 * level-0 technician handed a standard card would hold a work order they
 * have no tool to close.
 */
export const createJob = (level: number = 0): JobCard => {
  const pool = selectJobPool(level);
  const template = pool[Math.floor(Math.random() * pool.length)];
  const duration = 120000 + Math.random() * 240000;
  return {
    ...template,
    id: Math.random().toString(36).substr(2, 6),
    timeLeft: duration,
    totalTime: duration,
  } as JobCard;
};

export const createInitialState = (): GameState => {
  const state: GameState = {
    time: {
      totalPlayTime: 0,
      sessionTime: 0,
      shiftTime: 0,
      shiftCycle: 1,
      lastTick: Date.now(),
    },
    resources: {
      alclad: 50,
      titanium: 0,
      fiberglass: 0,
      rivets: 50,
      hiloks: 0,
      collars: 0,
      grommets: 0,
      steelWire: 0,
      skydrol: 0,
      mek: 0,
      grease: 0,
      sealant: 0,
      health: 100,
      sanity: 100,
      suspicion: 0,
      focus: 100,
      experience: 0,
      level: 0,
      credits: 100,
      kardexFragments: 0,
      crystallineResonators: 0,
      bioFilament: 0,
      technicalLogbookHours: 0,
      syndicateReputation: 0,
      unionReputation: 0,
      canned_tuna: 0,
      contaminatedSkydrol: 0,
      primer: 0,
      ventilationUnit: 0,
      ppeMask: 0,
      nitrileGloves: 0,
      // Medical
      paracetamol: 0,
      ibuprofen: 0,
      naproxen: 0,
      ketamine: 0,
      firstAidKit: 0,
      calibrationGas: 0,
      // New items
      hardwareBolts: 0,
      threadlocker: 0,
      cableTools: 0,
      fdrData: 0,
      fqpu: 0,
      pressureTransducer: 0,
      aimsData: 0,
      ram: 0,
      smokeDetector: 0,
      doorSeal: 0,
      balanceWeights: 0,
      autopilotComputer: 0,
      rudderFeelComputer: 0,
      emergencyBatteryPack: 0,
      adfReceiver: 0,
      flightComputerMemory: 0,
    },
    inventory: {
      flashlight: true,
      pencil: true,
      ruler: false,
      inspectionMirror: false,
      notebook: true,
      leatherman: false,
      radio: false,
      technicianToolbox: false,
      torxScrewdriver: false,
      snapOnWrenchSet: false,
      snaponToolbox: false,
      hammer: false,
      atlasCopcoDrill: false,
      rivetGun: false,
      allenKeys: false,
      torquemeter: false,
      malabar: false,
      greaseGun: false,
      airDataTestBox: false,
      hfecDevice: false,
      rototestDevice: false,
      orbitalSander: false,
      irLamp: false,
      sonicCleaner: false,
      hasAPLicense: false,
      apWrittenPassed: false,
      apPracticalPassed: false,
      hasAvionicsCert: false,
      isToolboxWithPlayer: true,
      pcAssembled: false,
      pcGpuUpgrade: false,
      pcHddUpgrade: false,
      foundRetiredIDCard: false,
      ford150: false,
      tireKit: false,
      mixedTouchUpPaint: 0,
      mainboard: false,
      graphicCard: false,
      cdRom: false,
      floppyDrive: false,
      metallicSphere: false,
      earmuffs: false,
      pressureStandard: false,
      referenceTransducer: false,
      hasTruckLockbox: false,
      hasHfInitial: false,
      hasHfRecurrent: false,
      hasFts: false,
      hasHdi: false,
      hasNdtLevel1: false,
      hasNdtLevel2: false,
      hasNdtLevel3: false,
      ndtCerts: [],
      hasEasaB1_1: false,
      hasEasaB2: false,
      hasEasaC: false,
      typeRating737: 0,
      typeRatingA330: 0,
      wrench: false,
      canned_tuna: false,
    },
    personalInventory: { wallet: 1 },
    rotables: [],
    anomalies: [],
    toolConditions: {
      leatherman: 100,
      torxScrewdriver: 100,
      snapOnWrenchSet: 100,
      hammer: 100,
      atlasCopcoDrill: 100,
      rivetGun: 100,
      torquemeter: 100,
      airDataTestBox: 100,
      hfecDevice: 100,
      rototestDevice: 100,
    },

    notificationQueue: [],
    flags: {
      foundNote: false,
      lightsFlickered: false,
      officeUnlocked: false,
      hangarUnlocked: true,
      tarmacUnlocked: true,
      foundManifest: false,
      revealedTruth: false,
      kardexActive: false,
      suitsVisiting: false,
      underSurveillance: false,
      nightCrewActive: false,
      isHallucinating: false,
      isAfraid: false,
      toolroomMasterPissed: false,
      nightCrewUnlocked: false,
      transitCheckDelegationActive: false,
      activeComponentFailure: null,
      suspicionEvent30Triggered: false,
      suspicionEvent60Triggered: false,
      suspicionEvent90Triggered: false,
      autoSrfActive: false,
      venomSurgeActive: false,
      migraineActive: false,
      onPerformanceImprovementPlan: false,
      janitorPresent: false,
      ndtFinding: null,
      sls3Unlocked: false,
      storyFlags: {},
      janitorArcStage: 0,
      toolroomMasterArcStage: 0,
      endingTriggered: null,
      foundPhoto: false,
      foundSnapon: false,
    },

    hfStats: {
      fatigue: 0,
      noiseExposure: 0,
      socialStress: 0,
      trainingProgress: 0,
      compliancePressureTimer: 0,
      efficiencyBoost: 0,
      temperature: 20,
      lightingLevel: 1.0,
      fearTimer: 0,
      venomSurgeTimer: 0,
      toolroomMasterCooldown: 0,
      migraineTimer: 0,
      performanceReviewCooldown: 0,
      janitorCooldown: 0,
      scheduleCompressionTimer: 0,
      sanityShieldTimer: 0,
      foundLoopholeTimer: 0,
      clearanceLevel: 1,
      hfRecurrentDueDate: 0,
      restCooldown: 0,
    },
    proficiency: {
      skillPoints: 0,
      unlocked: [],
      unlockedBonuses: [],
      easaModulesPassed: [],
    },
    stats: {
      jobsCompleted: 0,
      srfsFiled: 0,
      ndtScansPerformed: 0,
      anomaliesAnalyzed: 0,
      rotablesRepaired: 0,
      rotablesScavenged: 0,
      eventsResolved: 0,
      accessViolations: 0,
    },
    archiveTerminal: {
      output: [
        '============================================================================',
        '      [REDACTED] AEROSPACE - PERSONNEL ARCHIVAL SYSTEM (RAS-TERM v3.1)',
        '============================================================================',
        '',
        '                            /\\',
        '                           //\\\\',
        '                          //--\\\\',
        '                         //----\\\\',
        '                        //------\\\\',
        '                       //--------\\\\',
        '                      //----------\\\\',
        '',
        '      SYSTEM SECURE. UNAUTHORIZED ACCESS WILL BE LOGGED AND PROSECUTED.',
        '',
        "      Type 'help' for a list of available commands.",
        '============================================================================',
        '',
      ],
      lastCommand: '',
      securityAlertTimer: 0,
    },
    maintenanceTerminal: {
      output: [
        '============================================================================',
        '      ZEBRA MC9300 - MAINTENANCE LOG & ARCHIVE (MLA v1.2)',
        '============================================================================',
        '',
        '                      .---------------------.',
        '                      | [ ] [ ] [ ] [ ] [ ] |',
        '                      | .-----------------. |',
        '                      | |                 | |',
        '                      | |  MLA v1.2       | |',
        '                      | |  SYSTEM READY   | |',
        '                      | |                 | |',
        "                      | '-----------------' |",
        '                      | [F1] [F2] [F3] [F4] |',
        '                      | [ 1] [ 2] [ 3] [ S] |',
        '                      | [ 4] [ 5] [ 6] [ E] |',
        '                      | [ 7] [ 8] [ 9] [ N] |',
        '                      | [ .] [ 0] [<-] [ D] |',
        "                      '---------------------'",
        '',
        '      Logged in as: Tech 770-M-9M-MRO',
        '      STATUS: Connected to Hangar Bay 4 Local Network.',
        '',
        "      Type 'help' for a list of available commands.",
        '============================================================================',
        '',
      ],
      lastCommand: '',
    },
    activeJob: createJob(),
    activeEvent: null,
    activeHazards: [],
    activeAircraft: null,
    activeChemicalProcess: null,
    activeScenario: null,
    vendingPrices: generateVendingPrices(),
    calibrationMinigame: { active: false, toolId: null, toolLabel: null },
    logs: [{ id: '1', text: SYSTEM_LOGS.BOOT, type: 'info', timestamp: Date.now() }],
    journal: [],
    mail: [
      {
        id: 'welcome-msg',
        from: 'IT_ADMIN',
        subject: 'System Migration Complete',
        body: 'Welcome to the new [REDACTED] Maintenance System. Your credentials have been transferred. \n\nREMINDER: Unauthorized access to Archive files is strictly monitored. Report any anomalies to your Supervisor immediately.',
        read: false,
      },
    ],
    lastUpdate: Date.now(),
    eventTimestamps: {},
    aog: {
      active: false,
      stationId: null,
      scenarioId: null,
      startTime: 0,
      completedActions: [],
      currentProgress: 0,
      progressRequired: 100,
      actionInProgress: null,
    },
    procurement: {
      orders: [],
      catalogueUnlockLevel: 0,
    },
    toolroom: {
      status: 'OPEN',
      unavailableTools: [],
      nextStatusChange: Date.now() + 1000 * 60 * 60 * 4, // 4 hours
    },
    bulletinBoard: {
      activeIndices: {
        teamRosters: [0, 1, 2],
        companyNews: [0, 1, 2],
        deployments: [0, 1, 2],
        suitsIntel: [0, 1, 2],
        conspiracyTheories: [0, 1, 2],
      },
      mechanicOfTheMonthIndex: 0,
      lastUpdate: Date.now(),
    },
    pet: {
      name: 'F.O.D.',
      trust: 10,
      hunger: 50,
      location: 'HANGAR',
      mood: 'content',
      favouriteSpot: 'TOOLROOM',
      voidReturnAt: null,
      voidVisits: 0,
      cooldowns: {
        pet: 0,
        feed: 0,
        play: 0,
      },
      flags: {
        hasMet: true,
        isSleeping: false,
        isStaringAtNothing: false,
        foundGift: null,
      },
    },
    playerName: '[REDACTED]',
    employeeId: '000-0-00',
    progression: createProgression(),
  };

  getAllUnlockedFlags(0).forEach((flagKey) => {
    const key = flagKey as keyof GameState['flags'];
    if (typeof state.flags[key] === 'boolean') {
      (state.flags as unknown as Record<string, boolean>)[key] = true;
    }
  });

  return state;
};

export const loadState = (saveKey: string): GameState => {
  const saved = localStorage.getItem(saveKey);
  const defaults = createInitialState();
  if (saved) {
    try {
      const parsed = JSON.parse(saved);

      if (typeof parsed !== 'object' || parsed === null || !parsed.resources || !parsed.inventory) {
        console.warn('Saved data is corrupted or in an old format. Loading default state.');
        return defaults;
      }

      // Old saves kept earmuffs (bought from the consumables bin) as a count
      // in resources, where nothing read them. They are worn kit.
      if (parsed.resources?.earmuffs > 0 && parsed.inventory) {
        parsed.inventory.earmuffs = true;
      }

      const sanitized = sanitizeGameState({
        ...defaults,
        ...parsed,
        resources: mergeKnownFields(defaults.resources, parsed.resources),
        inventory: mergeKnownFields(defaults.inventory, parsed.inventory),
        hfStats: mergeKnownFields(defaults.hfStats, parsed.hfStats),
        flags: mergeKnownFields(defaults.flags, parsed.flags),
      });

      if (!sanitized) {
        console.warn('Saved data failed validation. Loading default state.');
        return defaults;
      }

      const loadedFlags = { ...defaults.flags, ...(sanitized.flags || {}) };
      // Removed manual resets to enforce state persistence

      loadedFlags.onPerformanceImprovementPlan =
        sanitized.flags.onPerformanceImprovementPlan || false;
      loadedFlags.janitorPresent = false;
      loadedFlags.ndtFinding = null;
      loadedFlags.migraineActive = false;
      loadedFlags.isHallucinating = false;
      loadedFlags.isAfraid = false;
      loadedFlags.storyFlags = sanitized.flags.storyFlags || {};

      const loadedLevel = sanitized.resources?.level ?? defaults.resources.level;
      if (loadedLevel >= 0) {
        const allMilestones = Array.from({ length: loadedLevel + 1 }, (_, i) =>
          getMilestoneForLevel(i)
        ).filter((m) => m !== undefined);
        allMilestones.forEach((milestone) => {
          if (milestone?.unlocks.flags) {
            milestone.unlocks.flags.forEach((flagKey) => {
              const key = flagKey as keyof GameState['flags'];
              if (typeof loadedFlags[key] === 'boolean' && loadedFlags[key] !== true) {
                (
                  loadedFlags as unknown as Record<
                    string,
                    boolean | number | string | null | object
                  >
                )[key] = true;
              }
            });
          }
        });
      }

      return {
        ...defaults,
        ...sanitized,
        activeEvent: null,
        activeHazards: [],
        activeScenario: null, // Scenarios don't persist through reloads
        activeAircraft: sanitized.activeAircraft || null, // Handle loading active aircraft
        anomalies: [],
        calibrationMinigame: defaults.calibrationMinigame,
        resources: { ...defaults.resources, ...sanitized.resources },
        inventory: { ...defaults.inventory, ...sanitized.inventory },
        flags: { ...defaults.flags, ...sanitized.flags, ...loadedFlags }, // Ensure defaults (new fields) are present
        notificationQueue: [], // Always start with empty queue
        hfStats: {
          ...defaults.hfStats,
          ...sanitized.hfStats,
          fearTimer: 0,
          migraineTimer: 0,
          compliancePressureTimer: 0,
          performanceReviewCooldown: 0,
          janitorCooldown: 0,
          sanityShieldTimer: 0,
          foundLoopholeTimer: 0,
          clearanceLevel: sanitized.hfStats?.clearanceLevel ?? 1,
          hfRecurrentDueDate: sanitized.hfStats?.hfRecurrentDueDate ?? 0,
        },
        proficiency: {
          ...mergeKnownFields(defaults.proficiency, sanitized.proficiency),
          easaModulesPassed: sanitized.proficiency?.easaModulesPassed || [],
        },
        stats: mergeKnownFields(defaults.stats, sanitized.stats),
        archiveTerminal: sanitized.archiveTerminal || defaults.archiveTerminal,
        maintenanceTerminal: sanitized.maintenanceTerminal || defaults.maintenanceTerminal,
        mail: sanitized.mail || [],
        rotables: sanitized.rotables || [],
        logs: sanitized.logs && sanitized.logs.length > 0 ? sanitized.logs : defaults.logs,
        progression:
          parsed.progression &&
          typeof parsed.progression === 'object' &&
          parsed.progression.unlocked
            ? {
                unlocked: parsed.progression.unlocked ?? {},
                counts: parsed.progression.counts ?? {},
                total: Number(parsed.progression.total) || 0,
              }
            : grandfatherProgression(loadedLevel),
        journal: sanitized.journal || defaults.journal,
        lastUpdate: Date.now(),

        aog: sanitized.aog || defaults.aog,
        procurement: sanitized.procurement || defaults.procurement,
        toolroom: sanitized.toolroom || defaults.toolroom,
        bulletinBoard: sanitized.bulletinBoard || defaults.bulletinBoard,
        pet: sanitized.pet || defaults.pet,
        playerName: sanitized.playerName || defaults.playerName,
        employeeId: sanitized.employeeId || defaults.employeeId,
      };
    } catch (e) {
      console.error('Failed to parse saved state:', e);
      return defaults;
    }
  }
  return defaults;
};
