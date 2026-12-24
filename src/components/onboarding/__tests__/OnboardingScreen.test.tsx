import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMinimalGameState } from '../../../utils/testHelpers.ts';
import OnboardingScreen from '../../OnboardingScreen.tsx';
import { authCode, deriveInitials, normalizeName, validateName } from '../identity.ts';

describe('onboarding identity helpers', () => {
  it('normalizes and validates names', () => {
    expect(normalizeName('  Jane   Q.  Public ')).toBe('Jane Q. Public');
    expect(validateName(' a ')).not.toBeNull();
    expect(validateName('Al')).toBeNull();
    expect(validateName('x'.repeat(25))).not.toBeNull();
  });

  it('derives initials', () => {
    expect(deriveInitials('Jane Q. Public')).toBe('JQP');
    expect(deriveInitials('ozzy')).toBe('OZ');
    expect(deriveInitials('Şule Çelik')).toBe('ŞÇ');
  });

  it('builds an auth code from any unicode name', () => {
    expect(authCode('Şule Çelik', 'TECH-001')).toMatch(/^AUTH-[0-9A-F]{8}$/);
  });
});

describe('OnboardingScreen', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it('asks the name once, shows it on the card and completes onboarding', () => {
    const state = createMinimalGameState();
    const dispatch = vi.fn();
    render(<OnboardingScreen gameState={state} dispatch={dispatch} />);

    const input = screen.getByLabelText(/full legal name/i);
    expect(input).toHaveFocus();

    // Too short: stays on the NDA with an error
    fireEvent.change(input, { target: { value: 'J' } });
    fireEvent.submit(input.closest('form')!);
    expect(screen.getByText(/minimum 2 characters/i)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '  Jane   Doe ' } });
    fireEvent.submit(screen.getByLabelText(/full legal name/i).closest('form')!);
    advance(300);

    expect(screen.getByRole('heading', { name: /identification/i })).toBeInTheDocument();
    expect(screen.getByText('JD')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /print id card/i }));
    advance(300);
    advance(1600);

    expect(screen.getAllByText('Jane Doe').length).toBeGreaterThan(0);
    const begin = screen.getByRole('button', { name: /begin shift/i });
    expect(begin).toHaveFocus();

    fireEvent.click(begin);
    expect(dispatch).toHaveBeenCalledTimes(1);
    const action = dispatch.mock.calls[0][0];
    expect(action.type).toBe('UPDATE_STATE');
    expect(action.payload.playerName).toBe('Jane Doe');
    expect(action.payload.employeeId).toMatch(/^TECH-\d{3}$/);
    expect(action.payload.flags.storyFlags.onboardingComplete).toBe(true);
    expect(action.payload.flags).toMatchObject({ ...state.flags, storyFlags: expect.any(Object) });
  });

  it('clears pending timers on unmount', () => {
    // Only fake the timer APIs the component uses (React's scheduler uses setImmediate)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const { unmount } = render(
      <OnboardingScreen gameState={createMinimalGameState()} dispatch={vi.fn()} />
    );
    fireEvent.change(screen.getByLabelText(/full legal name/i), { target: { value: 'Jane' } });
    fireEvent.submit(screen.getByLabelText(/full legal name/i).closest('form')!);
    expect(vi.getTimerCount()).toBeGreaterThan(2);
    unmount();
    // jsdom's autofocus handling leaves one internal timer of its own; ours are all gone
    expect(vi.getTimerCount()).toBeLessThanOrEqual(1);
  });
});
