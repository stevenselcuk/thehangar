import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MinigameResult } from '../../data/minigames.ts';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

/**
 * Rivet bucking. Hold to drive each rivet; the forming meter climbs faster the
 * further it goes and wobbles with the gun. Release with the shop head in the
 * green. Past the top the rivet clinches; release early and it stays loose.
 */

type RivetGrade = 'inner' | 'outer' | 'loose' | 'clinched';

interface Rivet {
  center: number;
  outer: number;
  inner: number;
  rate: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const NEXT_DELAY_MS = 450;
const IDLE_LIMIT_S = 6;

const buildRivets = (difficulty: number, rand: () => number = Math.random): Rivet[] => {
  const d = clamp(difficulty, 0, 1);
  const count = 5 + Math.round(d * 2);
  const outer = 0.105 * (1 - 0.35 * d);
  const inner = 0.04 * (1 - 0.3 * d);
  return Array.from({ length: count }, () => ({
    center: 0.55 + rand() * 0.27,
    outer,
    inner,
    rate: (0.8 + 0.6 * d) * (0.85 + rand() * 0.35),
  }));
};

const gradeRivet = (value: number, r: Rivet): RivetGrade => {
  const off = value - r.center;
  if (Math.abs(off) <= r.inner) return 'inner';
  if (Math.abs(off) <= r.outer) return 'outer';
  return off < 0 ? 'loose' : 'clinched';
};

const rivetResult = (grades: RivetGrade[]): MinigameResult => {
  const bad = grades.filter((g) => g === 'loose' || g === 'clinched').length;
  const inner = grades.filter((g) => g === 'inner').length;
  if (bad === 0 && inner >= grades.length - 1) return 'perfect';
  if (bad <= 1) return 'good';
  return 'fail';
};

const GRADE_STYLE: Record<RivetGrade, { fill: string; label: string; cls: string }> = {
  inner: { fill: '#34d399', label: 'FLUSH', cls: 'text-emerald-300' },
  outer: { fill: '#f59e0b', label: 'ACCEPTABLE', cls: 'text-amber-300' },
  loose: { fill: '#ef4444', label: 'LOOSE', cls: 'text-red-400' },
  clinched: { fill: '#ef4444', label: 'CLINCHED', cls: 'text-red-400' },
};

const RivetGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const d = clamp(difficulty, 0, 1);
  const [rivets] = useState(() => buildRivets(d));
  const wobbleAmp = 0.008 + 0.016 * d;

  const [index, setIndex] = useState(0);
  const [grades, setGrades] = useState<RivetGrade[]>([]);
  const [meter, setMeter] = useState(0);
  const [driving, setDriving] = useState(false);
  const [flash, setFlash] = useState<RivetGrade | null>(null);

  const s = useRef({
    index: 0,
    raw: 0,
    shown: 0,
    driving: false,
    waiting: false,
    idle: 0,
    t: 0,
    done: false,
    grades: [] as RivetGrade[],
  });
  const timerRef = useRef<number | null>(null);

  const settle = useCallback(
    (value: number) => {
      const st = s.current;
      if (st.waiting || st.done) return;
      st.driving = false;
      st.waiting = true;
      setDriving(false);
      const g = gradeRivet(value, rivets[st.index]);
      st.grades = [...st.grades, g];
      setGrades(st.grades);
      setFlash(g);
      playSfx(
        g === 'inner' || g === 'outer' ? '/sounds/ui_click.mp3' : '/sounds/digital_glitch.mp3',
        0.4
      );
      timerRef.current = window.setTimeout(() => {
        const next = st.index + 1;
        if (next >= rivets.length) {
          st.done = true;
          onFinish(rivetResult(st.grades));
          return;
        }
        st.index = next;
        st.raw = 0;
        st.shown = 0;
        st.idle = 0;
        st.waiting = false;
        setIndex(next);
        setMeter(0);
        setFlash(null);
      }, NEXT_DELAY_MS);
    },
    [onFinish, rivets]
  );

  const press = useCallback(() => {
    const st = s.current;
    if (st.waiting || st.done || st.driving) return;
    st.driving = true;
    setDriving(true);
    playSfx('/sounds/action_generic.mp3', 0.25);
  }, []);

  const release = useCallback(() => {
    const st = s.current;
    if (!st.driving) return;
    settle(st.shown);
  }, [settle]);

  useEffect(() => {
    let raf = 0;
    let last: number | null = null;
    const step = (now: number) => {
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = s.current;
      if (!st.done && !st.waiting) {
        st.t += dt;
        if (st.driving) {
          const r = rivets[st.index];
          st.raw += r.rate * (0.35 + 1.1 * st.raw) * dt;
          const wob = reducedMotion
            ? wobbleAmp * 0.5 * Math.sin(st.t * Math.PI * 2 * 3)
            : wobbleAmp * Math.sin(st.t * Math.PI * 2 * 6.5) +
              wobbleAmp * 0.4 * Math.sin(st.t * Math.PI * 2 * 11.3);
          st.shown = clamp(st.raw + wob * Math.min(1, st.raw * 3), 0, 1.05);
          setMeter(st.shown);
          if (st.raw >= 1) settle(1.05);
        } else {
          st.idle += dt;
          if (st.idle >= IDLE_LIMIT_S) settle(0);
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion, rivets, settle, wobbleAmp]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (!e.repeat) press();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      release();
    };
    const pUp = () => release();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('pointerup', pUp);
    window.addEventListener('pointercancel', pUp);
    window.addEventListener('blur', pUp);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('pointerup', pUp);
      window.removeEventListener('pointercancel', pUp);
      window.removeEventListener('blur', pUp);
    };
  }, [press, release]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    []
  );

  const r = rivets[index];
  const pct = (v: number) => `${clamp(v, 0, 1) * 100}%`;
  // Shop head: flat stub that spreads as the meter climbs.
  const headW = 14 + meter * 30;
  const headH = 18 - meter * 9;
  const over = meter > r.center + r.outer;
  const shake = (Math.sin(meter * 517) + 1) / 2;

  return (
    <div
      className="flex flex-col gap-3 h-full min-h-[280px] touch-none"
      onPointerDown={(e) => {
        e.preventDefault();
        press();
      }}
      role="application"
      aria-label="Rivet bucking. Hold Space or press and hold to drive, release in the green."
    >
      {/* Rivet row */}
      <div className="flex items-center justify-center gap-2">
        {rivets.map((_, i) => {
          const g = grades[i];
          return (
            <div
              key={i}
              className={`w-6 h-6 rounded-full border-2 flex items-center justify-center text-[9px] font-bold ${
                g
                  ? g === 'inner'
                    ? 'border-emerald-400 bg-emerald-500/30 text-emerald-200'
                    : g === 'outer'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-red-500 bg-red-500/20 text-red-300'
                  : i === index
                    ? 'border-emerald-300 text-emerald-200 shadow-[0_0_8px_rgba(52,211,153,0.6)]'
                    : 'border-zinc-500 text-zinc-400'
              }`}
            >
              {g ? (g === 'inner' ? '✓' : g === 'outer' ? '~' : '✕') : i + 1}
            </div>
          );
        })}
      </div>

      <div className="flex-1 flex items-stretch gap-4">
        {/* Cross-section */}
        <svg viewBox="0 0 220 180" className="flex-1 max-h-[210px]" aria-hidden="true">
          {/* Skins */}
          <rect x="10" y="62" width="200" height="16" fill="#1f2937" stroke="#4b5563" />
          <rect x="10" y="80" width="200" height="16" fill="#1f2937" stroke="#4b5563" />
          {/* Manufactured head + shank */}
          <ellipse cx="110" cy="62" rx="20" ry="9" fill="#9ca3af" />
          <rect x="102" y="60" width="16" height="38" fill="#9ca3af" />
          {/* Shop head */}
          <ellipse
            cx="110"
            cy={98 + headH / 2}
            rx={headW / 2}
            ry={headH / 2}
            fill={over ? '#fca5a5' : '#d1d5db'}
          />
          {/* Bucking bar */}
          <rect
            x="70"
            y={100 + headH + (driving && !reducedMotion ? shake * 2 : 0)}
            width="80"
            height="22"
            fill="#374151"
            stroke="#6b7280"
          />
          {/* Gun */}
          <rect
            x="96"
            y={driving && !reducedMotion ? 20 + shake * 3 : 20}
            width="28"
            height="32"
            fill="#065f46"
            stroke="#10b981"
          />
          <text
            x="110"
            y="16"
            textAnchor="middle"
            fontSize="9"
            fill="#6ee7b7"
            fontFamily="monospace"
          >
            RIVET {index + 1}/{rivets.length}
          </text>
          {flash && (
            <text
              x="110"
              y="168"
              textAnchor="middle"
              fontSize="13"
              fontWeight="bold"
              fill={GRADE_STYLE[flash].fill}
              fontFamily="monospace"
              letterSpacing="3"
            >
              {GRADE_STYLE[flash].label}
            </text>
          )}
        </svg>

        {/* Forming meter */}
        <div className="flex flex-col items-center gap-1 w-20">
          <span className="text-[10px] tracking-widest text-zinc-400">FORM</span>
          <div className="relative flex-1 w-8 min-h-[170px] bg-black/60 border border-emerald-900">
            <div
              className="absolute left-0 right-0 bg-red-500/15"
              style={{ bottom: pct(r.center + r.outer), top: 0 }}
            />
            <div
              className="absolute left-0 right-0 bg-amber-400/35"
              style={{ bottom: pct(r.center - r.outer), height: pct(r.outer * 2) }}
            />
            <div
              className="absolute left-0 right-0 bg-emerald-400/70"
              style={{ bottom: pct(r.center - r.inner), height: pct(r.inner * 2) }}
            />
            <div
              className={`absolute left-[-6px] right-[-6px] h-[3px] ${over ? 'bg-red-400' : 'bg-zinc-100'} shadow-[0_0_8px_white]`}
              style={{ bottom: `calc(${pct(meter)} - 1px)` }}
            />
          </div>
          <span className="text-[11px] tabular-nums text-emerald-200">
            {(meter * 100).toFixed(0)}%
          </span>
        </div>
      </div>

      <p className="text-center text-[11px] tracking-widest text-zinc-400" aria-live="polite">
        {driving ? (
          <span className="text-emerald-300">DRIVING… release in the green</span>
        ) : (
          'HOLD [SPACE] or press and hold to drive'
        )}
      </p>
    </div>
  );
};

export default RivetGame;
