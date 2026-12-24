import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ResetGameSection from '../../src/components/ResetGameSection.tsx';
import SettingsPanel from '../../src/components/SettingsPanel.tsx';
import { resetVisualSettings } from '../../src/hooks/useVisualSettings.ts';
import { effectiveVolume } from '../../src/utils/sfx.ts';

describe('SettingsPanel', () => {
  beforeEach(() => {
    localStorage.clear();
    resetVisualSettings();
  });

  it('only wipes the save after RESET is typed', () => {
    const onReset = vi.fn();
    render(<ResetGameSection onReset={onReset} />);
    fireEvent.click(screen.getByText(/start a new game/i));
    const wipe = screen.getByText(/wipe & restart/i);
    expect(wipe).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/to confirm/i), { target: { value: 'reset' } });
    expect(wipe).toBeEnabled();
    fireEvent.click(wipe);
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('muting sound drops every effect to zero volume', () => {
    render(<SettingsPanel />);
    expect(effectiveVolume(0.5)).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('switch', { name: /sound effects/i }));
    expect(effectiveVolume(0.5)).toBe(0);
  });
});
