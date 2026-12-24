import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

// Opening bits, clockwise.
const N = 1;
const E = 2;
const S = 4;
const W = 8;
const DIRS = [N, E, S, W] as const;
const DX: Record<number, number> = { [N]: 0, [E]: 1, [S]: 0, [W]: -1 };
const DY: Record<number, number> = { [N]: -1, [E]: 0, [S]: 1, [W]: 0 };
const OPP: Record<number, number> = { [N]: S, [E]: W, [S]: N, [W]: E };

/** Rotate an opening mask clockwise `r` quarter turns. */
const rotMask = (mask: number, r: number): number => {
  let m = mask;
  for (let i = 0; i < ((r % 4) + 4) % 4; i++) m = ((m << 1) | (m >> 3)) & 15;
  return m;
};

export interface AdirsTile {
  /** Opening mask at rotation 0. 0 = empty cell. */
  base: number;
  /** Rotation (quarter turns clockwise) that matches the built solution; null for decoys. */
  solution: number | null;
}

export interface AdirsBoard {
  cols: number;
  rows: number;
  tiles: AdirsTile[];
  /** Per channel: row of its source on the left edge and sink on the right edge. */
  channels: { source: number; sink: number }[];
}

type Rng = () => number;

const shuffled = <T,>(arr: readonly T[], rng: Rng): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// eslint-disable-next-line react-refresh/only-export-components
export const adirsSize = (difficulty: number) => ({
  cols: difficulty >= 0.5 ? 6 : 5,
  rows: difficulty >= 0.7 ? 5 : 4,
});

/** Random self-avoiding path from (0,sr) to (cols-1,tr) over free cells; null if none found fast. */
const findPath = (
  cols: number,
  rows: number,
  used: boolean[],
  sr: number,
  tr: number,
  rng: Rng
): number[] | null => {
  const start = sr * cols;
  const goal = tr * cols + cols - 1;
  if (used[start] || used[goal]) return null;
  const path = [start];
  const onPath = new Set(path);
  let budget = 4000;
  const dfs = (cell: number): boolean => {
    if (cell === goal) return true;
    if (--budget <= 0) return false;
    const x = cell % cols;
    const y = Math.floor(cell / cols);
    for (const d of shuffled(DIRS, rng)) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const n = ny * cols + nx;
      if (used[n] || onPath.has(n)) continue;
      path.push(n);
      onPath.add(n);
      if (dfs(n)) return true;
      path.pop();
      onPath.delete(n);
    }
    return false;
  };
  return dfs(start) ? path : null;
};

const dirBetween = (cols: number, a: number, b: number): number => {
  const dx = (b % cols) - (a % cols);
  const dy = Math.floor(b / cols) - Math.floor(a / cols);
  return dx === 1 ? E : dx === -1 ? W : dy === 1 ? S : N;
};

const STRAIGHT = N | S;
const ELBOW = N | E;

/** Base tile for a two-opening mask, and the rotation that yields that mask. */
const canon = (mask: number): { base: number; rot: number } => {
  for (const base of [STRAIGHT, ELBOW]) {
    for (let r = 0; r < 4; r++) if (rotMask(base, r) === mask) return { base, rot: r };
  }
  throw new Error(`bad mask ${mask}`);
};

/**
 * Builds a board whose solution is three non-crossing channel paths, then
 * fills the rest with decoy pipes (fewer, at low difficulty). Rotations are
 * left at the solution; scramble with `scrambleAdirs`.
 */
// eslint-disable-next-line react-refresh/only-export-components
export const generateAdirsBoard = (difficulty: number, rng: Rng = Math.random): AdirsBoard => {
  const { cols, rows } = adirsSize(difficulty);
  const minTurns = difficulty < 0.3 ? 2 : 4;
  let best: { paths: number[][]; channels: { source: number; sink: number }[] } | null = null;
  let bestTurns = -1;

  for (let attempt = 0; attempt < 80; attempt++) {
    const srcRows = shuffled(
      Array.from({ length: rows }, (_, i) => i),
      rng
    )
      .slice(0, 3)
      .sort((a, b) => a - b);
    const sinkRows = shuffled(
      Array.from({ length: rows }, (_, i) => i),
      rng
    )
      .slice(0, 3)
      .sort((a, b) => a - b);
    const used = new Array<boolean>(cols * rows).fill(false);
    // Keep the other channels' endpoints free while routing each one.
    const reserve = (on: boolean, skip: number) => {
      for (let c = 0; c < 3; c++) {
        if (c === skip) continue;
        used[srcRows[c] * cols] = on || used[srcRows[c] * cols];
        used[sinkRows[c] * cols + cols - 1] = on || used[sinkRows[c] * cols + cols - 1];
      }
    };
    const paths: number[][] = [];
    let ok = true;
    for (let c = 0; c < 3 && ok; c++) {
      const snapshot = [...used];
      reserve(true, c);
      const p = findPath(cols, rows, used, srcRows[c], sinkRows[c], rng);
      for (let i = 0; i < used.length; i++) used[i] = snapshot[i];
      if (!p) ok = false;
      else {
        p.forEach((cell) => (used[cell] = true));
        paths.push(p);
      }
    }
    if (!ok) continue;
    let turns = 0;
    for (const p of paths) {
      for (let i = 1; i < p.length - 1; i++) {
        if (dirBetween(cols, p[i - 1], p[i]) !== dirBetween(cols, p[i], p[i + 1])) turns++;
      }
    }
    if (turns > bestTurns) {
      bestTurns = turns;
      best = { paths, channels: srcRows.map((s, i) => ({ source: s, sink: sinkRows[i] })) };
    }
    if (turns >= minTurns) break;
  }

  if (!best) {
    // Straight lanes always route.
    best = {
      paths: [0, 1, 2].map((r) => Array.from({ length: cols }, (_, x) => r * cols + x)),
      channels: [0, 1, 2].map((r) => ({ source: r, sink: r })),
    };
  }

  const tiles: AdirsTile[] = Array.from({ length: cols * rows }, () => ({
    base: 0,
    solution: null,
  }));
  for (const p of best.paths) {
    p.forEach((cell, i) => {
      const inDir = i === 0 ? W : OPP[dirBetween(cols, p[i - 1], cell)];
      const outDir = i === p.length - 1 ? E : dirBetween(cols, cell, p[i + 1]);
      const { base, rot } = canon(inDir | outDir);
      tiles[cell] = { base, solution: rot };
    });
  }
  const decoyChance = 0.35 + 0.6 * difficulty;
  tiles.forEach((t, i) => {
    if (t.base === 0 && rng() < decoyChance)
      tiles[i] = { base: rng() < 0.5 ? STRAIGHT : ELBOW, solution: null };
  });
  return { cols, rows, tiles, channels: best.channels };
};

/** Clicks needed to bring a tile from `cur` to a rotation matching `target`, either direction. */
const clicksTo = (base: number, cur: number, target: number): number => {
  const k = (((target - cur) % 4) + 4) % 4;
  if (base === STRAIGHT) return k % 2;
  return Math.min(k, 4 - k);
};

/** Random rotations; the board never starts solved. Returns rotations and minimum clicks. */
// eslint-disable-next-line react-refresh/only-export-components
export const scrambleAdirs = (board: AdirsBoard, rng: Rng = Math.random) => {
  for (let tries = 0; tries < 50; tries++) {
    const rots = board.tiles.map((t) => (t.base ? Math.floor(rng() * 4) : 0));
    if (traceAdirs(board, rots).solved) continue;
    const minClicks = board.tiles.reduce(
      (n, t, i) => n + (t.solution === null ? 0 : clicksTo(t.base, rots[i], t.solution)),
      0
    );
    return { rots, minClicks };
  }
  // Fallback: knock every channel tile one step off.
  const rots = board.tiles.map((t) => (t.solution === null ? 0 : t.solution + 1));
  const minClicks = board.tiles.filter((t) => t.solution !== null).length;
  return { rots, minClicks };
};

/**
 * Follows each channel from its source. Returns the lit cells per channel and
 * whether every channel reaches its own sink.
 */
// eslint-disable-next-line react-refresh/only-export-components
export const traceAdirs = (board: AdirsBoard, rots: number[]) => {
  const { cols, rows, tiles } = board;
  const lit = new Map<number, number>();
  const reached: boolean[] = [];
  board.channels.forEach((ch, c) => {
    let x = 0;
    let y = ch.source;
    let from = W;
    let ok = false;
    for (let steps = 0; steps <= cols * rows; steps++) {
      const cell = y * cols + x;
      const mask = rotMask(tiles[cell].base, rots[cell]);
      if (!(mask & from)) break;
      if (lit.has(cell)) break;
      lit.set(cell, c);
      const out = mask & ~from;
      if (x === cols - 1 && out === E) {
        ok = y === ch.sink;
        break;
      }
      const nx = x + DX[out];
      const ny = y + DY[out];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) break;
      x = nx;
      y = ny;
      from = OPP[out];
    }
    reached.push(ok);
  });
  return { lit, reached, solved: reached.every(Boolean) };
};

const CHANNEL = [
  { name: 'IR1', color: 'var(--ph-400)', text: 'text-emerald-300' },
  { name: 'IR2', color: 'var(--warn-400)', text: 'text-amber-300' },
  { name: 'IR3', color: '#38bdf8', text: 'text-sky-300' },
];

const CELL = 48;

const PipeShape: React.FC<{ base: number; color: string; wide: boolean }> = ({
  base,
  color,
  wide,
}) => {
  const h = CELL / 2;
  const sw = wide ? 9 : 7;
  if (base === STRAIGHT)
    return (
      <line x1={h} y1={0} x2={h} y2={CELL} stroke={color} strokeWidth={sw} strokeLinecap="butt" />
    );
  return (
    <path
      d={`M ${h} 0 L ${h} ${h - 8} Q ${h} ${h} ${h + 8} ${h} L ${CELL} ${h}`}
      fill="none"
      stroke={color}
      strokeWidth={sw}
    />
  );
};

/** ADIRS alignment: rotate junctions so IR1–IR3 each run from source to their own sink. */
const AdirsGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const d = Math.min(1, Math.max(0, difficulty));
  const [board] = useState(() => generateAdirsBoard(d));
  const [start] = useState(() => scrambleAdirs(board));
  const [rots, setRots] = useState<number[]>(start.rots);
  const [clicks, setClicks] = useState(0);
  const [cursor, setCursor] = useState(0);
  const timeMs = Math.round(65000 - 25000 * d);
  const [timeLeft, setTimeLeft] = useState(timeMs);
  const [done, setDone] = useState(false);
  const doneRef = useRef(false);
  const startedAt = useRef(0);

  const trace = useMemo(() => traceAdirs(board, rots), [board, rots]);
  const slack = Math.max(3, Math.ceil(start.minClicks * 0.4));

  const finish = useCallback(
    (r: 'perfect' | 'good' | 'fail') => {
      if (doneRef.current) return;
      doneRef.current = true;
      setDone(true);
      onFinish(r);
    },
    [onFinish]
  );

  useEffect(() => {
    const t0 = Date.now();
    startedAt.current = t0;
    const id = window.setInterval(() => {
      const left = Math.max(0, timeMs - (Date.now() - t0));
      setTimeLeft(left);
      if (left <= 0) {
        window.clearInterval(id);
        playSfx('/sounds/alarm_siren.mp3', 0.25);
        finish('fail');
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [timeMs, finish]);

  const rotate = useCallback(
    (cell: number, dir: 1 | -1) => {
      if (doneRef.current || !board.tiles[cell].base) return;
      const n = [...rots];
      n[cell] += dir;
      const c = clicks + 1;
      setRots(n);
      setClicks(c);
      if (traceAdirs(board, n).solved) {
        const used = Date.now() - startedAt.current;
        playSfx('/sounds/level_up.mp3', 0.35);
        finish(used <= timeMs * 0.6 && c <= start.minClicks + slack ? 'perfect' : 'good');
      } else {
        playSfx('/sounds/ui_click.mp3', 0.2);
      }
    },
    [board, rots, clicks, finish, timeMs, start.minClicks, slack]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const { cols, rows } = board;
      const x = cursor % cols;
      const y = Math.floor(cursor / cols);
      let next = cursor;
      if (e.key === 'ArrowLeft' || e.key === 'a') next = y * cols + Math.max(0, x - 1);
      else if (e.key === 'ArrowRight' || e.key === 'd') next = y * cols + Math.min(cols - 1, x + 1);
      else if (e.key === 'ArrowUp' || e.key === 'w') next = Math.max(0, y - 1) * cols + x;
      else if (e.key === 'ArrowDown' || e.key === 's') next = Math.min(rows - 1, y + 1) * cols + x;
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'e') {
        e.preventDefault();
        rotate(cursor, e.shiftKey ? -1 : 1);
        return;
      } else if (e.key === 'q') {
        e.preventDefault();
        rotate(cursor, -1);
        return;
      } else return;
      e.preventDefault();
      setCursor(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [board, cursor, rotate]);

  const { cols, rows } = board;
  const W_ = cols * CELL;
  const H_ = rows * CELL;
  const PAD = 44;
  const secs = Math.ceil(timeLeft / 1000);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-widest">
        <span className="flex gap-3" role="status">
          {CHANNEL.map((c, i) => (
            <span key={c.name} className={trace.reached[i] ? c.text : 'text-zinc-400'}>
              {c.name} {trace.reached[i] ? 'ALIGN' : '----'}
            </span>
          ))}
        </span>
        <span className="text-zinc-300 tabular-nums">
          Turns {clicks} · <span className={secs <= 10 ? 'text-red-400' : ''}>{secs}s</span>
        </span>
      </div>
      <div className="h-1 bg-zinc-900 border border-zinc-800" aria-hidden="true">
        <div
          className={`h-full ${timeLeft / timeMs < 0.3 ? 'bg-red-500' : 'bg-emerald-500'}`}
          style={{ width: `${(timeLeft / timeMs) * 100}%` }}
        />
      </div>
      <svg
        viewBox={`0 0 ${W_ + PAD * 2} ${H_}`}
        className="w-full max-h-[250px]"
        role="grid"
        aria-label="ADIRS junction board"
        onContextMenu={(e) => e.preventDefault()}
      >
        {board.channels.map((ch, i) => (
          <g key={`src${i}`}>
            <text
              x={PAD - 10}
              y={ch.source * CELL + CELL / 2 + 4}
              textAnchor="end"
              fontSize="11"
              fontWeight="700"
              fill={CHANNEL[i].color}
            >
              {CHANNEL[i].name}
            </text>
            <rect
              x={PAD - 6}
              y={ch.source * CELL + CELL / 2 - 4.5}
              width={6}
              height={9}
              fill={CHANNEL[i].color}
            />
            <rect
              x={PAD + W_}
              y={ch.sink * CELL + CELL / 2 - 4.5}
              width={6}
              height={9}
              fill={trace.reached[i] ? CHANNEL[i].color : '#52525b'}
            />
            <text
              x={PAD + W_ + 10}
              y={ch.sink * CELL + CELL / 2 + 4}
              fontSize="11"
              fontWeight="700"
              fill={CHANNEL[i].color}
            >
              {CHANNEL[i].name}
            </text>
          </g>
        ))}
        {board.tiles.map((t, cell) => {
          const x = PAD + (cell % cols) * CELL;
          const y = Math.floor(cell / cols) * CELL;
          const ch = trace.lit.get(cell);
          const color = ch === undefined ? '#71717a' : CHANNEL[ch].color;
          const focused = cursor === cell && !done;
          return (
            <g
              key={cell}
              transform={`translate(${x} ${y})`}
              role="gridcell"
              aria-label={`Junction ${(cell % cols) + 1},${Math.floor(cell / cols) + 1}${
                ch !== undefined ? `, ${CHANNEL[ch].name}` : ''
              }`}
              onClick={() => {
                setCursor(cell);
                rotate(cell, 1);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setCursor(cell);
                rotate(cell, -1);
              }}
              className={t.base ? 'cursor-pointer' : ''}
            >
              <rect
                x={1}
                y={1}
                width={CELL - 2}
                height={CELL - 2}
                fill={t.base ? '#0b120d' : '#050705'}
                stroke={focused ? '#6ee7b7' : '#1f2a22'}
                strokeWidth={focused ? 2 : 1}
              />
              {t.base !== 0 && (
                <g
                  style={{
                    transform: `rotate(${rots[cell] * 90}deg)`,
                    transformOrigin: `${CELL / 2}px ${CELL / 2}px`,
                    transition: reducedMotion ? undefined : 'transform 120ms ease-out',
                  }}
                >
                  <PipeShape base={t.base} color={color} wide={ch !== undefined} />
                  <circle cx={CELL / 2} cy={CELL / 2} r={4} fill={color} />
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <p className="text-[10px] text-zinc-400 text-center">
        Click to turn · right-click turns back · arrows + Enter (Shift+Enter back) · par{' '}
        {start.minClicks}
      </p>
    </div>
  );
};

export default AdirsGame;
