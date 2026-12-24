import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { MinigameResult } from '../../data/minigames.ts';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

/* Radiograph review: a weld seam on dark film. Real defects are dark and sit
 * inside the bright weld bead. Bright scratches, lone grain specks and marks
 * off the bead are artefacts. Every mark is permanent. */

const W = 560;
const H = 230;
const SEAM_Y = 115;
const SEAM_HALF = 24;

type DefectKind = 'porosity' | 'crack' | 'slag' | 'hand';
type DecoyKind = 'scratch' | 'speck' | 'crimp';

interface Pt {
  x: number;
  y: number;
}

interface Defect {
  id: number;
  kind: DefectKind;
  x: number;
  y: number;
  /** porosity dots, relative to x/y */
  dots?: { dx: number; dy: number; r: number }[];
  /** crack polyline, absolute */
  path?: Pt[];
  rx?: number;
  ry?: number;
  rot?: number;
}

interface Decoy {
  id: number;
  kind: DecoyKind;
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  r?: number;
  rot?: number;
  alpha: number;
}

interface Mark {
  x: number;
  y: number;
  hit: number | null;
}

interface Round {
  defects: Defect[];
  decoys: Decoy[];
  timeLimit: number;
  alpha: number;
  grain: number;
  seed: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const distToSegment = (p: Pt, a: Pt, b: Pt) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy || 1;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len, 0, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

/** True when a mark at p lands on the defect. Generous but not sloppy. */
const hitsDefect = (d: Defect, p: Pt): boolean => {
  if (d.kind === 'crack' && d.path) {
    for (let i = 0; i < d.path.length - 1; i++) {
      if (distToSegment(p, d.path[i], d.path[i + 1]) <= 9) return true;
    }
    return false;
  }
  const reach = d.kind === 'porosity' ? 15 : d.kind === 'hand' ? 22 : (d.rx ?? 10) + 7;
  return Math.hypot(p.x - d.x, p.y - d.y) <= reach;
};

const buildRound = (difficulty: number): Round => {
  const d = clamp(difficulty, 0, 1);
  const n = 3 + Math.round(d * 3);
  const decoyCount = 3 + Math.round(d * 7);
  const defects: Defect[] = [];
  const slot = (W - 80) / n;
  const order: DefectKind[] = ['porosity', 'crack', 'slag'];
  const uncanny = d > 0.25 && Math.random() < 0.08;
  const uncannySlot = uncanny ? Math.floor(Math.random() * n) : -1;

  for (let i = 0; i < n; i++) {
    const x = 40 + slot * (i + 0.5) + rand(-slot * 0.28, slot * 0.28);
    const y = SEAM_Y + rand(-SEAM_HALF * 0.45, SEAM_HALF * 0.45);
    const kind: DefectKind =
      i === uncannySlot
        ? 'hand'
        : i < 3
          ? order[(i + Math.floor(Math.random() * 3)) % 3]
          : order[Math.floor(Math.random() * 3)];
    const def: Defect = { id: i, kind, x, y };
    if (kind === 'porosity') {
      const count = 3 + Math.floor(Math.random() * 4);
      def.dots = Array.from({ length: count }, () => ({
        dx: rand(-8, 8),
        dy: rand(-6, 6),
        r: rand(1.4, 2.8) * (1 - d * 0.25),
      }));
    } else if (kind === 'crack') {
      const len = rand(34, 60);
      const ang = rand(-0.35, 0.35);
      const segs = 6;
      def.path = Array.from({ length: segs + 1 }, (_, k) => {
        const t = k / segs - 0.5;
        return {
          x: x + Math.cos(ang) * len * t + rand(-1.5, 1.5),
          y: clamp(
            y + Math.sin(ang) * len * t + rand(-2.6, 2.6),
            SEAM_Y - SEAM_HALF + 3,
            SEAM_Y + SEAM_HALF - 3
          ),
        };
      });
    } else if (kind === 'slag') {
      def.rx = rand(8, 13);
      def.ry = rand(2.5, 4.5);
      def.rot = rand(-18, 18);
    }
    defects.push(def);
  }

  const decoys: Decoy[] = [];
  const nearDefect = (x: number, y: number, gap: number) =>
    defects.some((df) => Math.hypot(df.x - x, df.y - y) < gap);
  for (let i = 0; i < decoyCount; i++) {
    const roll = Math.random();
    // Lone specks inside the bead are the mean decoy; they arrive with difficulty.
    const kind: DecoyKind =
      roll < 0.4 ? 'scratch' : roll < 0.4 + 0.15 + d * 0.3 ? 'speck' : 'crimp';
    if (kind === 'scratch') {
      const x = rand(20, W - 20);
      const len = rand(70, 190);
      const ang = rand(-1.3, 1.3);
      decoys.push({
        id: i,
        kind,
        x: x - Math.cos(ang) * len * 0.5,
        y: SEAM_Y - Math.sin(ang) * len * 0.5 + rand(-40, 40),
        x2: x + Math.cos(ang) * len * 0.5,
        y2: SEAM_Y + Math.sin(ang) * len * 0.5 + rand(-40, 40),
        alpha: rand(0.18, 0.42),
      });
    } else {
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 20; tries++) {
        x = rand(24, W - 24);
        y =
          kind === 'speck'
            ? SEAM_Y + rand(-SEAM_HALF * 0.6, SEAM_HALF * 0.6)
            : Math.random() < 0.5
              ? rand(18, SEAM_Y - SEAM_HALF - 10)
              : rand(SEAM_Y + SEAM_HALF + 10, H - 18);
        if (!nearDefect(x, y, 32)) break;
      }
      decoys.push({
        id: i,
        kind,
        x,
        y,
        r: kind === 'speck' ? rand(1.8, 2.8) : rand(6, 10),
        rot: rand(0, 360),
        alpha: rand(0.45, 0.8),
      });
    }
  }

  return {
    defects,
    decoys,
    timeLimit: lerp(24, 12, d),
    alpha: lerp(0.85, 0.36, d),
    grain: lerp(0.22, 0.5, d),
    seed: Math.floor(Math.random() * 1000),
  };
};

const scoreXray = (hits: number, total: number, falseMarks: number): MinigameResult => {
  const missed = total - hits;
  if (missed === 0 && falseMarks === 0) return 'perfect';
  if (missed + falseMarks <= 2 && hits >= Math.ceil(total * 0.6)) return 'good';
  return 'fail';
};

const DefectShape: React.FC<{ d: Defect; alpha: number }> = ({ d, alpha }) => {
  const fill = `rgba(6,10,9,${alpha})`;
  switch (d.kind) {
    case 'porosity':
      return (
        <g>
          {d.dots?.map((p, i) => (
            <circle key={i} cx={d.x + p.dx} cy={d.y + p.dy} r={p.r} fill={fill} />
          ))}
        </g>
      );
    case 'crack':
      return (
        <polyline
          points={d.path?.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke={fill}
          strokeWidth={1.2}
          strokeLinejoin="bevel"
        />
      );
    case 'slag':
      return (
        <ellipse
          cx={d.x}
          cy={d.y}
          rx={d.rx}
          ry={d.ry}
          fill={fill}
          transform={`rotate(${d.rot ?? 0} ${d.x} ${d.y})`}
        />
      );
    case 'hand': {
      const a = alpha * 0.8;
      const f = `rgba(6,10,9,${a})`;
      return (
        <g transform={`translate(${d.x} ${d.y + 4}) rotate(-8)`}>
          <ellipse cx={0} cy={4} rx={7} ry={8} fill={f} />
          {[-6, -2.5, 1, 4.5].map((fx, i) => (
            <ellipse
              key={i}
              cx={fx}
              cy={-8 - (i === 1 || i === 2 ? 2 : 0)}
              rx={1.5}
              ry={5}
              fill={f}
            />
          ))}
          <ellipse cx={8} cy={1} rx={1.6} ry={4} fill={f} transform="rotate(40 8 1)" />
        </g>
      );
    }
  }
};

const DecoyShape: React.FC<{ d: Decoy }> = ({ d }) => {
  if (d.kind === 'scratch') {
    return (
      <line
        x1={d.x}
        y1={d.y}
        x2={d.x2}
        y2={d.y2}
        stroke={`rgba(235,245,240,${d.alpha})`}
        strokeWidth={0.8}
      />
    );
  }
  if (d.kind === 'speck') {
    return <circle cx={d.x} cy={d.y} r={d.r} fill={`rgba(6,10,9,${d.alpha * 0.8})`} />;
  }
  // Crimp mark: a dark crescent off the bead, from handling the film.
  const r = d.r ?? 8;
  return (
    <path
      d={`M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0 A ${r * 0.8} ${r * 0.55} 0 0 0 ${-r} 0 Z`}
      fill={`rgba(4,6,6,${d.alpha})`}
      transform={`translate(${d.x} ${d.y}) rotate(${d.rot ?? 0})`}
    />
  );
};

const XrayGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const [round] = useState(() => buildRound(difficulty));
  const [marks, setMarks] = useState<Mark[]>([]);
  const [left, setLeft] = useState(round.timeLimit);
  const [done, setDone] = useState(false);
  const [cursor, setCursor] = useState<Pt>({ x: W / 2, y: SEAM_Y });
  const [showCursor, setShowCursor] = useState(false);
  const [flash, setFlash] = useState<{ ok: boolean; n: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const finishedRef = useRef(false);
  const marksRef = useRef<Mark[]>([]);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const hits = marks.filter((m) => m.hit !== null).length;
  const falseMarks = marks.length - hits;
  const total = round.defects.length;

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setDone(true);
    const m = marksRef.current;
    const h = m.filter((x) => x.hit !== null).length;
    onFinish(scoreXray(h, total, m.length - h));
  }, [onFinish, total]);

  useEffect(() => {
    rootRef.current?.focus();
  }, []);

  useEffect(() => {
    let raf = 0;
    let start: number | null = null;
    const tick = (t: number) => {
      if (finishedRef.current) return;
      if (start === null) start = t;
      const remain = round.timeLimit - (t - start) / 1000;
      setLeft(Math.max(0, remain));
      if (remain <= 0) {
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [round.timeLimit, finish]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 380);
    return () => window.clearTimeout(id);
  }, [flash]);

  const markAt = useCallback(
    (p: Pt) => {
      if (finishedRef.current) return;
      const current = marksRef.current;
      const taken = new Set(current.map((m) => m.hit));
      const target = round.defects.find((df) => !taken.has(df.id) && hitsDefect(df, p));
      if (!target && round.defects.some((df) => taken.has(df.id) && hitsDefect(df, p))) {
        return; // second mark on a flaw already called: ignore, no penalty
      }
      const next = [...current, { x: p.x, y: p.y, hit: target ? target.id : null }];
      marksRef.current = next;
      setMarks(next);
      setFlash((f) => ({ ok: !!target, n: (f?.n ?? 0) + 1 }));
      playSfx(target ? '/sounds/ui_click.mp3' : '/sounds/digital_glitch.mp3', target ? 0.35 : 0.25);
    },
    [round.defects]
  );

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    setShowCursor(false);
    markAt({ x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (finishedRef.current) return;
    const step = e.shiftKey ? 24 : 7;
    const move = (dx: number, dy: number) => {
      e.preventDefault();
      setShowCursor(true);
      setCursor((c) => ({ x: clamp(c.x + dx, 4, W - 4), y: clamp(c.y + dy, 4, H - 4) }));
    };
    switch (e.key) {
      case 'ArrowLeft':
        return move(-step, 0);
      case 'ArrowRight':
        return move(step, 0);
      case 'ArrowUp':
        return move(0, -step);
      case 'ArrowDown':
        return move(0, step);
      case ' ':
      case 'Enter':
        e.preventDefault();
        setShowCursor(true);
        markAt(cursor);
        return;
      case 'd':
      case 'D':
        e.preventDefault();
        finish();
        return;
    }
  };

  const urgent = left < 4;
  const pct = (left / round.timeLimit) * 100;

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="flex flex-col gap-2 outline-none focus-visible:ring-1 focus-visible:ring-emerald-500/60"
      aria-label="Radiograph. Arrow keys move the reticle, Space marks, D finishes."
    >
      <div className="flex items-center justify-between text-[10px] uppercase tracking-widest">
        <span className="text-zinc-300">
          Film RT-{round.seed.toString().padStart(3, '0')} · marks{' '}
          <span className="text-emerald-300">{hits}</span>
          {falseMarks > 0 && <span className="text-red-400"> · false {falseMarks}</span>}
        </span>
        <span className={urgent ? 'text-red-400 font-bold' : 'text-emerald-300'} aria-live="off">
          {left.toFixed(1)}s
        </span>
      </div>
      <div className="h-1 bg-zinc-900 border border-zinc-800">
        <div
          className={`h-full ${urgent ? 'bg-red-500' : 'bg-emerald-500'}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div
        className={`relative border border-zinc-700 bg-[#cfd8d3]/5 p-1 transition-shadow duration-200 ${
          flash
            ? flash.ok
              ? 'shadow-[0_0_14px_rgba(16,185,129,0.55)]'
              : 'shadow-[0_0_14px_rgba(239,68,68,0.6)]'
            : ''
        }`}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block cursor-crosshair touch-none"
          onPointerDown={onPointerDown}
          role="img"
          aria-label="Weld radiograph"
        >
          <defs>
            <filter id={`grain${uid}`} x="0" y="0" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.9"
                numOctaves={2}
                seed={round.seed}
                result="n"
              />
              <feColorMatrix type="saturate" values="0" />
              <feComponentTransfer>
                <feFuncA type="linear" slope={round.grain} />
              </feComponentTransfer>
            </filter>
            <linearGradient id={`bead${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1a2421" stopOpacity="0" />
              <stop offset="0.18" stopColor="#7d918a" />
              <stop offset="0.5" stopColor="#b9c9c2" />
              <stop offset="0.82" stopColor="#7d918a" />
              <stop offset="1" stopColor="#1a2421" stopOpacity="0" />
            </linearGradient>
            <radialGradient id={`light${uid}`} cx="0.5" cy="0.5" r="0.75">
              <stop offset="0" stopColor="#000" stopOpacity="0" />
              <stop offset="1" stopColor="#000" stopOpacity="0.6" />
            </radialGradient>
          </defs>

          <rect width={W} height={H} fill="#121a18" />
          {/* base metal */}
          <rect y={SEAM_Y - 70} width={W} height={140} fill="#26332f" opacity={0.7} />
          {/* weld bead with ripple */}
          <rect
            y={SEAM_Y - SEAM_HALF - 6}
            width={W}
            height={(SEAM_HALF + 6) * 2}
            fill={`url(#bead${uid})`}
          />
          {Array.from({ length: 46 }, (_, i) => (
            <path
              key={i}
              d={`M ${i * 12.5} ${SEAM_Y - SEAM_HALF + 4} q 7 ${SEAM_HALF - 4} 0 ${SEAM_HALF * 2 - 8}`}
              fill="none"
              stroke="rgba(230,240,235,0.07)"
              strokeWidth={2}
            />
          ))}

          {round.decoys.map((dc) => (
            <DecoyShape key={`c${dc.id}`} d={dc} />
          ))}
          {round.defects.map((df) => (
            <DefectShape key={`d${df.id}`} d={df} alpha={round.alpha} />
          ))}

          <rect width={W} height={H} filter={`url(#grain${uid})`} pointerEvents="none" />
          <rect width={W} height={H} fill={`url(#light${uid})`} pointerEvents="none" />
          {/* film edge perforation */}
          {Array.from({ length: 28 }, (_, i) => (
            <rect key={i} x={6 + i * 20} y={4} width={9} height={5} rx={1} fill="#050707" />
          ))}
          <text
            x={W - 8}
            y={H - 8}
            textAnchor="end"
            fontSize={9}
            fill="#a8b8b2"
            fontFamily="monospace"
          >
            IQI 2-2T · 220kV
          </text>

          {marks.map((m, i) =>
            m.hit !== null ? (
              <circle
                key={i}
                cx={m.x}
                cy={m.y}
                r={11}
                fill="none"
                stroke="#34d399"
                strokeWidth={1.6}
              />
            ) : (
              <g key={i} stroke="#f87171" strokeWidth={1.8}>
                <line x1={m.x - 6} y1={m.y - 6} x2={m.x + 6} y2={m.y + 6} />
                <line x1={m.x - 6} y1={m.y + 6} x2={m.x + 6} y2={m.y - 6} />
              </g>
            )
          )}

          {done &&
            round.defects
              .filter((df) => !marks.some((m) => m.hit === df.id))
              .map((df) => (
                <g key={`miss${df.id}`}>
                  <circle
                    cx={df.x}
                    cy={df.y}
                    r={df.kind === 'crack' ? 28 : 16}
                    fill="none"
                    stroke="#f87171"
                    strokeWidth={1.4}
                    strokeDasharray="4 3"
                  />
                  <text
                    x={df.x}
                    y={df.y - (df.kind === 'crack' ? 32 : 20)}
                    textAnchor="middle"
                    fontSize={9}
                    fill="#fca5a5"
                    fontFamily="monospace"
                  >
                    {df.kind === 'hand' ? '???' : 'MISSED'}
                  </text>
                </g>
              ))}

          {showCursor && !done && (
            <g stroke="#fbbf24" strokeWidth={1} fill="none" pointerEvents="none">
              <circle cx={cursor.x} cy={cursor.y} r={9} />
              <line x1={cursor.x - 15} y1={cursor.y} x2={cursor.x - 5} y2={cursor.y} />
              <line x1={cursor.x + 5} y1={cursor.y} x2={cursor.x + 15} y2={cursor.y} />
              <line x1={cursor.x} y1={cursor.y - 15} x2={cursor.x} y2={cursor.y - 5} />
              <line x1={cursor.x} y1={cursor.y + 5} x2={cursor.x} y2={cursor.y + 15} />
            </g>
          )}
        </svg>
        {flash && !reducedMotion && (
          <div
            key={flash.n}
            className={`pointer-events-none absolute inset-0 ${flash.ok ? 'bg-emerald-400/5' : 'bg-red-500/10'}`}
          />
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] leading-snug text-zinc-300 max-w-[70%]">
          Defects are <span className="text-zinc-100">dark</span> and{' '}
          <span className="text-zinc-100">inside the bead</span>: pore clusters, cracks, slag. Lone
          specks, bright scratches and marks off the bead are artefacts. Marks are permanent.
        </p>
        <button
          type="button"
          onClick={finish}
          disabled={done}
          className="px-4 py-1.5 border border-emerald-500 bg-emerald-950/60 text-emerald-200 text-xs font-bold uppercase tracking-widest hover:bg-emerald-900/60 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          Done [D]
        </button>
      </div>
    </div>
  );
};

export default XrayGame;
