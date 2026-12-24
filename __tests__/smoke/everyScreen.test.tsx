/**
 * Opens every tab, and every modal, at a spread of levels, and fails on any
 * render error. A playtest found a modal that crashed the whole game on
 * open (an unguarded `.map` on a field nothing set); this is the net for
 * the next one.
 */
import { cleanup, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ActionPanel from '@/components/ActionPanel';
import AboutModal from '@/components/AboutModal';
import ArchiveTerminalModal from '@/components/ArchiveTerminalModal';
import BulletinBoardModal from '@/components/BulletinBoardModal';
import ComponentInspectionModal from '@/components/ComponentInspectionModal';
import MaintenanceTerminalModal from '@/components/MaintenanceTerminalModal';
import PersonalIdCardModal from '@/components/PersonalIdCardModal';
import ProcurementModal from '@/components/ProcurementModal';
import ResourceBar from '@/components/ResourceBar';
import { SoundProvider } from '@/context/SoundContext';
import { createInitialState } from '@/state/initialState';
import { AircraftType, GameState, TabType } from '@/types';

const LEVELS = [0, 1, 5, 10, 15, 20, 25, 30, 40];

const stateAt = (level: number, withAircraft: boolean): GameState => {
  const s = createInitialState() as GameState;
  s.resources.level = level;
  s.resources.credits = 5000;
  s.resources.sanity = 35; // low enough to show the stranger descriptions
  s.procurement.catalogueUnlockLevel = 2;
  s.activeAircraft = withAircraft ? { id: AircraftType.B737_400, task: 'TRANSIT_CHECK' } : null;
  return s;
};

const renderOrFail = (ui: React.ReactElement) => {
  const errors: unknown[] = [];
  const spy = vi.spyOn(console, 'error').mockImplementation((...args) => errors.push(args));
  try {
    render(<SoundProvider>{ui}</SoundProvider>);
  } finally {
    spy.mockRestore();
    cleanup();
  }
  const renderErrors = errors.filter((e) =>
    String((e as unknown[])[0]).match(/Error|exception|not valid as a React child/i)
  );
  expect(renderErrors).toEqual([]);
};

afterEach(() => vi.restoreAllMocks());

describe.each(LEVELS)('every screen at level %i', (level) => {
  it.each(Object.values(TabType))('tab %s renders', (tab) => {
    for (const withAircraft of [false, true]) {
      renderOrFail(
        <ActionPanel
          activeTab={tab}
          state={stateAt(level, withAircraft)}
          onAction={vi.fn()}
          onOpenBulletinBoard={vi.fn()}
        />
      );
    }
  });

  it('every modal renders', () => {
    const s = stateAt(level, true);
    const p = { state: s, onAction: vi.fn(), onClose: vi.fn() };
    renderOrFail(<AboutModal {...p} onReset={vi.fn()} />);
    renderOrFail(<ArchiveTerminalModal {...p} />);
    renderOrFail(<MaintenanceTerminalModal {...p} />);
    renderOrFail(<BulletinBoardModal state={s} onClose={vi.fn()} />);
    renderOrFail(<ComponentInspectionModal {...p} />);
    renderOrFail(<PersonalIdCardModal state={s} onClose={vi.fn()} />);
    renderOrFail(<ProcurementModal {...p} />);
    renderOrFail(
      <ResourceBar
        resources={s.resources}
        inventory={s.inventory}
        hfStats={s.hfStats}
        flags={s.flags}
      />
    );
  });
});
