import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MinigameResult } from '../../data/minigames.ts';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

/**
 * Touch-up colour match. The pot starts as white base. Each press adds one
 * drop of a pigment; drops cannot be taken out. "Thin" pours in more base
 * once, which pales the whole mix. The reference was mixed from the same three
 * pigments, so there is an exact recipe. The meter only says POOR / FAIR /
 * CLOSE: the last step is done by eye. Harder rounds use near-complementary
 * pigments and black (greyer, muddier targets) and give fewer spare drops.
 */

type RGB = [number, number, number];

interface Pigment {
  code: string;
  name: string;
  rgb: RGB;
}

interface Setup {
  pigments: Pigment[];
  recipe: number[];
  recipeThin: boolean;
  maxDrops: number;
  seconds: number;
}

const WHITE: RGB = [0.95, 0.95, 0.93];
const BASE = 5;
const THIN = 5;

const PIGMENTS: Record<string, Pigment> = {
  BLU: { code: 'BLU', name: 'Insignia blue', rgb: [0.08, 0.2, 0.55] },
  RED: { code: 'RED', name: 'Signal red', rgb: [0.72, 0.08, 0.07] },
  YEL: { code: 'YEL', name: 'Chrome yellow', rgb: [0.93, 0.74, 0.08] },
  GRN: { code: 'GRN', name: 'Interior green', rgb: [0.16, 0.42, 0.2] },
  BLK: { code: 'BLK', name: 'Lamp black', rgb: [0.04, 0.04, 0.045] },
};

const EASY_PAIRS = [
  ['BLU', 'YEL'],
  ['RED', 'YEL'],
  ['BLU', 'RED'],
];
const HARD_PAIRS = [
  ['RED', 'GRN'],
  ['BLU', 'YEL'],
  ['GRN', 'RED'],
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const randInt = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** Subtractive-ish mix: weighted geometric mean of linear reflectance. */
// eslint-disable-next-line react-refresh/only-export-components
export const mixColour = (counts: number[], pigments: Pigment[], thinned: boolean): RGB => {
  const weights = [BASE + (thinned ? THIN : 0), ...counts];
  const cols = [WHITE, ...pigments.map((p) => p.rgb)];
  const total = weights.reduce((a, b) => a + b, 0);
  return [0, 1, 2].map((k) =>
    toSrgb(Math.exp(weights.reduce((s, w, i) => s + w * Math.log(toLin(cols[i][k])), 0) / total))
  ) as RGB;
};

const toLab = ([r, g, b]: RGB): RGB => {
  const R = toLin(r);
  const G = toLin(g);
  const B = toLin(b);
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
};

/** CIE76 ΔE. One drop off the recipe is roughly 2.5–16. */
// eslint-disable-next-line react-refresh/only-export-components
export const deltaE = (a: RGB, b: RGB): number => {
  const A = toLab(a);
  const B = toLab(b);
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
};

// eslint-disable-next-line react-refresh/only-export-components
export const paintResult = (dE: number): MinigameResult =>
  dE <= 2.2 ? 'perfect' : dE <= 12 ? 'good' : 'fail';

const reading = (dE: number) =>
  dE < 6
    ? { label: 'CLOSE', cls: 'text-emerald-300 border-emerald-500' }
    : dE < 15
      ? { label: 'FAIR', cls: 'text-amber-300 border-amber-500' }
      : { label: 'POOR', cls: 'text-red-400 border-red-500' };

// eslint-disable-next-line react-refresh/only-export-components
export const buildPaint = (difficulty: number): Setup => {
  const d = clamp(difficulty, 0, 1);
  const pairs = d > 0.55 && Math.random() < 0.7 ? HARD_PAIRS : EASY_PAIRS;
  const pair = pairs[Math.floor(Math.random() * pairs.length)];
  const pigments = [PIGMENTS[pair[0]], PIGMENTS[pair[1]], PIGMENTS.BLK];
  const black = d < 0.35 ? 0 : d < 0.65 ? randInt(0, 1) : randInt(1, 2);
  const a = randInt(1, d < 0.5 ? 3 : 4);
  const b = randInt(d > 0.55 ? 1 : 0, 3);
  const recipe = [a, b, black];
  const total = recipe.reduce((s, v) => s + v, 0);
  return {
    pigments,
    recipe,
    recipeThin: d > 0.5 && Math.random() < 0.5,
    maxDrops: total + Math.round(lerp(5, 1, d)),
    seconds: lerp(28, 17, d),
  };
};

const css = ([r, g, b]: RGB) =>
  `rgb(${Math.round(clamp(r, 0, 1) * 255)}, ${Math.round(clamp(g, 0, 1) * 255)}, ${Math.round(clamp(b, 0, 1) * 255)})`;

const PaintMatchGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const [setup] = useState(() => buildPaint(difficulty));
  const [counts, setCounts] = useState<number[]>([0, 0, 0]);
  const [thinned, setThinned] = useState(false);
  const [timeLeft, setTimeLeft] = useState(setup.seconds);
  const [pulse, setPulse] = useState(0);
  const [applied, setApplied] = useState(false);

  const stateRef = useRef({ counts, thinned });
  const doneRef = useRef(false);
  const finishRef = useRef(onFinish);

  useEffect(() => {
    finishRef.current = onFinish;
  }, [onFinish]);
  useEffect(() => {
    stateRef.current = { counts, thinned };
  }, [counts, thinned]);

  const target = mixColour(setup.recipe, setup.pigments, setup.recipeThin);
  const current = mixColour(counts, setup.pigments, thinned);
  const dE = deltaE(target, current);
  const used = counts.reduce((a, b) => a + b, 0);
  const left = setup.maxDrops - used;
  const meter = reading(dE);

  const apply = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setApplied(true);
    const { counts: c, thinned: th } = stateRef.current;
    const t = mixColour(setup.recipe, setup.pigments, setup.recipeThin);
    finishRef.current(paintResult(deltaE(t, mixColour(c, setup.pigments, th))));
  }, [setup]);

  const addDrop = useCallback(
    (i: number) => {
      if (doneRef.current) return;
      const c = stateRef.current.counts;
      if (c.reduce((a, b) => a + b, 0) >= setup.maxDrops) return;
      const next = c.map((v, j) => (j === i ? v + 1 : v));
      stateRef.current = { ...stateRef.current, counts: next };
      setCounts(next);
      setPulse((p) => p + 1);
      playSfx('/sounds/terminal_keypress.mp3', 0.3);
    },
    [setup]
  );

  const thin = useCallback(() => {
    if (doneRef.current || stateRef.current.thinned) return;
    stateRef.current = { ...stateRef.current, thinned: true };
    setThinned(true);
    setPulse((p) => p + 1);
    playSfx('/sounds/ui_click.mp3', 0.3);
  }, []);

  // Countdown; on timeout the current mix is applied as-is.
  useEffect(() => {
    let raf = 0;
    let last = -1;
    let remaining = setup.seconds;
    let shown = Math.ceil(remaining * 10);
    const tick = (ts: number) => {
      if (doneRef.current) return;
      const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, (ts - last) / 1000));
      last = ts;
      remaining -= dt;
      const tenth = Math.ceil(Math.max(0, remaining) * 10);
      if (tenth !== shown) {
        shown = tenth;
        setTimeLeft(Math.max(0, remaining));
      }
      if (remaining <= 0) {
        apply();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const cap = window.setTimeout(apply, (setup.seconds + 2) * 1000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(cap);
    };
  }, [setup, apply]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        e.preventDefault();
        addDrop(Number(e.key) - 1);
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        thin();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        apply();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addDrop, thin, apply]);

  const chip = (colour: RGB, label: string, sub: string, animate: boolean) => (
    <div className="flex flex-col items-center gap-1">
      <div
        key={animate ? pulse : undefined}
        className="w-[130px] h-[96px] border border-zinc-500 shadow-[inset_0_0_18px_rgba(0,0,0,0.35)]"
        style={{
          background: `linear-gradient(160deg, rgba(255,255,255,0.10), rgba(0,0,0,0.12)), ${css(colour)}`,
          transition: reducedMotion ? undefined : 'background 380ms ease-out',
          animation: animate && !reducedMotion && pulse > 0 ? 'pm-stir 380ms ease-out' : undefined,
        }}
      />
      <span className="text-[10px] uppercase tracking-[0.2em] text-emerald-300">{label}</span>
      <span className="text-[9px] uppercase tracking-widest text-zinc-400">{sub}</span>
    </div>
  );

  const pct = (timeLeft / setup.seconds) * 100;

  return (
    <div className="flex flex-col gap-3 text-xs">
      <style>{`@keyframes pm-stir{0%{transform:scale(0.96) rotate(-1deg)}60%{transform:scale(1.02)}100%{transform:none}}`}</style>
      <div className="flex items-center justify-center gap-4 sm:gap-8 py-1 bg-[#d8d6cf]/[0.06] border border-emerald-900/60">
        {chip(target, 'Reference', 'Livery chip', false)}
        <div className="flex flex-col items-center gap-1">
          <span className="text-[9px] uppercase tracking-widest text-zinc-400">Match</span>
          <span
            className={`border px-2 py-0.5 font-bold tracking-[0.25em] ${meter.cls}`}
            aria-live="polite"
          >
            {used === 0 && !thinned ? '----' : meter.label}
          </span>
        </div>
        {chip(current, 'Your mix', thinned ? 'Thinned' : 'Base + drops', true)}
      </div>

      <div className="grid grid-cols-4 gap-2">
        {setup.pigments.map((p, i) => (
          <button
            key={p.code}
            type="button"
            disabled={applied || left <= 0}
            onClick={() => addDrop(i)}
            className="flex flex-col items-center gap-1 border border-emerald-800 py-2 hover:border-emerald-400 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <span
              className="w-6 h-6 rounded-full border border-zinc-500"
              style={{ background: css(p.rgb) }}
            />
            <span className="text-[10px] uppercase tracking-wider text-emerald-200">{p.name}</span>
            <span className="text-[10px] text-zinc-300 tabular-nums">
              [{i + 1}] · {counts[i]} drop{counts[i] === 1 ? '' : 's'}
            </span>
          </button>
        ))}
        <button
          type="button"
          disabled={applied || thinned}
          onClick={thin}
          className="flex flex-col items-center justify-center gap-1 border border-zinc-600 py-2 hover:border-zinc-300 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <span className="w-6 h-6 rounded-full border border-zinc-500 bg-[#f2f2ed]" />
          <span className="text-[10px] uppercase tracking-wider text-zinc-200">Thin w/ base</span>
          <span className="text-[10px] text-zinc-300">[T] · {thinned ? 'used' : 'once'}</span>
        </button>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex gap-1" aria-label={`${left} drops left`}>
          {Array.from({ length: setup.maxDrops }, (_, i) => (
            <span
              key={i}
              className={`w-2 h-3 ${i < left ? 'bg-emerald-400' : 'bg-emerald-950 border border-emerald-900'}`}
            />
          ))}
        </div>
        <div className="flex-1 h-1.5 bg-emerald-950 border border-emerald-900">
          <div
            className={`h-full ${pct < 25 ? 'bg-red-500' : 'bg-emerald-500'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="tabular-nums text-emerald-300 w-10 text-right">
          {timeLeft.toFixed(1)}s
        </span>
        <button
          type="button"
          disabled={applied}
          onClick={apply}
          className="px-3 py-1 border border-emerald-500 text-emerald-200 font-bold uppercase tracking-widest hover:bg-emerald-900/50 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          Apply [Enter]
        </button>
      </div>
      <p className="text-[10px] text-zinc-400">
        Drops cannot be taken back. Spare drops:{' '}
        {setup.maxDrops - setup.recipe.reduce((a, b) => a + b, 0)}.
      </p>
    </div>
  );
};

export default PaintMatchGame;
