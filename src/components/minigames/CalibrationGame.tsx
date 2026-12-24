import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MinigameResult } from '../../data/minigames.ts';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

/**
 * Three-point gauge calibration. A needle hunts around each reference value
 * (LOW / MID / HIGH) with a swing that slowly settles, plus drift and jitter.
 * Space / click locks the reading. Every point has a tighter band than the
 * last, and a countdown: wait for the swing to settle, but not too long.
 */

type Grade = 'inner' | 'outer' | 'miss';

interface Point {
  label: string;
  target: number;
  outer: number;
  inner: number;
}

const GAUGE_SWEEP = 240; // degrees of arc for 0..100
const LOCK_FLASH_MS = 750;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const valueToAngle = (v: number) => -GAUGE_SWEEP / 2 + (clamp(v, 0, 100) / 100) * GAUGE_SWEEP;

const polar = (cx: number, cy: number, r: number, deg: number) => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
};

const arcPath = (cx: number, cy: number, r: number, from: number, to: number) => {
  const a = polar(cx, cy, r, valueToAngle(from));
  const b = polar(cx, cy, r, valueToAngle(to));
  const large = ((to - from) / 100) * GAUGE_SWEEP > 180 ? 1 : 0;
  return `M ${a.x} ${a.y} A ${r} ${r} 0 ${large} 1 ${b.x} ${b.y}`;
};

const buildCalibrationPoints = (difficulty: number): Point[] => {
  const d = clamp(difficulty, 0, 1);
  const shrink = 1 - 0.45 * d;
  const base: [string, number, number][] = [
    ['LOW', 22, 7.5],
    ['MID', 50, 6],
    ['HIGH', 78, 4.8],
  ];
  return base.map(([label, target, w]) => {
    const outer = w * shrink;
    return { label, target, outer, inner: outer * 0.4 };
  });
};

const gradeReading = (value: number, p: Point): Grade => {
  const off = Math.abs(value - p.target);
  if (off <= p.inner) return 'inner';
  if (off <= p.outer) return 'outer';
  return 'miss';
};

/** All inner = perfect; at most one miss and some precision = pass. */
const calibrationResult = (grades: Grade[]): MinigameResult => {
  if (grades.every((g) => g === 'inner')) return 'perfect';
  const misses = grades.filter((g) => g === 'miss').length;
  const inner = grades.filter((g) => g === 'inner').length;
  if (misses === 0 || (misses === 1 && inner >= 1)) return 'good';
  return 'fail';
};

interface Motion {
  t: number;
  amp: number;
  omega: number;
  phase1: number;
  phase2: number;
  bias: number;
  biasVel: number;
  jitter: number;
}

const newMotion = (d: number, reducedMotion: boolean): Motion => ({
  t: 0,
  amp: 20 + 8 * d,
  omega: 2 * Math.PI * (0.38 + 0.4 * d) * (reducedMotion ? 0.65 : 1),
  phase1: Math.random() * Math.PI * 2,
  phase2: Math.random() * Math.PI * 2,
  bias: (Math.random() - 0.5) * 6,
  biasVel: 0,
  jitter: 0,
});

const CalibrationGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const d = clamp(difficulty, 0, 1);
  const [points] = useState(() => buildCalibrationPoints(d));
  const stageTime = 6.5 - 2 * d; // seconds per point before it auto-locks

  const [stage, setStage] = useState(0);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [value, setValue] = useState(points[0].target);
  const [remaining, setRemaining] = useState(stageTime);
  const [lockedAt, setLockedAt] = useState<number | null>(null);

  const motionRef = useRef<Motion>(newMotion(d, reducedMotion));
  const valueRef = useRef(value);
  const lockedRef = useRef(false);
  const finishedRef = useRef(false);
  const gradesRef = useRef<Grade[]>([]);
  const stageRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const lock = useCallback(() => {
    if (lockedRef.current || finishedRef.current) return;
    lockedRef.current = true;
    const v = valueRef.current;
    const g = gradeReading(v, points[stageRef.current]);
    gradesRef.current = [...gradesRef.current, g];
    setGrades(gradesRef.current);
    setLockedAt(v);
    playSfx(g === 'miss' ? '/sounds/digital_glitch.mp3' : '/sounds/terminal_enter.mp3', 0.35);

    timerRef.current = window.setTimeout(() => {
      const next = stageRef.current + 1;
      if (next >= points.length) {
        finishedRef.current = true;
        onFinish(calibrationResult(gradesRef.current));
        return;
      }
      stageRef.current = next;
      motionRef.current = newMotion(d, reducedMotion);
      lockedRef.current = false;
      setLockedAt(null);
      setStage(next);
      setRemaining(stageTime);
    }, LOCK_FLASH_MS);
  }, [d, onFinish, points, reducedMotion, stageTime]);

  // Needle physics.
  useEffect(() => {
    let raf = 0;
    let last: number | null = null;
    const step = (now: number) => {
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!lockedRef.current && !finishedRef.current) {
        const m = motionRef.current;
        m.t += dt;
        // Swing settles toward a floor that is still wider than the bands.
        const settle = 0.45 + 0.55 * Math.exp(-m.t / 2.2);
        // Slow drift of the resting point (bounded random walk).
        m.biasVel += (Math.random() - 0.5) * (6 + 10 * d) * dt;
        m.biasVel *= 0.96;
        m.bias = clamp(m.bias + m.biasVel * dt, -4 - 4 * d, 4 + 4 * d);
        // Fast jitter, smoothed so it reads as a shaky needle not noise.
        const jTarget = (Math.random() - 0.5) * 2 * (0.6 + 2.2 * d);
        m.jitter += (jTarget - m.jitter) * Math.min(1, dt * 18);
        const wave =
          0.68 * Math.sin(m.omega * m.t + m.phase1) +
          0.32 * Math.sin(m.omega * 2.37 * m.t + m.phase2);
        const p = points[stageRef.current];
        const v = clamp(p.target + m.bias + m.amp * settle * wave + m.jitter, 0, 100);
        valueRef.current = v;
        setValue(v);
        const rem = Math.max(0, stageTime - m.t);
        setRemaining(rem);
        if (rem <= 0) lock();
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [d, lock, points, stageTime]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        lock();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lock]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    []
  );

  const p = points[stage];
  const shown = lockedAt ?? value;
  const offset = shown - p.target;
  const liveGrade = gradeReading(shown, p);
  const lastGrade = lockedAt !== null ? grades[grades.length - 1] : null;

  const cx = 150;
  const cy = 140;
  const r = 110;
  const needle = polar(cx, cy, r - 14, valueToAngle(shown));

  const ticks = Array.from({ length: 21 }, (_, i) => i * 5);

  const readoutCls =
    liveGrade === 'inner'
      ? 'text-emerald-300'
      : liveGrade === 'outer'
        ? 'text-amber-300'
        : 'text-red-400';

  return (
    <div
      className="flex flex-col md:flex-row items-center gap-4 h-full min-h-[280px] touch-none"
      onPointerDown={(e) => {
        e.preventDefault();
        lock();
      }}
      role="application"
      aria-label="Calibration gauge. Press Space or tap to lock the reading."
    >
      <svg viewBox="0 0 300 230" className="w-full max-w-[340px] shrink-0" aria-hidden="true">
        <defs>
          <radialGradient id="cal-face" cx="50%" cy="60%" r="60%">
            <stop offset="0%" stopColor="#0c1a12" />
            <stop offset="100%" stopColor="#040705" />
          </radialGradient>
        </defs>
        <circle cx={cx} cy={cy} r={r + 8} fill="url(#cal-face)" stroke="#065f46" strokeWidth="2" />
        <path d={arcPath(cx, cy, r, 0, 100)} stroke="#1f2937" strokeWidth="10" fill="none" />
        <path
          d={arcPath(cx, cy, r, p.target - p.outer, p.target + p.outer)}
          stroke="#f59e0b"
          strokeOpacity="0.75"
          strokeWidth="12"
          fill="none"
        />
        <path
          d={arcPath(cx, cy, r, p.target - p.inner, p.target + p.inner)}
          stroke="#34d399"
          strokeWidth="14"
          fill="none"
        />
        {ticks.map((t) => {
          const a = valueToAngle(t);
          const major = t % 25 === 0;
          const o = polar(cx, cy, r - 8, a);
          const i = polar(cx, cy, r - (major ? 22 : 15), a);
          const lbl = polar(cx, cy, r - 34, a);
          return (
            <g key={t}>
              <line
                x1={o.x}
                y1={o.y}
                x2={i.x}
                y2={i.y}
                stroke={major ? '#6ee7b7' : '#10b981'}
                strokeWidth={major ? 2 : 1}
                strokeOpacity={major ? 1 : 0.6}
              />
              {major && (
                <text
                  x={lbl.x}
                  y={lbl.y + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#6ee7b7"
                  fontFamily="monospace"
                >
                  {t}
                </text>
              )}
            </g>
          );
        })}
        {/* Completed points stay marked on the dial. */}
        {points.slice(0, grades.length).map((pt, i) => {
          const m = polar(cx, cy, r + 14, valueToAngle(pt.target));
          const g = grades[i];
          return (
            <circle
              key={pt.label}
              cx={m.x}
              cy={m.y}
              r="4"
              fill={g === 'inner' ? '#34d399' : g === 'outer' ? '#f59e0b' : '#ef4444'}
            />
          );
        })}
        <line
          x1={cx}
          y1={cy}
          x2={needle.x}
          y2={needle.y}
          stroke={lockedAt !== null ? '#fafafa' : '#fca5a5'}
          strokeWidth="3"
          strokeLinecap="round"
          style={{
            filter:
              lockedAt !== null
                ? 'drop-shadow(0 0 6px #fafafa)'
                : 'drop-shadow(0 0 3px color-mix(in srgb, var(--danger-500) 80%, transparent))',
          }}
        />
        <circle cx={cx} cy={cy} r="9" fill="#0a0f0c" stroke="#10b981" strokeWidth="2" />
        <text
          x={cx}
          y={cy + 38}
          textAnchor="middle"
          fontSize="12"
          fill="#a7f3d0"
          fontFamily="monospace"
          letterSpacing="3"
        >
          REF {p.target.toFixed(1)}
        </text>
        <text
          x={cx}
          y={cy + 56}
          textAnchor="middle"
          fontSize="10"
          fill="#9ca3af"
          fontFamily="monospace"
        >
          ±{p.outer.toFixed(1)} / ±{p.inner.toFixed(1)}
        </text>
      </svg>

      <div className="flex-1 w-full flex flex-col gap-3 text-xs">
        <div className="flex gap-2">
          {points.map((pt, i) => {
            const g = grades[i];
            const cls =
              g === 'inner'
                ? 'border-emerald-400 text-emerald-300 bg-emerald-950/50'
                : g === 'outer'
                  ? 'border-amber-400 text-amber-300 bg-amber-950/30'
                  : g === 'miss'
                    ? 'border-red-500 text-red-400 bg-red-950/30'
                    : i === stage
                      ? 'border-emerald-500 text-emerald-200 '
                      : 'border-zinc-700 text-zinc-400';
            return (
              <div
                key={pt.label}
                className={`flex-1 border px-2 py-1.5 text-center tracking-widest ${cls}`}
              >
                <div className="text-[10px]">{pt.label}</div>
                <div className="font-bold">
                  {g === 'inner'
                    ? 'NOMINAL'
                    : g === 'outer'
                      ? 'IN TOL'
                      : g === 'miss'
                        ? 'OUT'
                        : '—'}
                </div>
              </div>
            );
          })}
        </div>

        <div className="border border-emerald-900 bg-black/50 px-3 py-2">
          <div className="flex justify-between text-[10px] text-zinc-400 tracking-widest">
            <span>READING</span>
            <span>DEVIATION</span>
          </div>
          <div className="flex justify-between font-bold text-lg tabular-nums">
            <span className="text-emerald-200">{shown.toFixed(2)}</span>
            <span className={readoutCls}>
              {offset >= 0 ? '+' : '−'}
              {Math.abs(offset).toFixed(2)}
            </span>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-[10px] text-zinc-400 tracking-widest mb-1">
            <span>AUTO-LOCK</span>
            <span className="tabular-nums">{remaining.toFixed(1)}s</span>
          </div>
          <div className="h-1.5 bg-zinc-900 border border-zinc-800">
            <div
              className={`h-full ${remaining < 1.5 ? 'bg-red-500' : 'bg-emerald-500'}`}
              style={{ width: `${(remaining / stageTime) * 100}%` }}
            />
          </div>
        </div>

        <div className="h-6 flex items-center justify-center" aria-live="polite">
          {lastGrade ? (
            <span
              className={`font-bold tracking-[0.3em] ${
                lastGrade === 'inner'
                  ? 'text-emerald-300'
                  : lastGrade === 'outer'
                    ? 'text-amber-300'
                    : 'text-red-400'
              }`}
            >
              {lastGrade === 'inner'
                ? 'LOCKED · NOMINAL'
                : lastGrade === 'outer'
                  ? 'LOCKED · IN TOLERANCE'
                  : 'OUT OF TOLERANCE'}
            </span>
          ) : (
            <span className="text-zinc-400 tracking-widest">
              [SPACE] / TAP to lock · the swing settles, the clock does not
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default CalibrationGame;
