import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CalibrationGame from '../CalibrationGame.tsx';
import MarshallingGame from '../MarshallingGame.tsx';
import RivetGame from '../RivetGame.tsx';
import CalibrationMinigame from '../../CalibrationMinigame.tsx';

const advance = (ms: number, step = 250) => {
  for (let t = 0; t < ms; t += step) {
    act(() => {
      vi.advanceTimersByTime(step);
    });
  }
};

describe('minigames group A', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('calibration auto-locks every point and finishes once', () => {
    const onFinish = vi.fn();
    render(<CalibrationGame difficulty={0.5} onFinish={onFinish} reducedMotion={false} />);
    expect(screen.getByText('LOW')).toBeInTheDocument();
    advance(30000);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(['perfect', 'good', 'fail']).toContain(onFinish.mock.calls[0][0]);
  });

  it('calibration locks on Space and moves through all three points', () => {
    const onFinish = vi.fn();
    render(<CalibrationGame difficulty={0.2} onFinish={onFinish} reducedMotion={false} />);
    for (let i = 0; i < 3; i++) {
      advance(500);
      fireEvent.keyDown(window, { key: ' ' });
      advance(1000);
    }
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('rivets left alone go loose and fail', () => {
    const onFinish = vi.fn();
    render(<RivetGame difficulty={0.15} onFinish={onFinish} reducedMotion={false} />);
    advance(60000);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith('fail');
  });

  it('rivets held forever clinch and fail; hold/release drives them', () => {
    const onFinish = vi.fn();
    render(<RivetGame difficulty={0.9} onFinish={onFinish} reducedMotion={false} />);
    for (let i = 0; i < 7 && onFinish.mock.calls.length === 0; i++) {
      fireEvent.keyDown(window, { key: ' ' });
      advance(3000);
      fireEvent.keyUp(window, { key: ' ' });
      advance(600);
    }
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith('fail');
  });

  it('marshalling with no input overshoots and fails', () => {
    const onFinish = vi.fn();
    render(<MarshallingGame difficulty={0.5} onFinish={onFinish} reducedMotion={false} />);
    advance(40000);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith('fail');
  });

  it('marshalling accepts on-screen signal buttons', () => {
    const onFinish = vi.fn();
    render(<MarshallingGame difficulty={0.2} onFinish={onFinish} reducedMotion={false} />);
    advance(250);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'LEFT' }));
    advance(40000);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('CalibrationMinigame wrapper has no back-out and reports the result', () => {
    const onComplete = vi.fn();
    render(<CalibrationMinigame toolLabel="Torque Wrench" fatigue={60} onComplete={onComplete} />);
    expect(screen.getByText('Torque Wrench')).toBeInTheDocument();
    expect(screen.queryByText(/Back out/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('[ Begin ]'));
    advance(35000);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
