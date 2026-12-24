import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MinigameResult } from '../../data/minigames.ts';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

/**
 * Marshalling. The aircraft rolls toward the stop bar while the signal card
 * calls for LEFT / RIGHT / STRAIGHT / SLOW. Repeat each one before its window
 * closes. Then STOP: called with the nosewheel on the bar. Every missed
 * signal makes the aircraft roll in faster and off the centreline.
 */

type Signal = 'LEFT' | 'RIGHT' | 'STRAIGHT' | 'SLOW' | 'STOP';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const SIGNAL_GLYPH: Record<Signal, string> = {
  LEFT: '←',
  RIGHT: '→',
  STRAIGHT: '↑',
  SLOW: '↓',
  STOP: '■',
};

const SIGNAL_KEYS: Record<string, Signal> = {
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
  ArrowUp: 'STRAIGHT',
  ArrowDown: 'SLOW',
  s: 'STOP',
  S: 'STOP',
  ' ': 'STOP',
};

const START_DIST = 40; // metres from the stop bar
const STOP_PHASE_DIST = 12;
const GAP_S = 0.3;

interface MarshallingPlan {
  signals: Signal[];
  window: number;
  rollSpeed: number;
  inner: number;
  outer: number;
}

const buildMarshallingPlan = (
  difficulty: number,
  reducedMotion = false,
  rand: () => number = Math.random
): MarshallingPlan => {
  const d = clamp(difficulty, 0, 1);
  const n = 4 + Math.round(d * 4);
  const pool: Signal[] = ['LEFT', 'RIGHT', 'STRAIGHT', 'SLOW'];
  const signals: Signal[] = [];
  while (signals.length < n) {
    const s = pool[Math.floor(rand() * pool.length)];
    const len = signals.length;
    if (len >= 1 && signals[len - 1] === s && rand() < 0.7) continue;
    signals.push(s);
  }
  const tight = 1 - 0.3 * d;
  return {
    signals,
    window: 1.5 - 0.75 * d + (reducedMotion ? 0.3 : 0),
    rollSpeed: 4 + 3 * d,
    inner: 0.5 * tight,
    outer: 1.6 * tight,
  };
};

const marshallingResult = (errors: number, stopOffset: number, plan: MarshallingPlan) => {
  const off = Math.abs(stopOffset);
  if (errors === 0 && off <= plan.inner) return 'perfect' as MinigameResult;
  if (errors <= 2 && off <= plan.outer) return 'good' as MinigameResult;
  return 'fail' as MinigameResult;
};

type Mark = 'hit' | 'miss';

interface Sim {
  phase: 'signals' | 'gap' | 'stop' | 'done';
  idx: number;
  phaseT: number;
  elapsed: number;
  dist: number;
  dev: number;
  errors: number;
  marks: Mark[];
  stopOffset: number | null;
  feedback: { text: string; good: boolean; at: number } | null;
}

const initialSim = (): Sim => ({
  phase: 'signals',
  idx: 0,
  phaseT: 0,
  elapsed: 0,
  dist: START_DIST,
  dev: 0,
  errors: 0,
  marks: [],
  stopOffset: null,
  feedback: null,
});

const MarshallingGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const [plan] = useState(() => buildMarshallingPlan(difficulty, reducedMotion));
  const signalTotal = plan.signals.length * (plan.window + GAP_S);

  const sim = useRef<Sim>(initialSim());
  const [view, setView] = useState<Sim>(initialSim);
  const finishTimer = useRef<number | null>(null);

  const conclude = useCallback(
    (offset: number) => {
      const s = sim.current;
      if (s.phase === 'done') return;
      s.phase = 'done';
      s.stopOffset = offset;
      const r = marshallingResult(s.errors, offset, plan);
      const abs = Math.abs(offset);
      s.feedback = {
        text:
          abs <= plan.inner
            ? 'ON THE MARK'
            : abs <= plan.outer
              ? offset > 0
                ? 'A TOUCH SHORT'
                : 'A TOUCH LONG'
              : offset > 0
                ? 'STOPPED SHORT'
                : 'OVERSHOT',
        good: abs <= plan.outer,
        at: s.elapsed,
      };
      playSfx(abs <= plan.outer ? '/sounds/terminal_enter.mp3' : '/sounds/alarm_siren.mp3', 0.3);
      setView({ ...sim.current });
      finishTimer.current = window.setTimeout(() => onFinish(r), 500);
    },
    [onFinish, plan]
  );

  const scoreSignal = useCallback((hit: boolean, label: string) => {
    const s = sim.current;
    s.marks = [...s.marks, hit ? 'hit' : 'miss'];
    if (hit) {
      s.dev *= 0.45;
    } else {
      s.errors += 1;
      s.dev = clamp(s.dev + (Math.random() < 0.5 ? -0.4 : 0.4), -1, 1);
    }
    s.feedback = { text: label, good: hit, at: s.elapsed };
    playSfx(hit ? '/sounds/ui_click.mp3' : '/sounds/digital_glitch.mp3', 0.35);
    s.phase = 'gap';
    s.phaseT = 0;
  }, []);

  const input = useCallback(
    (sig: Signal) => {
      const s = sim.current;
      if (s.phase === 'signals') {
        const want = plan.signals[s.idx];
        scoreSignal(sig === want, sig === want ? 'ACKNOWLEDGED' : `WRONG · ${want}`);
      } else if (s.phase === 'stop') {
        if (sig === 'STOP') conclude(s.dist);
      }
      setView({ ...sim.current });
    },
    [conclude, plan, scoreSignal]
  );

  useEffect(() => {
    let raf = 0;
    let last: number | null = null;
    const step = (now: number) => {
      const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = sim.current;
      if (s.phase !== 'done') {
        s.elapsed += dt;
        s.phaseT += dt;
        if (s.phase === 'signals' || s.phase === 'gap') {
          s.dist = Math.max(
            STOP_PHASE_DIST,
            START_DIST - (START_DIST - STOP_PHASE_DIST) * Math.min(1, s.elapsed / signalTotal)
          );
          if (s.phase === 'signals' && s.phaseT >= plan.window) {
            scoreSignal(false, `TOO SLOW · ${plan.signals[s.idx]}`);
          } else if (s.phase === 'gap' && s.phaseT >= GAP_S) {
            s.idx += 1;
            s.phaseT = 0;
            if (s.idx >= plan.signals.length) {
              s.phase = 'stop';
              s.dist = Math.min(s.dist, STOP_PHASE_DIST);
            } else {
              s.phase = 'signals';
            }
          }
        } else if (s.phase === 'stop') {
          const v = plan.rollSpeed * (1 + 0.15 * s.errors);
          s.dist -= v * dt;
          if (s.dist < -plan.outer - 0.6) conclude(s.dist);
        }
        setView({ ...sim.current });
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [conclude, plan, scoreSignal, signalTotal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const sig = SIGNAL_KEYS[e.key];
      if (!sig) return;
      e.preventDefault();
      if (e.repeat) return;
      input(sig);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [input]);

  useEffect(
    () => () => {
      if (finishTimer.current) window.clearTimeout(finishTimer.current);
    },
    []
  );

  const s = view;
  const current: Signal | null =
    s.phase === 'signals' ? plan.signals[s.idx] : s.phase === 'stop' ? 'STOP' : null;
  const windowLeft = s.phase === 'signals' ? clamp(1 - s.phaseT / plan.window, 0, 1) : 0;

  // Scene geometry: nose y runs from 30 (far) to 210 (bar) to past it.
  const BAR_Y = 212;
  const pxPerM = (BAR_Y - 30) / START_DIST;
  const noseY = BAR_Y - s.dist * pxPerM;
  const cx = 110 + s.dev * 34;
  const tilt = s.dev * 10;
  const showFeedback = s.feedback && s.elapsed - s.feedback.at < 0.8;

  const btn =
    'border border-emerald-700 bg-black/60 text-emerald-200 text-sm font-bold py-2 active:bg-emerald-900/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400';

  return (
    <div className="flex flex-col md:flex-row gap-4 h-full min-h-[280px]">
      <svg
        viewBox="0 0 220 260"
        className="w-full md:w-[220px] max-h-[270px] shrink-0 border border-emerald-900 bg-[#070a08]"
        aria-hidden="true"
      >
        {/* Apron */}
        <rect x="0" y="0" width="220" height="260" fill="#0b0f0c" />
        <line
          x1="110"
          y1="0"
          x2="110"
          y2="260"
          stroke="#eab308"
          strokeWidth="2"
          strokeDasharray="10 8"
          strokeOpacity="0.7"
        />
        <rect x="60" y={BAR_Y - 2} width="100" height="4" fill="#facc15" />
        <text x="166" y={BAR_Y + 4} fontSize="8" fill="#fde68a" fontFamily="monospace">
          STOP
        </text>
        {/* Aircraft, nose down */}
        <g
          transform={`translate(${cx} ${noseY}) rotate(${tilt})`}
          opacity={s.phase === 'done' ? 0.9 : 1}
        >
          <rect x="-7" y="-80" width="14" height="80" rx="7" fill="#d4d4d8" />
          <polygon points="-48,-50 48,-50 6,-34 -6,-34" fill="#a1a1aa" />
          <polygon points="-20,-82 20,-82 4,-72 -4,-72" fill="#a1a1aa" />
          <circle cx="0" cy="-4" r="2" fill="#0f172a" />
          <circle cx="0" cy="0" r="1.6" fill="#ef4444" />
        </g>
        {/* Marshaller */}
        <g transform="translate(110 246)">
          <circle cx="0" cy="-6" r="4" fill="#f97316" />
          <line
            x1="-12"
            y1="-4"
            x2="12"
            y2="-4"
            stroke="#fb923c"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      </svg>

      <div className="flex-1 flex flex-col gap-3">
        <div className="flex gap-1 flex-wrap" aria-label="Signals">
          {plan.signals.map((sig, i) => (
            <span
              key={i}
              className={`w-6 h-6 text-xs flex items-center justify-center border ${
                s.marks[i] === 'hit'
                  ? 'border-emerald-400 text-emerald-300'
                  : s.marks[i] === 'miss'
                    ? 'border-red-500 text-red-400'
                    : i === s.idx && s.phase === 'signals'
                      ? 'border-emerald-300 text-emerald-100'
                      : 'border-zinc-700 text-zinc-400'
              }`}
            >
              {s.marks[i] ? SIGNAL_GLYPH[sig] : i === s.idx && s.phase === 'signals' ? '•' : ''}
            </span>
          ))}
          <span
            className={`h-6 px-1.5 text-[10px] flex items-center border ${
              s.phase === 'stop' || s.phase === 'done'
                ? 'border-amber-400 text-amber-300'
                : 'border-zinc-700 text-zinc-400'
            }`}
          >
            STOP
          </span>
        </div>

        <div
          className={`relative flex-1 min-h-[120px] border-2 flex flex-col items-center justify-center ${
            current === 'STOP'
              ? 'border-amber-400 bg-amber-950/20'
              : current
                ? 'border-emerald-500 bg-emerald-950/20'
                : 'border-zinc-800 bg-black/40'
          }`}
          aria-live="assertive"
        >
          {current ? (
            <>
              <span
                className={`text-5xl leading-none font-black ${current === 'STOP' ? 'text-amber-300' : 'text-emerald-200'}`}
              >
                {SIGNAL_GLYPH[current]}
              </span>
              <span className="mt-1 text-xs tracking-[0.35em] text-zinc-200">
                {current === 'STOP' ? 'STOP ON THE BAR' : current}
              </span>
            </>
          ) : (
            <span className="text-xs tracking-[0.3em] text-zinc-400">STAND BY</span>
          )}
          {s.phase === 'signals' && (
            <div
              className="absolute bottom-0 left-0 h-1 bg-emerald-400"
              style={{ width: `${windowLeft * 100}%` }}
            />
          )}
          {showFeedback && s.feedback && (
            <span
              className={`absolute top-1.5 text-[10px] font-bold tracking-widest ${s.feedback.good ? 'text-emerald-300' : 'text-red-400'}`}
            >
              {s.feedback.text}
            </span>
          )}
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {(['LEFT', 'STRAIGHT', 'SLOW', 'RIGHT', 'STOP'] as Signal[]).map((sig) => (
            <button
              key={sig}
              type="button"
              className={`${btn} ${sig === 'STOP' ? 'border-amber-500 text-amber-200' : ''}`}
              onPointerDown={(e) => {
                e.preventDefault();
                input(sig);
              }}
              aria-label={sig}
            >
              {SIGNAL_GLYPH[sig]}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-zinc-400 tracking-widest text-center">
          ← ↑ ↓ → to repeat · [S] / [SPACE] to stop
        </p>
      </div>
    </div>
  );
};

export default MarshallingGame;
