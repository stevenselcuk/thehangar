import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAVE_KEY } from '../../services/saveService.ts';
import { TabType, type GameState } from '../../types.ts';
import { createMinimalGameState } from '../../utils/testHelpers.ts';
import { AUTOSAVE_INTERVAL_MS, useAutoSave } from '../useAutoSave.ts';

describe('useAutoSave', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('still saves on time while the game re-renders constantly with inline callbacks', () => {
    const rebooting = { current: false };
    const { rerender } = renderHook(
      ({ s }: { s: GameState }) =>
        useAutoSave(
          s,
          TabType.HANGAR,
          () => {},
          () => {},
          rebooting
        ),
      { initialProps: { s: createMinimalGameState() } }
    );

    // 15 renders a second, each with new callbacks and a new state.
    for (let t = 0; t < AUTOSAVE_INTERVAL_MS; t += 66) {
      const s = createMinimalGameState();
      s.resources.experience = t;
      rerender({ s });
      act(() => {
        vi.advanceTimersByTime(66);
      });
    }

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) as string);
    expect(saved.resources.experience).toBeGreaterThan(AUTOSAVE_INTERVAL_MS - 200);
  });

  it('saves when the page is hidden', () => {
    const rebooting = { current: false };
    renderHook(() =>
      useAutoSave(
        createMinimalGameState(),
        TabType.HANGAR,
        () => {},
        () => {},
        rebooting
      )
    );
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(localStorage.getItem(SAVE_KEY)).not.toBeNull();
  });
});
