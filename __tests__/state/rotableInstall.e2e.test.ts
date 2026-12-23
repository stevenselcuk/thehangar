import { describe, expect, it } from 'vitest';
import { itemsData } from '@/data/items.ts';
import { jobsData } from '@/data/jobs.ts';
import { composeAction } from '@/state/reducerComposer.ts';
import {
  ROTABLE_INSTALL_FOCUS,
  UNTRACEABLE_INSTALL_SUSPICION,
} from '@/state/slices/aircraftSlice.ts';
import { AircraftType, type GameState, type RotableItem } from '@/types.ts';
import { createMinimalGameState } from '@/utils/testHelpers.ts';

/**
 * Nothing in the game ever set isInstalled, so the Component Provenance
 * screen was always empty and the IDG Swap work order never used up the
 * IDG it demanded. These run through composeAction, the path the UI takes.
 */

const part = (templateId: string, overrides: Partial<RotableItem> = {}): RotableItem => {
  const t = itemsData.rotables.find((r) => r.id === templateId)!;
  return {
    id: `${templateId}-1`,
    label: t.label,
    pn: t.pn,
    sn: 'SN-TEST',
    condition: 80,
    isInstalled: false,
    isUntraceable: false,
    history: [],
    manufactureDate: 0,
    ...overrides,
  };
};

const onStand = (rotables: RotableItem[], aircraft = true): GameState => {
  const base = createMinimalGameState();
  return createMinimalGameState({
    resources: { ...base.resources, level: 10, focus: 100, suspicion: 0, titanium: 500 },
    rotables,
    activeAircraft: aircraft ? { id: AircraftType.B737_400, task: 'TRANSIT_CHECK' } : null,
  });
};

const act = (state: GameState, type: string, payload: Record<string, unknown> = {}) =>
  composeAction(state, { type, payload } as never) as GameState;

const idg = itemsData.rotables.find((r) => r.id === 'idg') ? 'idg' : itemsData.rotables[0].id;

describe('fitting rotables to the aircraft on the stand', () => {
  it('fits a shelf part to the active aircraft', () => {
    const next = act(onStand([part(idg)]), 'INSTALL_ROTABLE', { rotableId: `${idg}-1` });
    const fitted = next.rotables[0];
    expect(fitted.isInstalled).toBe(true);
    expect(fitted.installedOn).toBe(AircraftType.B737_400);
    expect(fitted.history.at(-1)?.event).toBe('INSTALLED');
    expect(next.resources.focus).toBe(100 - ROTABLE_INSTALL_FOCUS);
  });

  it('refuses with no aircraft, or a red-tagged part', () => {
    const none = act(onStand([part(idg)], false), 'INSTALL_ROTABLE', { rotableId: `${idg}-1` });
    expect(none.rotables[0].isInstalled).toBe(false);
    const tagged = act(onStand([part(idg, { isRedTagged: true })]), 'INSTALL_ROTABLE', {
      rotableId: `${idg}-1`,
    });
    expect(tagged.rotables[0].isInstalled).toBe(false);
  });

  it('notices a part with no paperwork', () => {
    const next = act(onStand([part(idg, { isUntraceable: true })]), 'INSTALL_ROTABLE', {
      rotableId: `${idg}-1`,
    });
    expect(next.resources.suspicion).toBeGreaterThanOrEqual(UNTRACEABLE_INSTALL_SUSPICION);
  });

  it('puts a removed part back on the shelf', () => {
    const fitted = act(onStand([part(idg)]), 'INSTALL_ROTABLE', { rotableId: `${idg}-1` });
    const removed = act(fitted, 'REMOVE_ROTABLE', { rotableId: `${idg}-1` });
    expect(removed.rotables[0].isInstalled).toBe(false);
    expect(removed.rotables[0].installedOn).toBeUndefined();
  });

  it('sends fitted parts away with the aircraft when it is released', () => {
    const fitted = act(onStand([part(idg)]), 'INSTALL_ROTABLE', { rotableId: `${idg}-1` });
    const released = act(
      { ...fitted, activeScenario: { choices: [{ outcome: { log: 'ok' } }] } as never },
      'RESOLVE_SCENARIO',
      { choiceIndex: 0 }
    );
    expect(released.activeAircraft).toBeNull();
    expect(released.rotables).toHaveLength(0);
  });
});

describe('the IDG Swap work order', () => {
  it('uses up the IDG it fits, and only an unfitted one counts', () => {
    const template = jobsData.find((j) => j.title === 'IDG Swap')!;
    const job = { ...template, id: 'J1', timeLeft: 1000, totalTime: 1000 };
    const base = onStand([part('idg')]);
    const state = {
      ...base,
      activeJob: job,
      inventory: { ...base.inventory, torquemeter: true },
      toolConditions: { ...base.toolConditions, torquemeter: 100 },
    } as GameState;

    const done = act(state, 'COMPLETE_JOB');
    expect(done.activeJob).toBeNull();
    expect(done.rotables).toHaveLength(0);

    const fittedElsewhere = {
      ...state,
      rotables: [part('idg', { isInstalled: true, installedOn: AircraftType.MD_80 })],
    };
    const refused = act(fittedElsewhere, 'COMPLETE_JOB');
    expect(refused.activeJob).not.toBeNull();
  });
});
