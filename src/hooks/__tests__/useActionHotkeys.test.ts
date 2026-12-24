import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatUnlockHint, xpToReachLevel } from '../../components/PlayerXpContext.ts';
import { pickHotkeyTargets, useActionHotkeys } from '../useActionHotkeys.ts';

const visible = () => true;
const noModal = () => false;

const makePanel = () => {
  const panel = document.createElement('div');
  const clicks: string[] = [];
  const add = (id: string, opts: { disabled?: boolean; busy?: boolean } = {}) => {
    const b = document.createElement('button');
    b.dataset.hotkeyTarget = id;
    if (opts.disabled) {
      b.dataset.hotkeyDisabled = 'true';
      b.disabled = true;
    }
    if (opts.busy) b.disabled = true;
    b.addEventListener('click', () => clicks.push(id));
    panel.appendChild(b);
    return b;
  };
  document.body.appendChild(panel);
  return { panel, clicks, add };
};

const press = (key: string, init: KeyboardEventInit = {}) =>
  window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));

describe('useActionHotkeys', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });
  afterEach(() => vi.restoreAllMocks());

  it('numbers enabled buttons in order, skipping disabled but keeping busy ones', () => {
    const { panel, add } = makePanel();
    add('A');
    add('LOCKED', { disabled: true });
    add('BUSY', { busy: true });
    add('C');
    const ids = pickHotkeyTargets(panel, visible).map((b) => b.dataset.hotkeyTarget);
    expect(ids).toEqual(['A', 'BUSY', 'C']);
  });

  it('caps at nine', () => {
    const { panel, add } = makePanel();
    for (let i = 0; i < 12; i++) add(`B${i}`);
    expect(pickHotkeyTargets(panel, visible)).toHaveLength(9);
  });

  it('presses buttons by number, repeats with R, and writes badges', () => {
    const { panel, clicks, add } = makePanel();
    const a = add('A');
    add('LOCKED', { disabled: true });
    const b = add('B');
    const ref = { current: panel };
    const { unmount } = renderHook(() =>
      useActionHotkeys(ref, { isVisible: visible, isModalOpen: noModal })
    );

    expect(a.dataset.hotkey).toBe('1');
    expect(b.dataset.hotkey).toBe('2');

    press('2');
    expect(clicks).toEqual(['B']);
    expect(b.dataset.hotkeyRepeat).toBe('R');

    press('r');
    expect(clicks).toEqual(['B', 'B']);

    // Mouse clicks also become the action R repeats.
    a.click();
    press('R');
    expect(clicks).toEqual(['B', 'B', 'A', 'A']);

    unmount();
    expect(a.dataset.hotkey).toBeUndefined();
    press('1');
    expect(clicks).toHaveLength(4);
  });

  it('ignores keys with modifiers, while typing, and while a modal is open', () => {
    const { panel, clicks, add } = makePanel();
    add('A');
    const input = document.createElement('input');
    document.body.appendChild(input);
    let modal = false;
    const ref = { current: panel };
    renderHook(() => useActionHotkeys(ref, { isVisible: visible, isModalOpen: () => modal }));

    press('1', { ctrlKey: true });
    input.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    modal = true;
    press('1');
    expect(clicks).toEqual([]);

    modal = false;
    press('1');
    expect(clicks).toEqual(['A']);
  });

  it('does nothing for a busy button', () => {
    const { panel, clicks, add } = makePanel();
    add('BUSY', { busy: true });
    renderHook(() =>
      useActionHotkeys({ current: panel }, { isVisible: visible, isModalOpen: noModal })
    );
    press('1');
    expect(clicks).toEqual([]);
  });
});

describe('unlock hint', () => {
  it('sums the per-level XP still owed', () => {
    // Level 2 -> 4 costs 500*3 + 500*4 = 3500; 270 already banked.
    expect(xpToReachLevel(2, 270, 4)).toBe(3230);
    expect(xpToReachLevel(5, 0, 5)).toBe(0);
    expect(formatUnlockHint(2, 270, 4)).toBe('Requires Level 4 — 3,230 XP to go');
    expect(formatUnlockHint(2, undefined, 4)).toBe('Requires Level 4');
  });
});
