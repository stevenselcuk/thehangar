import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { describeItem } from '../../data/items.ts';
import { AircraftType } from '../../types.ts';
import { createMinimalGameState } from '../../utils/testHelpers.ts';
import ComponentInspectionModal from '../ComponentInspectionModal.tsx';
import ProcurementModal from '../ProcurementModal.tsx';

const FMS = {
  normal: 'A Flight Management System with filed-off serial numbers.',
  unsettled: 'The nav database includes waypoints that do not exist.',
  madness: 'It calculates routes through non-Euclidean space.',
};

describe('describeItem', () => {
  it('reads plainer the saner the player is', () => {
    expect(describeItem(FMS, 80)).toBe(FMS.normal);
    expect(describeItem(FMS, 40)).toBe(FMS.unsettled);
    expect(describeItem(FMS, 10)).toBe(FMS.madness);
  });
});

describe('ProcurementModal black market', () => {
  it('renders item descriptions as text, not as an object', () => {
    const base = createMinimalGameState();
    const state = createMinimalGameState({
      procurement: { ...base.procurement, catalogueUnlockLevel: 2 },
      resources: { ...base.resources, sanity: 100 },
    });
    render(<ProcurementModal state={state} onAction={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByText('[RESTRICTED]'));
    expect(screen.getByText(FMS.normal)).toBeTruthy();
  });
});

describe('ComponentInspectionModal', () => {
  it('opens on an aircraft without crashing', () => {
    const state = createMinimalGameState({
      activeAircraft: { id: AircraftType.B737_400, task: 'TRANSIT_CHECK' },
      rotables: [],
    });
    render(<ComponentInspectionModal state={state} onAction={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText('No rotables detected on this aircraft.')).toBeTruthy();
  });
});
