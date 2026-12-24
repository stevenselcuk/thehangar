import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdirsGame, {
  adirsSize,
  generateAdirsBoard,
  scrambleAdirs,
  traceAdirs,
} from '../AdirsGame.tsx';
import CipherGame, { cipherSetup, scoreGuess } from '../CipherGame.tsx';
import FdrTeardownGame from '../FdrTeardownGame.tsx';

/** Small seeded PRNG so generator tests are repeatable. */
const mulberry = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe('group C minigames time out to fail', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each([
    ['FDR teardown', FdrTeardownGame],
    ['Cipher', CipherGame],
    ['ADIRS', AdirsGame],
  ])('%s finishes exactly once with fail', (_name, Body) => {
    const onFinish = vi.fn();
    const { unmount } = render(<Body difficulty={0.5} onFinish={onFinish} reducedMotion />);
    // Two steps: the FDR flash hands over to the input phase between them.
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    act(() => {
      vi.advanceTimersByTime(200_000);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledWith('fail');
    unmount();
  });

  it('FDR fails after enough wrong fasteners', () => {
    const onFinish = vi.fn();
    const { getAllByRole } = render(
      <FdrTeardownGame difficulty={0.9} onFinish={onFinish} reducedMotion />
    );
    act(() => {
      vi.advanceTimersByTime(10_000); // past the flash
    });
    // Clicking every fastener in DOM order is almost never the right order;
    // whichever is wrong strains the seal. Keep clicking until it ends.
    for (let round = 0; round < 10 && onFinish.mock.calls.length === 0; round++) {
      getAllByRole('button')
        .filter((b) => b.getAttribute('aria-disabled') !== 'true')
        .forEach((b) => fireEvent.click(b));
    }
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});

describe('cipher scoring', () => {
  it('counts exact and misplaced without double counting', () => {
    expect(scoreGuess([0, 1, 2, 3], [0, 1, 2, 3])).toEqual({ exact: 4, near: 0 });
    expect(scoreGuess([0, 1, 2, 3], [3, 2, 1, 0])).toEqual({ exact: 0, near: 4 });
    expect(scoreGuess([0, 0, 1, 1], [0, 1, 0, 5])).toEqual({ exact: 1, near: 2 });
    expect(scoreGuess([0, 1, 2, 3], [4, 4, 4, 4])).toEqual({ exact: 0, near: 0 });
  });

  it('scales with difficulty', () => {
    expect(cipherSetup(0.15)).toMatchObject({ symbols: 6, length: 4, guesses: 8 });
    expect(cipherSetup(0.9)).toMatchObject({ symbols: 8, length: 5, guesses: 6 });
  });

  it('fails after the last wrong guess', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // key: all glyph 1 (dupes) or 1,2,3,4
    const onFinish = vi.fn();
    render(<CipherGame difficulty={0.15} onFinish={onFinish} reducedMotion />);
    for (let g = 0; g < 8; g++) {
      for (let i = 0; i < 4; i++) fireEvent.keyDown(window, { key: '6' });
      fireEvent.keyDown(window, { key: 'Enter' });
    }
    expect(onFinish).toHaveBeenCalledWith('fail');
    vi.restoreAllMocks();
  });
});

describe('ADIRS generator', () => {
  it.each([0.1, 0.5, 0.75, 0.95])('builds a solvable board at difficulty %s', (d) => {
    for (let seed = 1; seed <= 40; seed++) {
      const rng = mulberry(seed * 97 + Math.round(d * 10));
      const board = generateAdirsBoard(d, rng);
      const { cols, rows } = adirsSize(d);
      expect(board.cols).toBe(cols);
      expect(board.rows).toBe(rows);
      expect(board.channels).toHaveLength(3);

      const { rots, minClicks } = scrambleAdirs(board, rng);
      expect(traceAdirs(board, rots).solved).toBe(false);
      expect(minClicks).toBeGreaterThan(0);

      const solved = board.tiles.map((t, i) => (t.solution === null ? rots[i] : t.solution));
      const trace = traceAdirs(board, solved);
      expect(trace.solved).toBe(true);
      expect(trace.reached).toEqual([true, true, true]);
    }
  });
});
