import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DyePenetrantGame from '../DyePenetrantGame.tsx';
import EddyCurrentGame from '../EddyCurrentGame.tsx';
import XrayGame from '../XrayGame.tsx';

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('minigames group B', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('X-ray finishes once via DONE and fails with no marks', () => {
    const onFinish = vi.fn();
    render(<XrayGame difficulty={0.2} onFinish={onFinish} reducedMotion />);
    advance(100);
    fireEvent.click(screen.getByRole('button', { name: /done/i }));
    fireEvent.click(screen.getByRole('button', { name: /done/i }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith('fail');
  });

  it('X-ray times out on its own', () => {
    const onFinish = vi.fn();
    render(<XrayGame difficulty={0.9} onFinish={onFinish} reducedMotion={false} />);
    advance(30_000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('eddy current finishes via DONE and on timeout', () => {
    const onFinish = vi.fn();
    const { unmount } = render(
      <EddyCurrentGame difficulty={0.5} onFinish={onFinish} reducedMotion />
    );
    advance(200);
    fireEvent.keyDown(window, { key: ' ' });
    fireEvent.click(screen.getByRole('button', { name: /done/i }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    unmount();

    const onTimeout = vi.fn();
    render(<EddyCurrentGame difficulty={0.9} onFinish={onTimeout} reducedMotion />);
    advance(30_000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(onTimeout).toHaveBeenCalledWith('fail');
  });

  it('dye penetrant runs both stages and finishes once', () => {
    const onFinish = vi.fn();
    render(<DyePenetrantGame difficulty={0.3} onFinish={onFinish} reducedMotion />);
    advance(500);
    fireEvent.click(screen.getByRole('button', { name: /wipe/i }));
    expect(screen.getByText(/too early/i)).toBeInTheDocument();
    advance(2000);
    fireEvent.click(screen.getByRole('button', { name: /done/i }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith('fail');
  });

  it('dye penetrant auto-wipes late and times out', () => {
    const onFinish = vi.fn();
    render(<DyePenetrantGame difficulty={0.8} onFinish={onFinish} reducedMotion={false} />);
    advance(40_000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
