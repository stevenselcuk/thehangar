import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { MinigameResult } from '../../data/minigames.ts';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

/* Dye penetrant, two stages.
 * 1. Dwell: wipe the excess penetrant inside the dwell window. The bench
 *    timer is old and lies; the gloss on the part dulls as the dye soaks in.
 * 2. Develop: red indications bloom out of the white developer. Mark them
 *    while they are sharp. Soft pink smudges and edge bleed are not defects. */

const W = 560;
const H = 220;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Pt {
  x: number;
  y: number;
}

interface Indication {
  id: number;
  kind: 'linear' | 'round';
  x: number;
  y: number;
  x2: number;
  y2: number;
  appear: number;
  bleed: number;
}

interface Smudge {
  x: number;
  y: number;
  r: number;
  a: number;
  appear: number;
}

type WipeGrade = 'perfect' | 'ok' | 'early' | 'late';

interface Setup {
  target: number;
  half: number;
  flakiness: number;
  devTime: number;
  growT: number;
  holes: Pt[];
  indications: Indication[];
  smudges: Smudge[];
}

const HOLES: Pt[] = [
  { x: 130, y: 110 },
  { x: 280, y: 80 },
  { x: 430, y: 110 },
];
const HOLE_R = 18;

const buildSetup = (difficulty: number): Setup => {
  const d = clamp(difficulty, 0, 1);
  const devTime = lerp(14, 10, d);
  const n = 3 + Math.round(d * 2);
  const bleedAfter = lerp(5.5, 3.2, d);
  const sites: Pt[] = [];
  const indications: Indication[] = [];
  for (let i = 0; i < n; i++) {
    let x = 0;
    let y = 0;
    let ang = 0;
    for (let tries = 0; tries < 40; tries++) {
      if (Math.random() < 0.65) {
        // radial crack off a hole edge
        const h = HOLES[Math.floor(Math.random() * HOLES.length)];
        ang = rand(0, Math.PI * 2);
        x = h.x + Math.cos(ang) * (HOLE_R + 6);
        y = h.y + Math.sin(ang) * (HOLE_R + 6);
      } else {
        // fillet / web area
        x = rand(125, 435);
        y = rand(152, 180);
        ang = rand(-0.4, 0.4) + Math.PI / 2;
      }
      if (sites.every((s) => Math.hypot(s.x - x, s.y - y) > 46) && y > 34 && y < H - 22) break;
    }
    sites.push({ x, y });
    const linear = Math.random() < 0.7;
    const len = linear ? rand(9, 16) : 0;
    const appear = rand(0.4, devTime * 0.5);
    indications.push({
      id: i,
      kind: linear ? 'linear' : 'round',
      x,
      y,
      x2: x + Math.cos(ang) * len,
      y2: y + Math.sin(ang) * len,
      appear,
      bleed: appear + bleedAfter,
    });
  }
  const smudges: Smudge[] = [];
  const m = 3 + Math.round(d * 4);
  for (let i = 0; i < m; i++) {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 40; tries++) {
      x = rand(60, W - 60);
      y = rand(40, H - 30);
      if (sites.every((s) => Math.hypot(s.x - x, s.y - y) > 34)) break;
    }
    smudges.push({
      x,
      y,
      r: rand(10, 22),
      a: rand(0.18, 0.3) + d * 0.15,
      appear: rand(0, devTime * 0.6),
    });
  }
  return {
    target: Math.round(rand(4.5, 6.5) * 10) / 10,
    half: lerp(1.1, 0.4, d),
    flakiness: lerp(0.2, 0.6, d),
    devTime,
    growT: lerp(2, 1.2, d),
    holes: HOLES,
    indications,
    smudges,
  };
};

const distToSegment = (p: Pt, a: Pt, b: Pt) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy || 1;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len, 0, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

const gradeWipe = (t: number, s: Setup): WipeGrade => {
  const off = t - s.target;
  if (Math.abs(off) <= s.half * 0.4) return 'perfect';
  if (Math.abs(off) <= s.half) return 'ok';
  return off < 0 ? 'early' : 'late';
};

interface Mark {
  x: number;
  y: number;
  hit: number | null;
  late: boolean;
}

const combine = (wipe: WipeGrade, setup: Setup, marks: Mark[]): MinigameResult => {
  const s1 = wipe === 'perfect' ? 2 : wipe === 'ok' ? 1 : 0;
  const hits = marks.filter((m) => m.hit !== null);
  const missed = setup.indications.length - hits.length;
  const late = hits.filter((m) => m.late).length;
  const falseMarks = marks.length - hits.length;
  const penalty = missed * 2 + falseMarks + late * 0.5;
  const s2 = penalty === 0 ? 2 : penalty <= 2 ? 1 : 0;
  if (s1 + s2 === 4) return 'perfect';
  if (s2 >= 1 && s1 + s2 >= 2) return 'good';
  return 'fail';
};

const PART_PATH =
  'M 40 40 L 520 40 Q 530 40 530 50 L 530 140 Q 530 150 520 150 L 470 150 Q 455 150 455 165 L 455 190 Q 455 200 445 200 L 115 200 Q 105 200 105 190 L 105 165 Q 105 150 90 150 L 40 150 Q 30 150 30 140 L 30 50 Q 30 40 40 40 Z';

const WIPE_TEXT: Record<WipeGrade, { label: string; cls: string }> = {
  perfect: { label: 'Clean wipe. Dwell on spec.', cls: 'text-emerald-300' },
  ok: { label: 'Wipe within tolerance.', cls: 'text-amber-300' },
  early: { label: 'Too early. The dye never got into the cracks.', cls: 'text-red-400' },
  late: { label: 'Too late. Penetrant dried on the surface.', cls: 'text-red-400' },
};

type Phase = 'dwell' | 'between' | 'develop' | 'done';

const DyePenetrantGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const [setup] = useState(() => buildSetup(difficulty));
  const [phase, setPhase] = useState<Phase>('dwell');
  const [now, setNow] = useState(0);
  const [readout, setReadout] = useState('0.0');
  const [wipe, setWipe] = useState<WipeGrade | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [cursor, setCursor] = useState<Pt>({ x: W / 2, y: H / 2 });
  const [showCursor, setShowCursor] = useState(false);
  const [flash, setFlash] = useState<{ ok: boolean; n: number } | null>(null);

  const phaseRef = useRef<Phase>('dwell');
  const nowRef = useRef(0);
  const wipeRef = useRef<WipeGrade | null>(null);
  const marksRef = useRef<Mark[]>([]);
  const finishedRef = useRef(false);
  const cursorRef = useRef(cursor);
  const svgRef = useRef<SVGSVGElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const finish = useCallback(() => {
    if (finishedRef.current || phaseRef.current !== 'develop') return;
    finishedRef.current = true;
    phaseRef.current = 'done';
    setPhase('done');
    onFinish(combine(wipeRef.current ?? 'late', setup, marksRef.current));
  }, [onFinish, setup]);

  const doWipe = useCallback(
    (t?: number) => {
      if (phaseRef.current !== 'dwell') return;
      const g = gradeWipe(t ?? nowRef.current, setup);
      wipeRef.current = g;
      setWipe(g);
      playSfx(
        g === 'early' || g === 'late' ? '/sounds/digital_glitch.mp3' : '/sounds/ui_click.mp3',
        0.35
      );
      phaseRef.current = 'between';
      nowRef.current = 0;
      setPhase('between');
    },
    [setup]
  );

  const markAt = useCallback(
    (p: Pt) => {
      if (phaseRef.current !== 'develop') return;
      const t = nowRef.current;
      const cur = marksRef.current;
      const taken = new Set(cur.map((m) => m.hit));
      const on = (ind: Indication) =>
        t >= ind.appear + 0.3 &&
        (ind.kind === 'linear'
          ? distToSegment(p, ind, { x: ind.x2, y: ind.y2 }) <= 11
          : Math.hypot(p.x - ind.x, p.y - ind.y) <= 14);
      const target = setup.indications.find((ind) => !taken.has(ind.id) && on(ind));
      if (!target && setup.indications.some((ind) => taken.has(ind.id) && on(ind))) return;
      const next = [
        ...cur,
        { x: p.x, y: p.y, hit: target ? target.id : null, late: !!target && t > target.bleed },
      ];
      marksRef.current = next;
      setMarks(next);
      setFlash((f) => ({ ok: !!target, n: (f?.n ?? 0) + 1 }));
      playSfx(target ? '/sounds/ui_click.mp3' : '/sounds/digital_glitch.mp3', target ? 0.35 : 0.25);
    },
    [setup]
  );

  // Clock for all stages + the lying timer readout.
  useEffect(() => {
    let raf = 0;
    let last: number | null = null;
    let seg = -1;
    let segMode: 'true' | 'freeze' | 'jump' | 'garbage' = 'true';
    let frozen = '0.0';
    let jump = 0;
    const tick = (ts: number) => {
      if (finishedRef.current) return;
      const dt = last === null ? 0 : Math.min(0.05, (ts - last) / 1000);
      last = ts;
      nowRef.current += dt;
      const t = nowRef.current;
      const p = phaseRef.current;
      if (p === 'dwell') {
        const s = Math.floor(t / 0.35);
        if (s !== seg) {
          seg = s;
          const r = Math.random();
          if (t < 0.7 || r > setup.flakiness) segMode = 'true';
          else {
            const k = Math.random();
            segMode = k < 0.4 ? 'freeze' : k < 0.8 ? 'jump' : 'garbage';
            jump = rand(-1.4, 1.4);
            frozen = Math.max(0, t - rand(0.3, 1.2)).toFixed(1);
          }
        }
        setReadout(
          segMode === 'true'
            ? t.toFixed(1)
            : segMode === 'freeze'
              ? frozen
              : segMode === 'jump'
                ? Math.max(0, t + jump).toFixed(1)
                : Math.random() < 0.5
                  ? '-.-'
                  : '8.8'
        );
        if (t > setup.target + setup.half + 2.5) doWipe(t);
      } else if (p === 'between') {
        if (t > (reducedMotion ? 1.1 : 1.6)) {
          phaseRef.current = 'develop';
          nowRef.current = 0;
          setPhase('develop');
        }
      } else if (p === 'develop') {
        if (t >= setup.devTime) {
          finish();
          return;
        }
      }
      setNow(nowRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [setup, doWipe, finish, reducedMotion]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const p = phaseRef.current;
      if (p === 'dwell' && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        if (!e.repeat) doWipe();
        return;
      }
      if (p !== 'develop') return;
      const step = e.shiftKey ? 24 : 7;
      const move = (dx: number, dy: number) => {
        e.preventDefault();
        setShowCursor(true);
        const c = cursorRef.current;
        const n = { x: clamp(c.x + dx, 4, W - 4), y: clamp(c.y + dy, 4, H - 4) };
        cursorRef.current = n;
        setCursor(n);
      };
      if (e.key === 'ArrowLeft') move(-step, 0);
      else if (e.key === 'ArrowRight') move(step, 0);
      else if (e.key === 'ArrowUp') move(0, -step);
      else if (e.key === 'ArrowDown') move(0, step);
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setShowCursor(true);
        if (!e.repeat) markAt(cursorRef.current);
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doWipe, markAt, finish]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 380);
    return () => window.clearTimeout(id);
  }, [flash]);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (phaseRef.current !== 'develop') return;
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    setShowCursor(false);
    markAt({ x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H });
  };

  const developing = phase === 'develop' || phase === 'done';
  const t = phase === 'done' ? setup.devTime : now;

  // Stage-1 coupling: an early wipe weakens indications, a late one hazes the part.
  const indStrength = wipe === 'early' ? 0.55 : 1;
  const haze = wipe === 'late' ? 0.22 : 0.06;

  // Dwell visuals: gloss fades linearly to matte at the target, then the film dries out.
  const dwellT = phase === 'dwell' ? now : 0;
  const gloss = clamp(1 - dwellT / setup.target, 0, 1);
  const dry = clamp((dwellT - setup.target - setup.half) / 1.5, 0, 1);

  const devLeft = Math.max(0, setup.devTime - t);
  const hits = marks.filter((m) => m.hit !== null).length;
  const falseMarks = marks.length - hits;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-[10px] uppercase tracking-widest">
        <span className="text-zinc-300">
          {developing ? (
            <>
              Stage 2 · Developer · marks <span className="text-emerald-300">{hits}</span>
              {falseMarks > 0 && <span className="text-red-400"> · false {falseMarks}</span>}
            </>
          ) : (
            <>
              Stage 1 · Dwell target{' '}
              <span className="text-zinc-100">
                {setup.target.toFixed(1)}s ±{setup.half.toFixed(1)}
              </span>
            </>
          )}
        </span>
        {developing && (
          <span className={devLeft < 3 ? 'text-red-400 font-bold' : 'text-emerald-300'}>
            {devLeft.toFixed(1)}s
          </span>
        )}
      </div>

      <div
        className={`relative border border-zinc-700 bg-[#0c0d0d] transition-shadow duration-200 ${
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
          className={`w-full h-auto block touch-none ${developing ? 'cursor-crosshair' : ''}`}
          onPointerDown={onPointerDown}
          role="img"
          aria-label={developing ? 'Part under developer' : 'Part with penetrant dwelling'}
        >
          <defs>
            <clipPath id={`part${uid}`}>
              <path d={PART_PATH} />
            </clipPath>
            <radialGradient id={`smudge${uid}`}>
              <stop offset="0" stopColor="#f43f5e" stopOpacity="0.7" />
              <stop offset="0.6" stopColor="#fb7185" stopOpacity="0.3" />
              <stop offset="1" stopColor="#fb7185" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`bleed${uid}`}>
              <stop offset="0" stopColor="#dc2626" stopOpacity="0.75" />
              <stop offset="1" stopColor="#f43f5e" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`gloss${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0.2" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.45" stopColor="#fff" stopOpacity="0.55" />
              <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <filter id={`dry${uid}`}>
              <feTurbulence type="turbulence" baseFrequency="0.08" numOctaves={2} seed={3} />
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0.35  0 0 0 0 0.05  0 0 0 0 0.05  0 0 0 -2.2 1.2"
              />
            </filter>
          </defs>

          {/* bench */}
          <rect width={W} height={H} fill="#111414" />
          {Array.from({ length: 12 }, (_, i) => (
            <line key={i} x1={i * 50} y1={0} x2={i * 50} y2={H} stroke="#1b2020" />
          ))}

          {/* part */}
          <path
            d={PART_PATH}
            fill={developing ? '#ecebe6' : '#b91c1c'}
            stroke={developing ? '#a8a29e' : '#7f1d1d'}
            strokeWidth={2}
          />
          {!developing && (
            <g clipPath={`url(#part${uid})`}>
              <rect
                x={0}
                y={0}
                width={W}
                height={H}
                fill={`url(#gloss${uid})`}
                opacity={gloss}
                transform={reducedMotion ? undefined : `translate(${(dwellT % 3) * 8 - 12} 0)`}
              />
              <rect width={W} height={H} filter={`url(#dry${uid})`} opacity={dry} />
            </g>
          )}

          {developing && (
            <g clipPath={`url(#part${uid})`}>
              <rect width={W} height={H} fill="#fb7185" opacity={haze} />
              {/* edge bleed-out along the outline: harmless */}
              <path
                d={PART_PATH}
                fill="none"
                stroke="#fb7185"
                strokeOpacity={clamp(t / 6, 0, 1) * 0.35}
                strokeWidth={7}
              />
              {setup.smudges.map((s, i) => {
                const a = clamp((t - s.appear) / 2.5, 0, 1) * s.a * (wipe === 'late' ? 1.4 : 1);
                return (
                  <circle
                    key={i}
                    cx={s.x}
                    cy={s.y}
                    r={s.r * (0.7 + 0.3 * clamp((t - s.appear) / 3, 0, 1))}
                    fill={`url(#smudge${uid})`}
                    opacity={a}
                  />
                );
              })}
              {setup.indications.map((ind) => {
                const grow = clamp((t - ind.appear) / setup.growT, 0, 1);
                if (grow <= 0) return null;
                const over = Math.max(0, t - ind.bleed);
                const spread = Math.min(26, 3 + over * 7);
                const core = grow * indStrength * clamp(1 - over / 2.5, 0.15, 1);
                return (
                  <g key={ind.id}>
                    {over > 0 && (
                      <circle
                        cx={(ind.x + ind.x2) / 2}
                        cy={(ind.y + ind.y2) / 2}
                        r={spread}
                        fill={`url(#bleed${uid})`}
                        opacity={indStrength * 0.8}
                      />
                    )}
                    {ind.kind === 'linear' ? (
                      <line
                        x1={ind.x}
                        y1={ind.y}
                        x2={ind.x + (ind.x2 - ind.x) * grow}
                        y2={ind.y + (ind.y2 - ind.y) * grow}
                        stroke="#dc2626"
                        strokeWidth={1.4 + over * 0.8}
                        strokeLinecap="round"
                        opacity={core}
                      />
                    ) : (
                      <circle
                        cx={ind.x}
                        cy={ind.y}
                        r={1.2 + grow * 1.6 + over}
                        fill="#dc2626"
                        opacity={core}
                      />
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* holes */}
          {setup.holes.map((h, i) => (
            <circle
              key={i}
              cx={h.x}
              cy={h.y}
              r={HOLE_R}
              fill="#111414"
              stroke={developing ? '#a8a29e' : '#7f1d1d'}
              strokeWidth={2}
            />
          ))}

          {marks.map((m, i) =>
            m.hit !== null ? (
              <circle
                key={i}
                cx={m.x}
                cy={m.y}
                r={12}
                fill="none"
                stroke={m.late ? '#d97706' : '#059669'}
                strokeWidth={2}
              />
            ) : (
              <g key={i} stroke="#b91c1c" strokeWidth={2}>
                <line x1={m.x - 6} y1={m.y - 6} x2={m.x + 6} y2={m.y + 6} />
                <line x1={m.x - 6} y1={m.y + 6} x2={m.x + 6} y2={m.y - 6} />
              </g>
            )
          )}

          {phase === 'done' &&
            setup.indications
              .filter((ind) => !marks.some((m) => m.hit === ind.id))
              .map((ind) => (
                <circle
                  key={`miss${ind.id}`}
                  cx={(ind.x + ind.x2) / 2}
                  cy={(ind.y + ind.y2) / 2}
                  r={16}
                  fill="none"
                  stroke="#1d4ed8"
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                />
              ))}

          {showCursor && phase === 'develop' && (
            <g stroke="#1d4ed8" strokeWidth={1.2} fill="none" pointerEvents="none">
              <circle cx={cursor.x} cy={cursor.y} r={9} />
              <line x1={cursor.x - 15} y1={cursor.y} x2={cursor.x - 5} y2={cursor.y} />
              <line x1={cursor.x + 5} y1={cursor.y} x2={cursor.x + 15} y2={cursor.y} />
              <line x1={cursor.x} y1={cursor.y - 15} x2={cursor.x} y2={cursor.y - 5} />
              <line x1={cursor.x} y1={cursor.y + 5} x2={cursor.x} y2={cursor.y + 15} />
            </g>
          )}
        </svg>

        {/* bench timer: old seven-segment unit, not to be trusted */}
        {phase === 'dwell' && (
          <div className="absolute top-2 right-2 border border-zinc-600 bg-black/85 px-2 py-1 text-right">
            <p className="text-[8px] tracking-[0.25em] text-zinc-400">DWELL</p>
            <p className="text-xl font-bold tabular-nums text-amber-300 leading-none">{readout}</p>
          </div>
        )}

        {phase === 'between' && wipe && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/70">
            <p className={`text-sm font-bold uppercase tracking-widest ${WIPE_TEXT[wipe].cls}`}>
              {WIPE_TEXT[wipe].label}
            </p>
            <p className="text-[10px] uppercase tracking-[0.3em] text-zinc-300">
              Applying developer…
            </p>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] leading-snug text-zinc-300 max-w-[70%]">
          {developing ? (
            <>
              Mark <span className="text-red-300">sharp red</span> indications before they bleed.
              Soft pink smudges and edge bleed are not defects. Arrows + Space, D = done.
            </>
          ) : (
            <>
              The bench timer flickers and sticks. The gloss dulls as the dye soaks in: matte means
              ready. Space = wipe.
            </>
          )}
        </p>
        {phase === 'dwell' && (
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => doWipe()}
            className="px-5 py-1.5 border border-red-500 bg-red-950/50 text-red-200 text-xs font-bold uppercase tracking-widest hover:bg-red-900/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            Wipe [Space]
          </button>
        )}
        {developing && (
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={finish}
            disabled={phase === 'done'}
            className="px-4 py-1.5 border border-emerald-500 bg-emerald-950/60 text-emerald-200 text-xs font-bold uppercase tracking-widest hover:bg-emerald-900/60 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            Done [D]
          </button>
        )}
      </div>
    </div>
  );
};

export default DyePenetrantGame;
