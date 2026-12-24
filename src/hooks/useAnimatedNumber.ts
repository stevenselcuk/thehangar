import { useEffect, useRef, useState } from 'react';

const reduced = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Counts toward `target` over `duration` ms and reports which way the last
 * change went, so the caller can flash the value. Small drifts (below
 * `threshold`) snap without a flash: idle regen should not strobe.
 */
export const useAnimatedNumber = (
  target: number,
  { duration = 450, threshold = 1 }: { duration?: number; threshold?: number } = {}
): { value: number; trend: 'up' | 'down' | null; pulse: number } => {
  const [value, setValue] = useState(target);
  const [trend, setTrend] = useState<'up' | 'down' | null>(null);
  const [pulse, setPulse] = useState(0);
  const valueRef = useRef(target);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const start = valueRef.current;
    const delta = target - start;
    if (delta === 0) return;
    const big = Math.abs(delta) >= threshold;
    const snap = !big || reduced();
    const t0 = performance.now();
    let first = true;
    const step = (now: number) => {
      if (first) {
        first = false;
        if (big) {
          setTrend(delta > 0 ? 'up' : 'down');
          setPulse((p) => p + 1);
        }
      }
      const t = snap ? 1 : Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const v = t >= 1 ? target : start + delta * eased;
      valueRef.current = v;
      setValue(v);
      if (t < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [target, duration, threshold]);

  return { value, trend, pulse };
};
