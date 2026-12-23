import {
  createInitialState,
  createJob,
  generateVendingPrices,
  loadState,
} from '@/state/initialState';
import { GAME_CONSTANTS } from '@/data/constants.ts';
import { getAllUnlockedTabs } from '@/data/levelMilestones.ts';
import { isTabUnlocked } from '@/services/LevelManager.ts';
import type { GameState } from '@/types';
import { mockMathRandom } from '@/utils/testHelpers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('initialState', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('generateVendingPrices', () => {
    it('should generate prices for all vending items', () => {
      const prices = generateVendingPrices();

      expect(typeof prices).toBe('object');
      expect(Object.keys(prices).length).toBeGreaterThan(0);
    });

    it('should generate prices in range 5-30 or 0 for free items', () => {
      const restoreRandom = mockMathRandom('vending-test');

      const prices = generateVendingPrices();

      Object.entries(prices).forEach(([id, price]) => {
        if (id === 'tap_water') {
          expect(price).toBe(0);
        } else {
          expect(price).toBeGreaterThanOrEqual(5);
          expect(price).toBeLessThanOrEqual(30);
        }
        expect(Number.isInteger(price)).toBe(true);
      });

      restoreRandom();
    });

    it('should generate deterministic prices with seeded random', () => {
      const restore1 = mockMathRandom('vending-seed-1');
      const prices1 = generateVendingPrices();
      restore1();

      const restore2 = mockMathRandom('vending-seed-1');
      const prices2 = generateVendingPrices();
      restore2();

      expect(prices1).toEqual(prices2);
    });
  });

  describe('createJob', () => {
    it('should create a job with required properties', () => {
      const job = createJob();

      expect(job).toHaveProperty('id');
      expect(job).toHaveProperty('title');
      expect(job).toHaveProperty('description');
      expect(job).toHaveProperty('requirements');
      expect(job).toHaveProperty('rewardXP');
      expect(job).toHaveProperty('timeLeft');
      expect(job).toHaveProperty('totalTime');
    });

    it('should generate unique job IDs', () => {
      const job1 = createJob();
      const job2 = createJob();

      expect(job1.id).not.toBe(job2.id);
    });

    it('should set timeLeft equal to totalTime', () => {
      const job = createJob();

      expect(job.timeLeft).toBe(job.totalTime);
    });

    it('should generate time duration in range 120-360 seconds', () => {
      const restoreRandom = mockMathRandom('job-test');
      const job = createJob();

      expect(job.totalTime).toBeGreaterThanOrEqual(120000); // 120 seconds
      expect(job.totalTime).toBeLessThanOrEqual(360000); // 360 seconds

      restoreRandom();
    });

    it('should have positive rewardXP', () => {
      const job = createJob();

      expect(job.rewardXP).toBeGreaterThan(0);
    });
  });

  describe('createInitialState', () => {
    it('should create a valid initial game state', () => {
      const state = createInitialState();

      expect(state).toHaveProperty('resources');
      expect(state).toHaveProperty('inventory');
      expect(state).toHaveProperty('flags');
      expect(state).toHaveProperty('logs');
      expect(state).toHaveProperty('activeJob');
      expect(state).toHaveProperty('vendingPrices');
    });

    it('should start with correct initial resources', () => {
      const state = createInitialState();

      expect(state.resources.alclad).toBe(50);
      expect(state.resources.rivets).toBe(50);
      expect(state.resources.credits).toBe(100);
      expect(state.resources.sanity).toBe(100);
      expect(state.resources.suspicion).toBe(0);
      expect(state.resources.focus).toBe(100);
      expect(state.resources.experience).toBe(0);
      expect(state.resources.level).toBe(0);
    });

    it('should start with basic inventory items', () => {
      const state = createInitialState();

      expect(state.inventory.flashlight).toBe(true);
      expect(state.inventory.pencil).toBe(true);
      expect(state.inventory.notebook).toBe(true);
      expect(state.inventory.isToolboxWithPlayer).toBe(true);
      expect(state.inventory.hasAPLicense).toBe(false);
    });

    it('should start with hangar and tarmac unlocked', () => {
      const state = createInitialState();

      expect(state.flags.hangarUnlocked).toBe(true);
      expect(state.flags.tarmacUnlocked).toBe(true);
      expect(state.flags.officeUnlocked).toBe(false);
    });

    it('should initialize with an active job', () => {
      const state = createInitialState();

      expect(state.activeJob).not.toBeNull();
      expect(state.activeJob).toHaveProperty('id');
      expect(state.activeJob).toHaveProperty('title');
    });

    it('should have no active event initially', () => {
      const state = createInitialState();

      expect(state.activeEvent).toBeNull();
      expect(state.activeHazards).toEqual([]);
      expect(state.activeScenario).toBeNull();
    });

    it('should initialize tool conditions', () => {
      const state = createInitialState();

      expect(state.toolConditions.leatherman).toBe(100);
      expect(state.toolConditions.rivetGun).toBe(100);
      expect(Object.keys(state.toolConditions).length).toBeGreaterThan(0);
    });

    it('should have initial log message', () => {
      const state = createInitialState();

      expect(state.logs).toHaveLength(1);
      expect(state.logs[0].type).toBe('info');
    });

    it('should initialize archive terminal with welcome message', () => {
      const state = createInitialState();

      expect(state.archiveTerminal.output.length).toBeGreaterThan(0);
      expect(state.archiveTerminal.output.some((line) => line.includes('ARCHIVAL SYSTEM'))).toBe(
        true
      );
    });

    it('should initialize maintenance terminal with welcome message', () => {
      const state = createInitialState();

      expect(state.maintenanceTerminal.output.length).toBeGreaterThan(0);
      expect(state.maintenanceTerminal.output.some((line) => line.includes('MAINTENANCE'))).toBe(
        true
      );
    });

    it('should initialize proficiency state', () => {
      const state = createInitialState();

      expect(state.proficiency.skillPoints).toBe(0);
      expect(state.proficiency.unlocked).toEqual([]);
      expect(state.proficiency.easaModulesPassed).toEqual([]);
    });

    it('should initialize stats at zero', () => {
      const state = createInitialState();

      expect(state.stats.jobsCompleted).toBe(0);
      expect(state.stats.srfsFiled).toBe(0);
      expect(state.stats.eventsResolved).toBe(0);
    });

    it('should set lastUpdate to current time', () => {
      const before = Date.now();
      const state = createInitialState();
      const after = Date.now();

      expect(state.lastUpdate).toBeGreaterThanOrEqual(before);
      expect(state.lastUpdate).toBeLessThanOrEqual(after);
    });
  });

  describe('starting level', () => {
    it('starts at level 0, the orientation milestone', () => {
      const state = createInitialState();
      expect(state.resources.level).toBe(0);
    });

    it('grants the level-0 milestone tabs (HANGAR, CANTEEN) at init', () => {
      const state = createInitialState();
      const expectedTabs = getAllUnlockedTabs(0);

      // Level 0's milestone genuinely unlocks tabs (unlike flags, which it
      // has none of) — assert the fresh state actually reflects that, so a
      // regression that stops applying level-0 unlocks would fail this.
      expect(expectedTabs.length).toBeGreaterThan(0);
      for (const tab of expectedTabs) {
        expect(isTabUnlocked(tab, state)).toBe(true);
      }
    });
  });

  describe('loadState', () => {
    const SAVE_KEY = 'test-save-key';

    it('should return initial state when no saved data exists', () => {
      const state = loadState(SAVE_KEY);

      expect(state).toHaveProperty('resources');
      expect(state).toHaveProperty('inventory');
      expect(state.resources.sanity).toBe(100);
    });

    it('should load saved state from localStorage', () => {
      const savedState: Partial<GameState> = {
        resources: {
          alclad: 200,
          titanium: 0,
          fiberglass: 0,
          rivets: 0,
          hiloks: 0,
          collars: 0,
          grommets: 0,
          steelWire: 0,
          skydrol: 0,
          mek: 0,
          grease: 0,
          sealant: 0,
          sanity: 100,
          suspicion: 0,
          focus: 100,
          experience: 0,
          level: 5,
          credits: 0,
          kardexFragments: 0,
          crystallineResonators: 0,
          bioFilament: 0,
          technicalLogbookHours: 0,
          syndicateReputation: 0,
          unionReputation: 0,
          canned_tuna: 0,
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
          health: 100,
          contaminatedSkydrol: 0,
          primer: 0,
          ventilationUnit: 0,
          ppeMask: 0,
          nitrileGloves: 0,
          paracetamol: 0,
          ibuprofen: 0,
          naproxen: 0,
          ketamine: 0,
          firstAidKit: 0,
          calibrationGas: 0,
        },
        hfStats: {
          fatigue: 0,
          socialStress: 0,
          trainingProgress: 0,
          compliancePressureTimer: 0,
          efficiencyBoost: 0,
          temperature: 20,
          lightingLevel: 100,
          fearTimer: 0,
          noiseExposure: 0,
          venomSurgeTimer: 0,
          toolroomMasterCooldown: 0,
          migraineTimer: 0,
          performanceReviewCooldown: 0,
          janitorCooldown: 0,
          scheduleCompressionTimer: 0,
          sanityShieldTimer: 0,
          foundLoopholeTimer: 0,
          clearanceLevel: 0,
          hfRecurrentDueDate: 0,
          restCooldown: 0,
        },
        inventory: {
          snaponToolbox: false,
          flashlight: true,
          pencil: true,
          ruler: true,
          inspectionMirror: false,
          notebook: true,
          leatherman: true,
          radio: false,
          torxScrewdriver: false,
          snapOnWrenchSet: false,
          hammer: false,
          atlasCopcoDrill: false,
          rivetGun: true,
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
          hasAPLicense: true,
          apWrittenPassed: true,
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
          technicianToolbox: false,
          canned_tuna: false,
        },
        flags: {
          foundSnapon: false,
          foundNote: false,
          lightsFlickered: false,
          officeUnlocked: true,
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
          janitorArcStage: 0,
          toolroomMasterArcStage: 0,
          endingTriggered: null,
          foundPhoto: false,
          storyFlags: {},
        },
      };

      localStorage.setItem(SAVE_KEY, JSON.stringify(savedState));

      const loaded = loadState(SAVE_KEY);

      expect(loaded.resources.alclad).toBe(200);
      expect(loaded.resources.level).toBe(5);
      expect(loaded.inventory.hasAPLicense).toBe(true);
      expect(loaded.flags.officeUnlocked).toBe(true);
    });

    it('should reset transient flags on load', () => {
      const savedState = {
        ...createInitialState(),
        flags: {
          ...createInitialState().flags,
          migraineActive: true,
          isHallucinating: true,
          isAfraid: true,
          janitorPresent: true,
          ndtFinding: { type: 'HFEC', description: 'Test', severity: 'minor' },
        },
      };

      localStorage.setItem(SAVE_KEY, JSON.stringify(savedState));

      const loaded = loadState(SAVE_KEY);

      // Transient effects should be reset
      expect(loaded.flags.migraineActive).toBe(false);
      expect(loaded.flags.isHallucinating).toBe(false);
      expect(loaded.flags.isAfraid).toBe(false);
      expect(loaded.flags.janitorPresent).toBe(false);
      expect(loaded.flags.ndtFinding).toBeNull();
    });

    it('preserves a legitimate level 0 on load, and still loads other levels correctly', () => {
      // Regression guard for the `||` vs `??` falsy-fallback bug: `0` is a
      // real, distinct level (ORIENTATION DAY) and must not be silently
      // replaced by a fallback. Asserting only the level-0 case would pass
      // even if the fix were reverted, purely because `createInitialState`
      // now also defaults to level 0 — so this also asserts a save at a
      // different level (5) still loads as 5, which a broken fallback that
      // always forced the default would fail.
      const zeroLevelSave = {
        ...createInitialState(),
        resources: { ...createInitialState().resources, level: 0 },
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(zeroLevelSave));
      expect(loadState(SAVE_KEY).resources.level).toBe(0);

      const level5Save = {
        ...createInitialState(),
        resources: { ...createInitialState().resources, level: 5 },
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(level5Save));
      expect(loadState(SAVE_KEY).resources.level).toBe(5);
    });

    it('preserves a legitimate clearanceLevel of 0 (REVOKED) on load, distinct from a missing value', () => {
      // clearanceLevel's fallback literal is 1, not 0, so this directly
      // distinguishes `??` from `||`: `0 || 1` would wrongly produce 1,
      // while `0 ?? 1` correctly keeps 0. AboutModal.tsx renders
      // clearanceLevel 0 as "REVOKED" — a distinct, meaningful UI state.
      const revokedSave = {
        ...createInitialState(),
        hfStats: { ...createInitialState().hfStats, clearanceLevel: 0 },
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(revokedSave));
      expect(loadState(SAVE_KEY).hfStats.clearanceLevel).toBe(0);

      // A save genuinely missing hfStats entirely still falls back to the
      // default clearanceLevel of 1, showing the fallback itself still works.
      const missingClearance: Record<string, unknown> = { ...createInitialState() };
      delete missingClearance.hfStats;
      localStorage.setItem(SAVE_KEY, JSON.stringify(missingClearance));
      expect(loadState(SAVE_KEY).hfStats.clearanceLevel).toBe(1);
    });

    it('should reset transient timers on load', () => {
      const savedState = {
        ...createInitialState(),
        hfStats: {
          ...createInitialState().hfStats,
          fearTimer: 300,
          migraineTimer: 200,
          compliancePressureTimer: 150,
          performanceReviewCooldown: 100,
          janitorCooldown: 50,
        },
      };

      localStorage.setItem(SAVE_KEY, JSON.stringify(savedState));

      const loaded = loadState(SAVE_KEY);

      expect(loaded.hfStats.fearTimer).toBe(0);
      expect(loaded.hfStats.migraineTimer).toBe(0);
      expect(loaded.hfStats.compliancePressureTimer).toBe(0);
      expect(loaded.hfStats.performanceReviewCooldown).toBe(0);
      expect(loaded.hfStats.janitorCooldown).toBe(0);
    });

    it('should clear active events and hazards on load', () => {
      const savedState = {
        ...createInitialState(),
        activeEvent: { id: 'test-event', type: 'accident' },
        activeHazards: [{ id: 'test-hazard' }],
        activeScenario: { id: 'test-scenario' },
      };

      localStorage.setItem(SAVE_KEY, JSON.stringify(savedState));

      const loaded = loadState(SAVE_KEY);

      expect(loaded.activeEvent).toBeNull();
      expect(loaded.activeHazards).toEqual([]);
      expect(loaded.activeScenario).toBeNull();
    });

    it('should handle corrupted JSON gracefully', () => {
      localStorage.setItem(SAVE_KEY, 'invalid json {{{');

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const loaded = loadState(SAVE_KEY);

      expect(loaded).toHaveProperty('resources');
      expect(loaded.resources.sanity).toBe(100);
      expect(consoleSpy).toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    it('should handle null saved state', () => {
      localStorage.setItem(SAVE_KEY, 'null');

      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const loaded = loadState(SAVE_KEY);

      expect(loaded).toHaveProperty('resources');
      expect(consoleWarnSpy).toHaveBeenCalled();

      consoleWarnSpy.mockRestore();
    });

    it('should handle missing required properties', () => {
      const invalidState = { someRandomKey: 'value' };
      localStorage.setItem(SAVE_KEY, JSON.stringify(invalidState));

      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const loaded = loadState(SAVE_KEY);

      expect(loaded).toHaveProperty('resources');
      expect(loaded).toHaveProperty('inventory');
      expect(consoleWarnSpy).toHaveBeenCalled();

      consoleWarnSpy.mockRestore();
    });

    it('should merge defaults with saved state', () => {
      const defaults = createInitialState();
      const partialState = {
        resources: {
          ...defaults.resources,
          alclad: 999,
        },
        inventory: {
          ...defaults.inventory,
          flashlight: false,
        },
        flags: defaults.flags,
      };

      localStorage.setItem(SAVE_KEY, JSON.stringify(partialState));

      const loaded = loadState(SAVE_KEY);

      // Saved values should be present
      expect(loaded.resources.alclad).toBe(999);
      // Default values should fill in missing properties
      expect(loaded.resources.sanity).toBeDefined();
      expect(loaded.inventory.pencil).toBeDefined();
    });

    it('should preserve proficiency data', () => {
      const savedState = {
        ...createInitialState(),
        proficiency: {
          skillPoints: 10,
          unlocked: ['skill1', 'skill2'],
          unlockedBonuses: ['bonus1'],
          easaModulesPassed: [1, 2, 3],
        },
      };

      localStorage.setItem(SAVE_KEY, JSON.stringify(savedState));

      const loaded = loadState(SAVE_KEY);

      expect(loaded.proficiency.skillPoints).toBe(10);
      expect(loaded.proficiency.unlocked).toEqual(['skill1', 'skill2']);
      expect(loaded.proficiency.easaModulesPassed).toEqual([1, 2, 3]);
    });

    it('should update lastUpdate to current time', () => {
      const savedState = {
        ...createInitialState(),
        lastUpdate: 1000000,
      };

      localStorage.setItem(SAVE_KEY, JSON.stringify(savedState));

      const before = Date.now();
      const loaded = loadState(SAVE_KEY);
      const after = Date.now();

      expect(loaded.lastUpdate).toBeGreaterThanOrEqual(before);
      expect(loaded.lastUpdate).toBeLessThanOrEqual(after);
      expect(loaded.lastUpdate).not.toBe(1000000);
    });
  });
});

describe('save validation', () => {
  const KEY = 'test_save_validation';

  afterEach(() => localStorage.removeItem(KEY));

  it('falls back to defaults when the save fails validation', () => {
    // resources.focus is a real ResourceState field with a wrong type — passes
    // the shallow `!parsed.resources` check (it's a truthy object) but must
    // fail isValidGameState's `typeof focus !== 'number'` check. alclad is
    // set to a value that differs from the default so the assertion can't
    // pass by coincidence the way the old version of this test did (its
    // input's resources.level was never anything but the default 0).
    const defaults = createInitialState();
    localStorage.setItem(
      KEY,
      JSON.stringify({
        ...defaults,
        resources: { ...defaults.resources, focus: 'not-a-number', alclad: 12345 },
      })
    );

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const state = loadState(KEY);

    expect(state.resources.focus).toBe(defaults.resources.focus);
    expect(state.resources.alclad).toBe(defaults.resources.alclad);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('failed validation'));

    warnSpy.mockRestore();
  });

  it('clamps out-of-range values instead of trusting them', () => {
    const defaults = createInitialState();
    localStorage.setItem(
      KEY,
      JSON.stringify({
        ...defaults,
        resources: { ...defaults.resources, sanity: 9999, suspicion: -50, level: 900 },
      })
    );

    const state = loadState(KEY);
    expect(state.resources.sanity).toBeLessThanOrEqual(100);
    expect(state.resources.suspicion).toBeGreaterThanOrEqual(0);
    expect(state.resources.level).toBeLessThanOrEqual(GAME_CONSTANTS.MAX_LEVEL);
  });
});

describe('nested-object merge does not leak orphan keys', () => {
  // Regression guard: a plain object spread merge (`{ ...defaults, ...saved
  // }`) fills in missing fields but can never remove one — if a schema field
  // is later deleted, a save written while it still existed would
  // reintroduce it as an orphan key on every load, forever. `flags` is the
  // field the audit actually found doing this (a save predating the removal
  // of `fuelContaminationRisk`, `endingAlienConspiracyProgress` and
  // `endingGovtConspiracyProgress` kept reintroducing them), but the same
  // spread-merge pattern was used for every fixed-shape nested object, so
  // this checks both directions on `flags` plus one more (`proficiency`) to
  // confirm the fix generalises.
  const KEY = 'test_save_orphan_keys';

  afterEach(() => localStorage.removeItem(KEY));

  it('backfills a flags field the save predates, and does not reintroduce one removed from the schema', () => {
    const defaults = createInitialState();
    const rawFlags: Record<string, unknown> = { ...defaults.flags };
    delete rawFlags.sls3Unlocked; // simulate a save written before this field existed
    rawFlags.fuelContaminationRisk = true; // simulate a save written before this field was removed

    localStorage.setItem(KEY, JSON.stringify({ ...defaults, flags: rawFlags }));

    const loaded = loadState(KEY);

    expect(loaded.flags.sls3Unlocked).toBe(defaults.flags.sls3Unlocked); // backfilled
    expect(loaded.flags).not.toHaveProperty('fuelContaminationRisk'); // not reintroduced
  });

  it('backfills a proficiency field the save predates, and does not reintroduce one removed from the schema', () => {
    const defaults = createInitialState();
    const rawProficiency: Record<string, unknown> = { ...defaults.proficiency };
    delete rawProficiency.unlockedBonuses;
    rawProficiency.legacyRankField = 'orphan';

    localStorage.setItem(KEY, JSON.stringify({ ...defaults, proficiency: rawProficiency }));

    const loaded = loadState(KEY);

    expect(loaded.proficiency.unlockedBonuses).toEqual(defaults.proficiency.unlockedBonuses);
    expect(loaded.proficiency).not.toHaveProperty('legacyRankField');
  });
});
