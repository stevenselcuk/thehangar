import { useEffect, useRef, useState } from 'react';

export type Trend = 'up' | 'down' | 'flat';

export interface ValueHistory {
  /** Oldest first, newest last. At most `size` samples. */
  history: number[];
  trend: Trend;
  /** Newest sample minus the one `window` samples before it. */
  delta: number;
}

interface Options {
  /** How many samples to keep. */
  size?: number;
  /** How often to sample, in ms. */
  intervalMs?: number;
  /** How many samples back the trend compares against. */
  window?: number;
  /** Changes smaller than this count as flat. */
  epsilon?: number;
}

/** Direction of travel over the last `window` samples. Pure, for tests. */
export const getTrend = (
  history: number[],
  window = 5,
  epsilon = 0.5
): { trend: Trend; delta: number } => {
  if (history.length < 2) return { trend: 'flat', delta: 0 };
  const last = history[history.length - 1];
  const base = history[Math.max(0, history.length - 1 - window)];
  const delta = last - base;
  if (delta > epsilon) return { trend: 'up', delta };
  if (delta < -epsilon) return { trend: 'down', delta };
  return { trend: 'flat', delta };
};

/**
 * Samples a value on a fixed interval and keeps the last `size` samples.
 * Lives in the component: nothing is saved and the game state is untouched.
 * Sampling on an interval (not on change) lets the trend settle back to
 * flat once the value stops moving.
 */
export const useValueHistory = (
  value: number,
  { size = 30, intervalMs = 2000, window = 5, epsilon = 0.5 }: Options = {}
): ValueHistory => {
  const latest = useRef(value);
  const [history, setHistory] = useState<number[]>(() => [value]);

  useEffect(() => {
    latest.current = value;
  }, [value]);

  useEffect(() => {
    const id = setInterval(() => {
      setHistory((prev) => {
        const next = [...prev, latest.current];
        return next.length > size ? next.slice(next.length - size) : next;
      });
    }, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, size]);

  return { history, ...getTrend(history, window, epsilon) };
};
