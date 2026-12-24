import { act, fireEvent, render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BorescopeGame, { borescopeResult, buildBorescope } from '../BorescopeGame.tsx';
import HardwareSortGame, { sortResult } from '../HardwareSortGame.tsx';
import PaintMatchGame, { buildPaint, deltaE, mixColour, paintResult } from '../PaintMatchGame.tsx';
import ScrubGame, { buildResidue, scrubResult } from '../ScrubGame.tsx';
import { MinigameBodyProps } from '../types.ts';

vi.mock('../../../utils/sfx.ts', () => ({ playSfx: vi.fn() }));

const ctxStub = new Proxy(
  {},
  {
    get: (_t, prop) => (prop === 'canvas' ? undefined : () => undefined),
    set: () => true,
  }
) as unknown as CanvasRenderingContext2D;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
      'Date',
    ],
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => ctxStub as unknown as ReturnType<HTMLCanvasElement['getContext']>
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const bodies: [string, React.FC<MinigameBodyProps>][] = [
  ['Borescope', BorescopeGame],
  ['PaintMatch', PaintMatchGame],
  ['HardwareSort', HardwareSortGame],
  ['Scrub', ScrubGame],
];

describe('group D minigames finish on their own', () => {
  for (const [name, Body] of bodies) {
    for (const difficulty of [0.15, 0.9]) {
      it(`${name} at difficulty ${difficulty} ends exactly once`, () => {
        const onFinish = vi.fn();
        const { unmount } = render(
          <Body difficulty={difficulty} onFinish={onFinish} reducedMotion={false} />
        );
        act(() => {
          vi.advanceTimersByTime(70_000);
        });
        expect(onFinish).toHaveBeenCalledTimes(1);
        expect(['perfect', 'good', 'fail']).toContain(onFinish.mock.calls[0][0]);
        unmount();
      });
    }
  }

  it('idle play fails (nothing logged, sorted, mixed or scrubbed)', () => {
    for (const [, Body] of bodies) {
      const onFinish = vi.fn();
      const { unmount } = render(
        <Body difficulty={0.5} onFinish={onFinish} reducedMotion={false} />
      );
      act(() => {
        vi.advanceTimersByTime(70_000);
      });
      expect(onFinish).toHaveBeenCalledWith('fail');
      unmount();
    }
  });

  it('paint: pressing Enter applies immediately', () => {
    const onFinish = vi.fn();
    render(<PaintMatchGame difficulty={0.2} onFinish={onFinish} reducedMotion={false} />);
    fireEvent.keyDown(window, { key: '1' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});

describe('group D scoring', () => {
  it('borescope', () => {
    expect(borescopeResult(4, 4, 0)).toBe('perfect');
    expect(borescopeResult(4, 3, 1)).toBe('good');
    expect(borescopeResult(4, 1, 0)).toBe('fail');
    const s = buildBorescope(0.9, false);
    expect(s.blades.filter((b) => b.damage).length).toBe(5);
  });

  it('paint: exact recipe is perfect, one drop off is not', () => {
    for (let n = 0; n < 20; n++) {
      const s = buildPaint(Math.random());
      const t = mixColour(s.recipe, s.pigments, s.recipeThin);
      expect(paintResult(deltaE(t, mixColour(s.recipe, s.pigments, s.recipeThin)))).toBe('perfect');
      const off = s.recipe.map((v, i) => (i === 0 ? v + 1 : v));
      expect(paintResult(deltaE(t, mixColour(off, s.pigments, s.recipeThin)))).not.toBe('perfect');
      expect(paintResult(deltaE(t, mixColour([0, 0, 0], s.pigments, false)))).not.toBe('perfect');
    }
  });

  it('sort and scrub thresholds', () => {
    expect(sortResult(20, 0, 20)).toBe('perfect');
    expect(sortResult(17, 3, 20)).toBe('good');
    expect(sortResult(10, 10, 20)).toBe('fail');
    expect(scrubResult(0.97)).toBe('perfect');
    expect(scrubResult(0.8)).toBe('good');
    expect(scrubResult(0.4)).toBe('fail');
    expect(buildResidue(0.5, false).initial).toBeGreaterThan(100);
  });
});
