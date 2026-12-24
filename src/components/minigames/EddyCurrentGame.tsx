import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MinigameResult } from '../../data/minigames.ts';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

/* HFEC scan: sweep the probe along a lap seam. The impedance-plane dot swings
 * UP over a crack and SIDEWAYS over fastener holes or lift-off. Moving too
 * fast adds lift-off noise. Park the probe on the crack and mark it. */

const BINS = 200;
const STRIP_W = 400;
const STRIP_H = 150;
const SCOPE = 150;
const SEAM_H = 46;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const gauss = () => {
  // cheap approx normal
  return (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
};

interface Setup {
  cracks: number[];
  fasteners: number[];
  crackWidth: number;
  crackAmp: number;
  baseNoise: number;
  vSafe: number;
  decayTau: number;
  timeLimit: number;
  perfectTol: number;
  goodTol: number;
  countHint: string;
}

const buildSetup = (difficulty: number): Setup => {
  const d = clamp(difficulty, 0, 1);
  const two = d >= 0.5 && Math.random() < 0.4 + d * 0.6;
  const cracks: number[] = [];
  const want = two ? 2 : 1;
  for (let tries = 0; cracks.length < want && tries < 200; tries++) {
    const c = rand(0.08, 0.92);
    if (cracks.every((o) => Math.abs(o - c) > 0.25)) cracks.push(c);
  }
  const fasteners: number[] = [];
  const fCount = 2 + Math.round(d * 4);
  for (let tries = 0; fasteners.length < fCount && tries < 400; tries++) {
    const f = rand(0.04, 0.96);
    if (
      cracks.every((c) => Math.abs(c - f) > 0.07) &&
      fasteners.every((o) => Math.abs(o - f) > 0.08)
    )
      fasteners.push(f);
  }
  fasteners.sort((a, b) => a - b);
  return {
    cracks,
    fasteners,
    crackWidth: lerp(0.028, 0.012, d),
    crackAmp: lerp(1.0, 0.5, d),
    baseNoise: lerp(0.025, 0.085, d),
    vSafe: lerp(0.24, 0.14, d),
    decayTau: lerp(40, 3, d),
    timeLimit: lerp(26, 15, d),
    perfectTol: lerp(0.02, 0.011, d),
    goodTol: lerp(0.05, 0.03, d),
    countHint: d < 0.5 ? '1 indication expected' : '1–2 indications possible',
  };
};

const CRACK_ANGLE = (72 * Math.PI) / 180;
const HOLE_ANGLE = (14 * Math.PI) / 180;

/** Clean signal (no noise) at seam position x. Returns [horizontal, up]. */
const signalAt = (s: Setup, x: number): [number, number] => {
  let h = 0;
  let v = 0;
  for (const c of s.cracks) {
    const g = Math.exp(-(((x - c) / s.crackWidth) ** 2));
    h += s.crackAmp * g * Math.cos(CRACK_ANGLE);
    v += s.crackAmp * g * Math.sin(CRACK_ANGLE);
  }
  for (const f of s.fasteners) {
    const g = Math.exp(-(((x - f) / 0.03) ** 2));
    h += 0.95 * g * Math.cos(HOLE_ANGLE);
    v += 0.95 * g * Math.sin(HOLE_ANGLE);
  }
  return [h, v];
};

interface MarkEval {
  pos: number;
  grade: 'exact' | 'close' | 'false';
}

const evaluate = (s: Setup, marks: number[]): { result: MinigameResult; evals: MarkEval[] } => {
  const used = new Set<number>();
  let missed = 0;
  let allExact = true;
  const grades = new Map<number, 'exact' | 'close'>();
  for (const c of s.cracks) {
    let best = -1;
    let bestD = Infinity;
    marks.forEach((m, i) => {
      const dist = Math.abs(m - c);
      if (!used.has(i) && dist < bestD) {
        best = i;
        bestD = dist;
      }
    });
    if (best >= 0 && bestD <= s.goodTol) {
      used.add(best);
      const exact = bestD <= s.perfectTol;
      grades.set(best, exact ? 'exact' : 'close');
      if (!exact) allExact = false;
    } else {
      missed++;
    }
  }
  const falseMarks = marks.length - used.size;
  const evals = marks.map((pos, i) => ({ pos, grade: grades.get(i) ?? ('false' as const) }));
  let result: MinigameResult = 'fail';
  if (missed === 0 && falseMarks === 0 && allExact) result = 'perfect';
  else if (
    (missed === 0 && falseMarks <= 1) ||
    (s.cracks.length === 2 && missed === 1 && falseMarks === 0)
  )
    result = 'good';
  return { result, evals };
};

interface View {
  pos: number;
  trail: [number, number][];
  bins: number[];
  speed: number;
  left: number;
}

const MAX_MARKS = 4;

const EddyCurrentGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const [setup] = useState(() => buildSetup(difficulty));
  const [view, setView] = useState<View>(() => ({
    pos: 0.02,
    trail: [],
    bins: new Array(BINS).fill(NaN),
    speed: 0,
    left: setup.timeLimit,
  }));
  const [marks, setMarks] = useState<number[]>([]);
  const [evals, setEvals] = useState<MarkEval[] | null>(null);
  const [pulse, setPulse] = useState(0);

  const posRef = useRef(0.02);
  const dragTarget = useRef<number | null>(null);
  const keys = useRef({ left: false, right: false, fast: false });
  const marksRef = useRef<number[]>([]);
  const finishedRef = useRef(false);
  const seamRef = useRef<SVGSVGElement>(null);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const { result, evals: ev } = evaluate(setup, marksRef.current);
    setEvals(ev);
    onFinish(result);
  }, [setup, onFinish]);

  const mark = useCallback(() => {
    if (finishedRef.current || marksRef.current.length >= MAX_MARKS) return;
    const next = [...marksRef.current, posRef.current];
    marksRef.current = next;
    setMarks(next);
    setPulse((p) => p + 1);
    playSfx('/sounds/ui_click.mp3', 0.35);
  }, []);

  const undo = useCallback(() => {
    if (finishedRef.current || !marksRef.current.length) return;
    const next = marksRef.current.slice(0, -1);
    marksRef.current = next;
    setMarks(next);
  }, []);

  // Main loop: probe motion, signal, noise, strip-chart persistence.
  useEffect(() => {
    let raf = 0;
    let last: number | null = null;
    let start: number | null = null;
    let speed = 0;
    let nH = 0;
    let nV = 0;
    const trail: [number, number][] = [];
    const bins = new Array(BINS).fill(NaN);
    const tick = (t: number) => {
      if (finishedRef.current) return;
      if (start === null) start = t;
      const dt = last === null ? 0.016 : Math.min(0.05, (t - last) / 1000);
      last = t;
      const prev = posRef.current;
      let pos = prev;
      if (dragTarget.current !== null) {
        pos = dragTarget.current;
      } else {
        const k = keys.current;
        const dir = (k.right ? 1 : 0) - (k.left ? 1 : 0);
        pos += dir * (k.fast ? 0.36 : 0.11) * dt;
      }
      pos = clamp(pos, 0, 1);
      posRef.current = pos;
      const inst = dt > 0 ? Math.abs(pos - prev) / dt : 0;
      speed = lerp(speed, inst, 0.2);

      const over = Math.max(0, speed - setup.vSafe);
      const lift = over * 3.2;
      nH = nH * 0.75 + gauss() * (setup.baseNoise + lift) * 0.9;
      nV = nV * 0.75 + gauss() * (setup.baseNoise * 0.7 + lift * 0.55) * 0.9;
      const [sh, sv] = signalAt(setup, pos);
      const h = sh + nH;
      const v = sv + nV;
      trail.push([h, v]);
      if (trail.length > 48) trail.shift();

      const decay = Math.exp(-dt / setup.decayTau);
      for (let i = 0; i < BINS; i++) if (!Number.isNaN(bins[i])) bins[i] *= decay;
      // Write every bin the probe crossed this frame so fast sweeps don't leave gaps.
      const b0 = Math.floor(Math.min(prev, pos) * (BINS - 1));
      const b1 = Math.floor(Math.max(prev, pos) * (BINS - 1));
      for (let b = b0; b <= b1; b++) bins[b] = v;

      const left = Math.max(0, setup.timeLimit - (t - start) / 1000);
      setView({ pos, trail: trail.slice(), bins: bins.slice(), speed, left });
      if (left <= 0) {
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [setup, finish]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (finishedRef.current) return;
      if (e.key === 'ArrowLeft') keys.current.left = true;
      else if (e.key === 'ArrowRight') keys.current.right = true;
      else if (e.key === ' ') {
        if (!e.repeat) mark();
      } else if (e.key === 'Enter') finish();
      else if (e.key === 'Backspace' || e.key === 'u' || e.key === 'U') undo();
      else if (e.key !== 'Shift') return;
      keys.current.fast = e.shiftKey;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') keys.current.left = false;
      else if (e.key === 'ArrowRight') keys.current.right = false;
      keys.current.fast = e.shiftKey;
      if (e.key === ' ') e.preventDefault();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [mark, undo, finish]);

  const seamPos = (clientX: number) => {
    const r = seamRef.current?.getBoundingClientRect();
    if (!r || !r.width) return null;
    return clamp((clientX - r.left) / r.width, 0, 1);
  };

  const onSeamDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (finishedRef.current) return;
    const p = seamPos(e.clientX);
    if (p === null) return;
    // Grab only near the probe so a tap elsewhere can't teleport it.
    if (Math.abs(p - posRef.current) > 0.06) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragTarget.current = p;
  };
  const onSeamMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragTarget.current === null) return;
    const p = seamPos(e.clientX);
    if (p !== null) dragTarget.current = p;
  };
  const onSeamUp = () => {
    dragTarget.current = null;
  };

  const tooFast = view.speed > setup.vSafe;
  const urgent = view.left < 4;
  const done = evals !== null;

  // Scope geometry: plane units ±1.2 → ±(SCOPE/2 - 8)
  const sc = (SCOPE / 2 - 8) / 1.2;
  const cx = SCOPE / 2;
  const cy = SCOPE / 2 + 30;
  const tp = view.trail.map(([h, v]) => `${cx + h * sc},${cy - v * sc}`).join(' ');
  const head = view.trail[view.trail.length - 1] ?? [0, 0];

  const stripY = (v: number) => STRIP_H - 14 - clamp(v, -0.3, 1.25) * ((STRIP_H - 24) / 1.25);
  const stripPts: string[] = [];
  let seg: string[] = [];
  view.bins.forEach((v, i) => {
    if (Number.isNaN(v)) {
      if (seg.length > 1) stripPts.push(seg.join(' '));
      seg = [];
      return;
    }
    seg.push(`${(i / (BINS - 1)) * STRIP_W},${stripY(v)}`);
  });
  if (seg.length > 1) stripPts.push(seg.join(' '));

  const gradeColor = (g: MarkEval['grade']) =>
    g === 'exact' ? 'var(--ph-400)' : g === 'close' ? 'var(--warn-400)' : 'var(--danger-400)';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-[10px] uppercase tracking-widest">
        <span className="text-zinc-300">
          HFEC 100kHz · {setup.countHint} · marks {marks.length}/{MAX_MARKS}
        </span>
        <span className={urgent ? 'text-red-400 font-bold' : 'text-emerald-300'}>
          {view.left.toFixed(1)}s
        </span>
      </div>

      <div className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)] gap-2">
        {/* impedance plane */}
        <div className="relative border border-emerald-900 bg-[#020703]">
          <svg viewBox={`0 0 ${SCOPE} ${SCOPE}`} className="w-full h-auto block" aria-hidden="true">
            {Array.from({ length: 7 }, (_, i) => (
              <g key={i} stroke="rgba(16,185,129,0.14)" strokeWidth={0.6}>
                <line x1={(i * SCOPE) / 6} y1={0} x2={(i * SCOPE) / 6} y2={SCOPE} />
                <line x1={0} y1={(i * SCOPE) / 6} x2={SCOPE} y2={(i * SCOPE) / 6} />
              </g>
            ))}
            <line x1={0} y1={cy} x2={SCOPE} y2={cy} stroke="rgba(52,211,153,0.35)" />
            <line x1={cx} y1={0} x2={cx} y2={SCOPE} stroke="rgba(52,211,153,0.35)" />
            {tp && (
              <polyline
                points={tp}
                fill="none"
                stroke="#34d399"
                strokeOpacity={0.55}
                strokeWidth={1.2}
              />
            )}
            <circle
              cx={cx + head[0] * sc}
              cy={cy - head[1] * sc}
              r={3}
              fill="#a7f3d0"
              style={{ filter: 'drop-shadow(0 0 3px var(--ph-400))' }}
            />
            <text x={4} y={11} fontSize={8} fill="#6ee7b7" fontFamily="monospace">
              ↑ CRACK
            </text>
            <text
              x={SCOPE - 4}
              y={cy - 4}
              fontSize={8}
              fill="#a1a1aa"
              fontFamily="monospace"
              textAnchor="end"
            >
              LIFT-OFF →
            </text>
          </svg>
          <span
            className={`absolute bottom-1 left-1 text-[9px] px-1 border tracking-widest ${
              tooFast
                ? 'border-red-500 text-red-300 bg-red-950/60'
                : 'border-zinc-700 text-zinc-400'
            }`}
          >
            {tooFast ? 'TOO FAST' : 'SPEED OK'}
          </span>
        </div>

        {/* strip chart, x aligned with the seam below */}
        <div className="border border-emerald-900 bg-[#020703]">
          <svg
            viewBox={`0 0 ${STRIP_W} ${STRIP_H}`}
            preserveAspectRatio="none"
            className="w-full block"
            style={{ height: 'clamp(110px, 24vw, 150px)' }}
            aria-hidden="true"
          >
            {Array.from({ length: 11 }, (_, i) => (
              <line
                key={i}
                x1={(i * STRIP_W) / 10}
                y1={0}
                x2={(i * STRIP_W) / 10}
                y2={STRIP_H}
                stroke="rgba(16,185,129,0.12)"
              />
            ))}
            <line x1={0} y1={stripY(0)} x2={STRIP_W} y2={stripY(0)} stroke="rgba(52,211,153,0.3)" />
            {stripPts.map((p, i) => (
              <polyline
                key={i}
                points={p}
                fill="none"
                stroke="#6ee7b7"
                strokeWidth={1.3}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <line
              x1={view.pos * STRIP_W}
              y1={0}
              x2={view.pos * STRIP_W}
              y2={STRIP_H}
              stroke="#fbbf24"
              strokeOpacity={0.6}
              vectorEffect="non-scaling-stroke"
            />
            {marks.map((m, i) => (
              <line
                key={i}
                x1={m * STRIP_W}
                y1={0}
                x2={m * STRIP_W}
                y2={STRIP_H}
                stroke={evals ? gradeColor(evals[i]?.grade ?? 'false') : '#e4e4e7'}
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {done &&
              setup.cracks.map((c, i) => (
                <rect
                  key={i}
                  x={(c - setup.perfectTol) * STRIP_W}
                  y={0}
                  width={setup.perfectTol * 2 * STRIP_W}
                  height={STRIP_H}
                  fill="rgba(248,113,113,0.18)"
                />
              ))}
          </svg>
        </div>

        <div className="flex flex-col justify-center text-[10px] leading-snug text-zinc-300">
          <span>Drag the probe or hold ←/→ (Shift = fast).</span>
          <span>Crack = dot climbs UP. Sideways = holes / lift-off.</span>
        </div>

        {/* seam with probe */}
        <svg
          ref={seamRef}
          viewBox={`0 0 ${STRIP_W} ${SEAM_H}`}
          preserveAspectRatio="none"
          className="w-full block touch-none cursor-ew-resize border border-zinc-700 bg-zinc-900"
          style={{ height: SEAM_H }}
          onPointerDown={onSeamDown}
          onPointerMove={onSeamMove}
          onPointerUp={onSeamUp}
          onPointerCancel={onSeamUp}
          role="slider"
          aria-label="Probe position"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(view.pos * 100)}
        >
          <rect x={0} y={8} width={STRIP_W} height={14} fill="#3f3f46" />
          <rect x={0} y={21} width={STRIP_W} height={2} fill="#18181b" />
          <rect x={0} y={23} width={STRIP_W} height={14} fill="#52525b" />
          {setup.fasteners.map((f, i) => (
            <ellipse
              key={i}
              cx={f * STRIP_W}
              cy={30}
              rx={4}
              ry={4}
              fill="#a1a1aa"
              stroke="#27272a"
            />
          ))}
          {done &&
            setup.cracks.map((c, i) => (
              <line
                key={i}
                x1={c * STRIP_W}
                y1={18}
                x2={c * STRIP_W + 3}
                y2={40}
                stroke="#f87171"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          {marks.map((m, i) => (
            <path
              key={i}
              d={`M ${m * STRIP_W - 4} 0 L ${m * STRIP_W + 4} 0 L ${m * STRIP_W} 7 Z`}
              fill={evals ? gradeColor(evals[i]?.grade ?? 'false') : '#e4e4e7'}
            />
          ))}
          <g transform={`translate(${view.pos * STRIP_W} 0)`}>
            <rect x={-5} y={10} width={10} height={26} rx={2} fill="#fbbf24" fillOpacity={0.85} />
            <line x1={0} y1={8} x2={0} y2={40} stroke="#18181b" strokeWidth={1} />
          </g>
        </svg>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={undo}
          disabled={done || !marks.length}
          className="px-3 py-1.5 border border-zinc-600 text-zinc-300 text-xs uppercase tracking-widest hover:border-zinc-400 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          Undo [U]
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={mark}
          disabled={done || marks.length >= MAX_MARKS}
          className={`px-4 py-1.5 border border-amber-500 bg-amber-950/40 text-amber-200 text-xs font-bold uppercase tracking-widest hover:bg-amber-900/50 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            pulse && !reducedMotion ? 'transition-transform active:scale-95' : ''
          }`}
        >
          Mark [Space]
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onClick={finish}
          disabled={done}
          className="px-4 py-1.5 border border-emerald-500 bg-emerald-950/60 text-emerald-200 text-xs font-bold uppercase tracking-widest hover:bg-emerald-900/60 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          Done [Enter]
        </button>
      </div>
    </div>
  );
};

export default EddyCurrentGame;
