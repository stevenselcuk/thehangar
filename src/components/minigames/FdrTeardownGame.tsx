import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

/** Every bolt seat on the housing. A round uses the first `n` after shuffling. */
const SEATS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 128, y: 62 },
  { x: 280, y: 52 },
  { x: 432, y: 62 },
  { x: 108, y: 140 },
  { x: 452, y: 140 },
  { x: 128, y: 218 },
  { x: 280, y: 228 },
  { x: 432, y: 218 },
  { x: 186, y: 145 },
];

const LETTERS = 'ABCDEFGHI';

type Phase = 'ready' | 'show' | 'input' | 'done';

const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const hexPoints = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');

/**
 * FDR teardown: the removal order flashes once, Simon-style, then goes dark.
 * Undo the fasteners in that order. Wrong bolts strain the tamper seal.
 */
const FdrTeardownGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const d = Math.min(1, Math.max(0, difficulty));
  const count = 6 + Math.round(d * 3);
  const maxStrain = d < 0.45 ? 3 : 2;
  const stepMs = Math.round(760 - 380 * d);
  const inputMs = Math.round(5000 + count * (1700 - 700 * d));

  // Seat indices in removal order. Bolts are lettered A… in seat order.
  const [order] = useState<number[]>(() => shuffle(SEATS.map((_, i) => i)).slice(0, count));
  const seats = useMemo(() => [...order].sort((a, b) => a - b), [order]);

  const [phase, setPhase] = useState<Phase>('ready');
  const [flashIdx, setFlashIdx] = useState(-1);
  const [removed, setRemoved] = useState(0);
  const [strain, setStrain] = useState(0);
  const [wrongSeat, setWrongSeat] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(inputMs);

  const doneRef = useRef(false);
  const timers = useRef<number[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  useEffect(() => {
    const list = timers.current;
    return () => list.forEach((t) => window.clearTimeout(t));
  }, []);

  const finish = useCallback(
    (r: 'perfect' | 'good' | 'fail') => {
      if (doneRef.current) return;
      doneRef.current = true;
      setPhase('done');
      onFinish(r);
    },
    [onFinish]
  );

  // Flash sequence.
  useEffect(() => {
    const on = Math.round(stepMs * 0.72);
    let t = 900;
    later(() => setPhase('show'), t);
    order.forEach((_, i) => {
      later(() => {
        setFlashIdx(i);
        playSfx('/sounds/terminal_keypress.mp3', 0.25);
      }, t);
      later(() => setFlashIdx(-1), t + on);
      t += stepMs;
    });
    later(() => setPhase('input'), t + 150);
  }, [order, stepMs, later]);

  // Input countdown.
  useEffect(() => {
    if (phase !== 'input') return;
    const start = Date.now();
    const id = window.setInterval(() => {
      const left = Math.max(0, inputMs - (Date.now() - start));
      setTimeLeft(left);
      if (left <= 0) {
        window.clearInterval(id);
        playSfx('/sounds/alarm_siren.mp3', 0.25);
        finish('fail');
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, inputMs, finish]);

  const shake = useCallback(() => {
    if (reducedMotion) return;
    const el = svgRef.current;
    if (el && typeof el.animate === 'function') {
      el.animate(
        [
          { transform: 'translateX(0)' },
          { transform: 'translateX(-6px)' },
          { transform: 'translateX(5px)' },
          { transform: 'translateX(-3px)' },
          { transform: 'translateX(0)' },
        ],
        { duration: 260 }
      );
    }
  }, [reducedMotion]);

  const pick = useCallback(
    (seat: number) => {
      if (phase !== 'input' || doneRef.current) return;
      const pos = order.indexOf(seat);
      if (pos < removed) return; // already out
      if (seat === order[removed]) {
        const next = removed + 1;
        setRemoved(next);
        playSfx('/sounds/ui_click.mp3', 0.35);
        if (next === order.length) finish(strain === 0 ? 'perfect' : 'good');
        return;
      }
      const s = strain + 1;
      setStrain(s);
      setWrongSeat(seat);
      later(() => setWrongSeat((w) => (w === seat ? null : w)), 380);
      shake();
      playSfx('/sounds/digital_glitch.mp3', 0.35);
      if (s >= maxStrain) finish('fail');
    },
    [phase, order, removed, strain, maxStrain, finish, later, shake]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const i = LETTERS.indexOf(e.key.toUpperCase());
      if (i >= 0 && i < seats.length) {
        e.preventDefault();
        pick(seats[i]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pick, seats]);

  const flashing = flashIdx >= 0 ? order[flashIdx] : null;
  const status =
    phase === 'ready'
      ? 'Stand by. Watch the order.'
      : phase === 'show'
        ? `Memorise · ${Math.max(0, flashIdx + 1)}/${count}`
        : phase === 'input'
          ? `Undo in order · ${removed}/${count}`
          : 'Housing open';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-widest">
        <span className={phase === 'input' ? 'text-emerald-300' : 'text-amber-300'} role="status">
          {status}
        </span>
        <span className="flex items-center gap-1.5 text-zinc-300">
          Seal
          {Array.from({ length: maxStrain }, (_, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={`inline-block w-4 h-2.5 border ${
                i < strain ? 'bg-red-500 border-red-400' : 'border-emerald-500'
              }`}
            />
          ))}
          <span className="sr-only">
            {strain} of {maxStrain} strains
          </span>
        </span>
      </div>
      <div className="h-1 bg-zinc-900 border border-zinc-800" aria-hidden="true">
        <div
          className={`h-full ${timeLeft / inputMs < 0.3 ? 'bg-red-500' : 'bg-emerald-500'}`}
          style={{
            width: `${phase === 'input' || phase === 'done' ? (timeLeft / inputMs) * 100 : 100}%`,
          }}
        />
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 560 280"
        className="w-full max-h-[260px]"
        role="group"
        aria-label="Flight data recorder housing"
      >
        <defs>
          <pattern
            id="fdr-stripe"
            width="14"
            height="14"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="7" height="14" fill="#e5e7eb" />
            <rect x="7" width="7" height="14" fill="#18181b" />
          </pattern>
        </defs>
        <rect x="78" y="24" width="404" height="232" rx="14" fill="#7c2d12" />
        <rect
          x="84"
          y="30"
          width="392"
          height="220"
          rx="10"
          fill="#ea580c"
          stroke="#9a3412"
          strokeWidth="3"
        />
        <rect x="84" y="86" width="392" height="12" fill="url(#fdr-stripe)" opacity="0.85" />
        <rect x="84" y="182" width="392" height="12" fill="url(#fdr-stripe)" opacity="0.85" />
        <text
          x="280"
          y="122"
          textAnchor="middle"
          fontSize="17"
          fontWeight="900"
          fill="#111"
          letterSpacing="3"
        >
          FLIGHT RECORDER
        </text>
        <text
          x="280"
          y="170"
          textAnchor="middle"
          fontSize="13"
          fontWeight="800"
          fill="#111"
          letterSpacing="4"
        >
          DO NOT OPEN
        </text>
        {/* Tamper seal across the cap */}
        <rect
          x="236"
          y="132"
          width="88"
          height="16"
          fill={strain >= maxStrain ? '#7f1d1d' : strain > 0 ? '#b91c1c' : '#f5f5f4'}
          stroke="#111"
          strokeDasharray={strain > 0 ? '4 3' : undefined}
        />

        {seats.map((seat) => {
          const { x, y } = SEATS[seat];
          const pos = order.indexOf(seat);
          const out = phase !== 'show' && pos < removed;
          const lit = flashing === seat;
          const wrong = wrongSeat === seat;
          const fill = wrong ? '#ef4444' : lit ? '#6ee7b7' : '#a1a1aa';
          return (
            <g
              key={seat}
              role="button"
              tabIndex={phase === 'input' && !out ? 0 : -1}
              aria-label={`Fastener ${LETTERS[seats.indexOf(seat)]}${out ? `, removed ${pos + 1}` : ''}`}
              aria-disabled={phase !== 'input' || out}
              onClick={() => pick(seat)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  pick(seat);
                }
              }}
              className={phase === 'input' && !out ? 'cursor-pointer focus:outline-none group' : ''}
            >
              <circle cx={x} cy={y} r="26" fill="transparent" />
              {out ? (
                <>
                  <circle cx={x} cy={y} r="9" fill="#1c0a03" stroke="#7c2d12" strokeWidth="2" />
                  <text
                    x={x}
                    y={y + 4}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="#6ee7b7"
                  >
                    {pos + 1}
                  </text>
                </>
              ) : (
                <>
                  {lit && !reducedMotion && (
                    <circle
                      cx={x}
                      cy={y}
                      r="24"
                      fill="none"
                      stroke="#6ee7b7"
                      strokeWidth="3"
                      opacity="0.6"
                    />
                  )}
                  <polygon
                    points={hexPoints(x, y, 16)}
                    fill={fill}
                    stroke="#27272a"
                    strokeWidth="2"
                    className="group-hover:brightness-125 group-focus-visible:stroke-emerald-300"
                  />
                  <line x1={x - 7} y1={y} x2={x + 7} y2={y} stroke="#3f3f46" strokeWidth="2.5" />
                  <line x1={x} y1={y - 7} x2={x} y2={y + 7} stroke="#3f3f46" strokeWidth="2.5" />
                  {lit && (
                    <text
                      x={x}
                      y={y - 24}
                      textAnchor="middle"
                      fontSize="18"
                      fontWeight="900"
                      fill="#ecfdf5"
                      stroke="#022c22"
                      strokeWidth="3"
                      paintOrder="stroke"
                    >
                      {pos + 1}
                    </text>
                  )}
                </>
              )}
              <text x={x + 19} y={y + 22} fontSize="11" fontWeight="800" fill="#111">
                {LETTERS[seats.indexOf(seat)]}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="text-[10px] text-zinc-400 text-center">
        Click a fastener or press its letter. {maxStrain} strains and the seal breaks.
      </p>
    </div>
  );
};

export default FdrTeardownGame;
