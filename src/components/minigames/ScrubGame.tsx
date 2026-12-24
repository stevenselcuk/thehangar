import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MinigameResult } from '../../data/minigames.ts';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

/**
 * Containment scrub. A ULD wall is coated in dark residue. Drag to scrub (or
 * hold the arrow keys to move the brush). Only movement scrubs: holding still
 * does nothing. Thick patches need several passes, and the residue hardens as
 * the clock runs, so each pass does less. On hard rounds it also creeps back
 * into cleared spots next to what you left. Under the residue, something has
 * been written on the wall.
 */

const W = 560;
const H = 250;
const CELL = 8;
const COLS = W / CELL;
const ROWS = Math.ceil(H / CELL);
const KEY_SPEED = 380;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

interface Setup {
  thick: Float32Array;
  had: Uint8Array;
  initial: number;
  brush: number;
  seconds: number;
  creep: number;
}

// eslint-disable-next-line react-refresh/only-export-components
export const buildResidue = (difficulty: number, reducedMotion: boolean): Setup => {
  const d = clamp(difficulty, 0, 1);
  const thick = new Float32Array(COLS * ROWS);
  const blobs = Array.from({ length: Math.round(lerp(8, 12, d)) }, () => ({
    x: rand(20, W - 20),
    y: rand(15, H - 15),
    r: rand(40, 105),
    s: lerp(1.3, 2.3, d) * rand(0.6, 1.1),
  }));
  const maxTh = lerp(2.2, 4, d);
  const had = new Uint8Array(COLS * ROWS);
  let initial = 0;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const x = col * CELL + CELL / 2;
      const y = row * CELL + CELL / 2;
      let t = 0;
      for (const b of blobs) {
        const dd = (x - b.x) ** 2 + (y - b.y) ** 2;
        t += b.s * Math.exp(-dd / (2 * b.r * b.r));
      }
      t += rand(-0.15, 0.15);
      const i = row * COLS + col;
      if (t >= 0.35) {
        thick[i] = Math.min(maxTh, t);
        had[i] = 1;
        initial++;
      }
    }
  }
  return {
    thick,
    had,
    initial: Math.max(1, initial),
    brush: lerp(26, 19, d),
    seconds: lerp(20, 14, d) * (reducedMotion ? 1.15 : 1),
    creep: d > 0.5 ? Math.round((d - 0.45) * 10) : 0,
  };
};

// eslint-disable-next-line react-refresh/only-export-components
export const scrubResult = (cleaned: number): MinigameResult =>
  cleaned >= 0.95 ? 'perfect' : cleaned >= 0.75 ? 'good' : 'fail';

const drawWall = (ctx: CanvasRenderingContext2D) => {
  ctx.fillStyle = '#5b615b';
  ctx.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 28) {
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(x, 0, 3, H);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x + 14, 0, 2, H);
  }
  ctx.fillStyle = 'rgba(20,24,20,0.6)';
  for (let x = 10; x < W; x += 24) {
    ctx.beginPath();
    ctx.arc(x, 6, 1.6, 0, Math.PI * 2);
    ctx.arc(x, H - 6, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = 'bold 22px monospace';
  ctx.fillStyle = 'rgba(230,230,220,0.18)';
  ctx.fillText('AKE 12034 TH', 24, H - 22);
  // The writing. Loops and downstrokes in lines, like someone wrote fast.
  ctx.strokeStyle = 'rgba(120,24,20,0.5)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let line = 0; line < 4; line++) {
    const y0 = 50 + line * 46 + rand(-6, 6);
    let x = rand(30, 70);
    const end = rand(420, 520);
    while (x < end) {
      const letters = Math.floor(rand(3, 8));
      ctx.beginPath();
      ctx.moveTo(x, y0);
      for (let l = 0; l < letters; l++) {
        const w = rand(6, 11);
        const up = rand(6, 16) * (Math.random() < 0.2 ? 1.8 : 1);
        ctx.bezierCurveTo(x + w * 0.2, y0 - up, x + w * 0.9, y0 - up, x + w * 0.5, y0);
        ctx.bezierCurveTo(x + w * 0.3, y0 + rand(2, 5), x + w, y0 + 2, x + w, y0);
        x += w;
      }
      ctx.stroke();
      x += rand(10, 18);
    }
  }
};

const ScrubGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const [setup] = useState(() => buildResidue(difficulty, reducedMotion));
  const [cleanPct, setCleanPct] = useState(0);
  const [timeLeft, setTimeLeft] = useState(setup.seconds);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const brushRef = useRef({ x: W / 2, y: H / 2, visible: false });
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const keysRef = useRef(new Set<string>());
  const elapsedRef = useRef(0);
  const doneRef = useRef(false);
  const finishRef = useRef(onFinish);
  const scrubSfxAt = useRef(0);
  // Working copy of the residue grid; mutated in place by the brush and creep.
  const gridRef = useRef<Float32Array | null>(null);
  const grid = useCallback(() => {
    if (!gridRef.current) gridRef.current = setup.thick.slice();
    return gridRef.current;
  }, [setup]);

  useEffect(() => {
    finishRef.current = onFinish;
  }, [onFinish]);

  const cleanedFraction = useCallback(() => {
    let left = 0;
    const thick = grid();
    const { had } = setup;
    for (let i = 0; i < thick.length; i++) if (had[i] && thick[i] > 0.05) left++;
    return 1 - left / setup.initial;
  }, [setup, grid]);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    finishRef.current(scrubResult(cleanedFraction()));
  }, [cleanedFraction]);

  /** Scrub along a segment. Effect scales with distance moved. */
  const scrub = useCallback(
    (x0: number, y0: number, x1: number, y1: number, boost = 1) => {
      if (doneRef.current) return;
      const dist = Math.hypot(x1 - x0, y1 - y0);
      if (dist < 0.5) return;
      const hard = 1 - 0.45 * clamp(elapsedRef.current / setup.seconds, 0, 1);
      const steps = Math.max(1, Math.ceil(dist / 4));
      const per = (dist / steps / 26) * hard * boost;
      const r = setup.brush;
      const thick = grid();
      for (let s = 1; s <= steps; s++) {
        const cx = x0 + ((x1 - x0) * s) / steps;
        const cy = y0 + ((y1 - y0) * s) / steps;
        const c0 = Math.max(0, Math.floor((cx - r) / CELL));
        const c1 = Math.min(COLS - 1, Math.floor((cx + r) / CELL));
        const r0 = Math.max(0, Math.floor((cy - r) / CELL));
        const r1 = Math.min(ROWS - 1, Math.floor((cy + r) / CELL));
        for (let row = r0; row <= r1; row++) {
          for (let col = c0; col <= c1; col++) {
            const dx = col * CELL + CELL / 2 - cx;
            const dy = row * CELL + CELL / 2 - cy;
            const dd = Math.hypot(dx, dy);
            if (dd > r) continue;
            const i = row * COLS + col;
            if (thick[i] <= 0) continue;
            const fall = 1 - (dd / r) * 0.6;
            thick[i] = Math.max(0, thick[i] - per * fall);
          }
        }
      }
      const now = elapsedRef.current;
      if (now - scrubSfxAt.current > 0.35) {
        scrubSfxAt.current = now;
        playSfx('/sounds/action_generic.mp3', 0.08);
      }
    },
    [setup, grid]
  );

  // Render + timer loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    let base: HTMLCanvasElement | null = null;
    if (ctx) {
      base = document.createElement('canvas');
      base.width = W;
      base.height = H;
      const bctx = base.getContext('2d');
      if (bctx) drawWall(bctx);
      else base = null;
    }
    let raf = 0;
    let last = -1;
    let creepAcc = 0;
    let uiAcc = 1;
    const thick = grid();
    const { had } = setup;

    const tick = (ts: number) => {
      if (doneRef.current) return;
      const dt = last < 0 ? 0 : Math.min(0.05, Math.max(0, (ts - last) / 1000));
      last = ts;
      elapsedRef.current += dt;

      // Keyboard brush.
      const keys = keysRef.current;
      if (keys.size) {
        let vx = 0;
        let vy = 0;
        if (keys.has('ArrowLeft')) vx -= 1;
        if (keys.has('ArrowRight')) vx += 1;
        if (keys.has('ArrowUp')) vy -= 1;
        if (keys.has('ArrowDown')) vy += 1;
        const m = Math.hypot(vx, vy);
        if (m > 0) {
          const b = brushRef.current;
          const nx = clamp(b.x + (vx / m) * KEY_SPEED * dt, 0, W);
          const ny = clamp(b.y + (vy / m) * KEY_SPEED * dt, 0, H);
          scrub(b.x, b.y, nx, ny, 1.15);
          brushRef.current = { x: nx, y: ny, visible: true };
        }
      }

      // Creep back next to what is left.
      if (setup.creep) {
        creepAcc += dt;
        if (creepAcc >= 0.5) {
          creepAcc = 0;
          for (let n = 0; n < setup.creep * 4; n++) {
            const i = Math.floor(Math.random() * thick.length);
            if (!had[i] || thick[i] > 0.05) continue;
            const col = i % COLS;
            const nb = [i - 1, i + 1, i - COLS, i + COLS].filter(
              (j) => j >= 0 && j < thick.length && Math.abs((j % COLS) - col) <= 1
            );
            if (nb.some((j) => thick[j] > 0.6)) thick[i] = 0.45;
          }
        }
      }

      if (ctx) {
        if (base) ctx.drawImage(base, 0, 0);
        else {
          ctx.fillStyle = '#5b615b';
          ctx.fillRect(0, 0, W, H);
        }
        for (let i = 0; i < thick.length; i++) {
          const t = thick[i];
          if (t <= 0.02) continue;
          const a = Math.min(0.97, 0.3 + t * 0.32);
          ctx.fillStyle =
            t > 2.2 ? `rgba(14,16,9,${a})` : t > 1 ? `rgba(26,22,14,${a})` : `rgba(44,38,26,${a})`;
          ctx.fillRect((i % COLS) * CELL - 1, Math.floor(i / COLS) * CELL - 1, CELL + 2, CELL + 2);
        }
        const b = brushRef.current;
        if (b.visible) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, setup.brush, 0, Math.PI * 2);
          ctx.strokeStyle = dragRef.current || keys.size ? '#6ee7b7' : 'rgba(110,231,183,0.5)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      uiAcc += dt;
      const remaining = setup.seconds - elapsedRef.current;
      if (uiAcc >= 0.1) {
        uiAcc = 0;
        const frac = cleanedFraction();
        setCleanPct(frac);
        setTimeLeft(Math.max(0, remaining));
        if (frac >= 0.995) {
          finish();
          return;
        }
      }
      if (remaining <= 0) {
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const cap = window.setTimeout(finish, (setup.seconds + 2) * 1000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(cap);
    };
  }, [setup, grid, scrub, finish, cleanedFraction]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        keysRef.current.add(e.key);
      }
    };
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key);
    const blur = () => keysRef.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const toCanvas = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = rect.width ? W / rect.width : 1;
    const sy = rect.height ? H / rect.height : 1;
    return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
  };

  const pct = Math.round(cleanPct * 100);
  const timePct = (timeLeft / setup.seconds) * 100;

  return (
    <div className="flex flex-col gap-2 text-xs">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        className="w-full h-auto border-2 border-zinc-600 bg-[#2a2e2a] touch-none cursor-none"
        aria-label="Container wall covered in residue. Drag to scrub."
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          const p = toCanvas(e);
          dragRef.current = p;
          brushRef.current = { ...p, visible: true };
        }}
        onPointerMove={(e) => {
          const p = toCanvas(e);
          const prev = dragRef.current;
          if (prev) {
            scrub(prev.x, prev.y, p.x, p.y);
            dragRef.current = p;
          }
          brushRef.current = { ...p, visible: true };
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        onPointerLeave={() => {
          if (!dragRef.current) brushRef.current = { ...brushRef.current, visible: false };
        }}
      />
      <div className="flex items-center gap-3 text-[10px] uppercase tracking-widest">
        <span className="text-emerald-400 w-28">
          Clean <span className="text-emerald-200 tabular-nums">{pct}%</span>
        </span>
        <div className="flex-1 h-1.5 bg-emerald-950 border border-emerald-900 relative">
          <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
          <span className="absolute top-[-3px] h-3 w-px bg-amber-300" style={{ left: '75%' }} />
          <span className="absolute top-[-3px] h-3 w-px bg-emerald-200" style={{ left: '95%' }} />
        </div>
        <span
          className={`tabular-nums w-24 text-right ${timePct < 30 ? 'text-red-400' : 'text-amber-300'}`}
        >
          Sets in {timeLeft.toFixed(1)}s
        </span>
      </div>
      <p className="text-[10px] text-zinc-400">
        Drag to scrub, or hold the arrow keys. Thick patches need more passes. It gets harder to
        move the longer it sits.
      </p>
    </div>
  );
};

export default ScrubGame;
