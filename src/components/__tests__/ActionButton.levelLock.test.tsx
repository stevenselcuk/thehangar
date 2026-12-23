import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ActionButton from '../ActionButton.tsx';
import { PlayerLevelProvider } from '../FocusCostContext.ts';

describe('ActionButton level lock', () => {
  it('shows a gated action as locked, with its level, before the click', () => {
    const onClick = vi.fn();
    render(
      <PlayerLevelProvider value={2}>
        <ActionButton label="Check Gate" actionId="CHECK_DELAYED_GATE" onClick={onClick} />
      </PlayerLevelProvider>
    );
    expect(screen.getByText('LVL 5')).toBeTruthy();
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('is an ordinary button once the level is reached', () => {
    render(
      <PlayerLevelProvider value={5}>
        <ActionButton label="Check Gate" actionId="CHECK_DELAYED_GATE" onClick={vi.fn()} />
      </PlayerLevelProvider>
    );
    expect(screen.queryByText('LVL 5')).toBeNull();
  });
});
