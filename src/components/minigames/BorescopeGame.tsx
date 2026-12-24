import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MinigameResult } from '../../data/minigames.ts';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

/**
 * Borescope stage inspection. The probe looks at the top of a compressor
 * stage while the blades are turned past the lens. Some blades carry damage
 * (a nick on the leading edge, a heat burn, a hairline crack). Stop when a
 * damaged blade sits inside the reticle. Missed blades and false stops both
 * count against you. Harder rounds turn faster and unevenly, the marks get
 * fainter and carbon streaks that are not damage start to show up.
 */

type Damage = 'nick' | 'burn' | 'crack';

interface Blade {
  id: number;
  /** Angle from the reticle (deg) at sweep 0. */
  init: number;
  /** The sweep value at which this blade is centred in the reticle. */
  cross: number;
  damage: Damage | null;
  decoy: boolean;
  /** 0..1, places the mark along the span. */
  seed: number;
}

interface Setup {
  blades: Blade[];
  pitch: number;
  /** Half-width of the reticle window in degrees. */
  window: number;
  /** Seconds for the full sweep at the base rate. */
  duration: number;
  wobble: number;
  opacity: number;
}

const CX = 150;
const CY = 560;
const R_ROOT = 300;
const R_TIP = 470;
const R_RET = 385;
const START = -40;
const SWEEP = 370;
const Y_ROOT = CY - R_ROOT;
const Y_TIP = CY - R_TIP;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const rad = (deg: number) => (deg * Math.PI) / 180;
const norm = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// eslint-disable-next-line react-refresh/only-export-components
export const buildBorescope = (difficulty: number, reducedMotion: boolean): Setup => {
  const d = clamp(difficulty, 0, 1);
  const n = Math.round(lerp(22, 30, d));
  const pitch = 360 / n;
  const blades: Blade[] = Array.from({ length: n }, (_, i) => {
    const init = START + i * pitch;
    return {
      id: i + 1,
      init,
      cross: init < 0 ? -init : 360 - init,
      damage: null,
      decoy: false,
      seed: Math.random(),
    };
  });
  // Damage only on blades that start well out of the reticle.
  const eligible = shuffle(blades.filter((b) => b.init < -pitch || b.init > 50));
  const damageCount = Math.round(lerp(3, 5, d));
  const kinds: Damage[] = ['nick', 'burn', 'crack'];
  eligible.slice(0, damageCount).forEach((b, i) => {
    b.damage = kinds[(i + Math.floor(Math.random() * 3)) % 3];
  });
  const decoys = d > 0.35 ? Math.round((d - 0.2) * 6) : 0;
  eligible.slice(damageCount, damageCount + decoys).forEach((b) => {
    b.decoy = true;
  });
  return {
    blades,
    pitch,
    window: pitch * lerp(0.42, 0.28, d),
    duration: lerp(22, 13, d) * (reducedMotion ? 1.25 : 1),
    wobble: 0.5 * d * (reducedMotion ? 0.5 : 1),
    opacity: lerp(0.95, 0.5, d),
  };
};

/** No misses and no false stops is perfect; a couple of slips still pass. */
// eslint-disable-next-line react-refresh/only-export-components
export const borescopeResult = (
  damaged: number,
  hits: number,
  falseStops: number
): MinigameResult => {
  const misses = damaged - hits;
  if (misses === 0 && falseStops === 0) return 'perfect';
  if (misses + falseStops <= 2 && hits >= Math.ceil(damaged / 2)) return 'good';
  return 'fail';
};

const edgeX = (y: number, hr: number, ht: number) =>
  CX + hr + ((ht - hr) * (Y_ROOT - y)) / (Y_ROOT - Y_TIP);

const BladeShape: React.FC<{ blade: Blade; pitch: number; opacity: number; logged: boolean }> = ({
  blade,
  pitch,
  opacity,
  logged,
}) => {
  const hr = R_ROOT * rad(pitch) * 0.32;
  const ht = R_TIP * rad(pitch) * 0.36;
  const path = `M ${CX - hr} ${Y_ROOT} L ${CX - ht} ${Y_TIP} Q ${CX} ${Y_TIP - 9} ${CX + ht} ${Y_TIP} L ${CX + hr} ${Y_ROOT} Z`;
  const markY = Y_TIP + 25 + blade.seed * 80;
  const xe = edgeX(markY, hr, ht);
  const shade = 0.82 + ((blade.id * 37) % 10) / 55;
  let mark: React.ReactNode = null;
  if (blade.damage === 'nick') {
    const s = 7;
    mark = (
      <polygon
        points={`${xe + 1},${markY - s} ${xe - s * 1.1},${markY} ${xe + 1},${markY + s * 0.8}`}
        fill="#040504"
        opacity={opacity}
      />
    );
  } else if (blade.damage === 'burn') {
    mark = (
      <ellipse
        cx={CX + ht * 0.15}
        cy={markY}
        rx={ht * 0.42}
        ry={20}
        fill="url(#bs-burn)"
        opacity={opacity}
      />
    );
  } else if (blade.damage === 'crack') {
    const x0 = edgeX(markY, hr, ht);
    mark = (
      <polyline
        points={`${x0},${markY} ${x0 - 5},${markY + 3} ${x0 - 9},${markY + 1} ${x0 - 14},${markY + 6} ${x0 - 19},${markY + 5}`}
        fill="none"
        stroke="#050505"
        strokeWidth={1.4}
        opacity={opacity}
      />
    );
  } else if (blade.decoy) {
    mark = (
      <rect
        x={CX - ht * 0.5}
        y={markY - 30}
        width={ht * 0.22}
        height={60}
        rx={3}
        fill="#1c1f1c"
        opacity={0.28}
      />
    );
  }
  return (
    <g transform={`rotate(${blade.init} ${CX} ${CY})`}>
      <path d={path} fill="url(#bs-blade)" opacity={shade} stroke="#2b302b" strokeWidth={0.8} />
      <line
        x1={CX + hr - 1}
        y1={Y_ROOT}
        x2={CX + ht - 1}
        y2={Y_TIP + 2}
        stroke="#d4dcd4"
        strokeWidth={1}
        opacity={0.35}
      />
      {mark}
      {logged && <rect x={CX - 8} y={Y_ROOT - 22} width={16} height={8} fill="#f59e0b" />}
    </g>
  );
};

type Flash = { kind: 'hit' | 'false' | 'miss'; text: string; key: number } | null;

const BorescopeGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const [setup] = useState(() => buildBorescope(difficulty, reducedMotion));
  const [logged, setLogged] = useState<number[]>([]);
  const [missed, setMissed] = useState<number[]>([]);
  const [falseStops, setFalseStops] = useState(0);
  const [flash, setFlash] = useState<Flash>(null);

  const sweepRef = useRef(0);
  const loggedRef = useRef(new Set<number>());
  const missedRef = useRef(new Set<number>());
  const falseRef = useRef(0);
  const doneRef = useRef(false);
  const rotorRef = useRef<SVGGElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const bladeNoRef = useRef<HTMLSpanElement>(null);
  const flashKey = useRef(0);
  const finishRef = useRef(onFinish);

  useEffect(() => {
    finishRef.current = onFinish;
  }, [onFinish]);

  const damagedCount = setup.blades.filter((b) => b.damage).length;

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    finishRef.current(borescopeResult(damagedCount, loggedRef.current.size, falseRef.current));
  }, [damagedCount]);

  const showFlash = (kind: 'hit' | 'false' | 'miss', text: string) => {
    flashKey.current += 1;
    setFlash({ kind, text, key: flashKey.current });
  };

  const stop = useCallback(() => {
    if (doneRef.current) return;
    const sweep = sweepRef.current;
    let best: Blade | null = null;
    let bestOff = Infinity;
    for (const b of setup.blades) {
      const off = Math.abs(norm(b.init + sweep));
      if (off <= setup.window && off < bestOff) {
        best = b;
        bestOff = off;
      }
    }
    if (best && loggedRef.current.has(best.id)) return; // already logged, no penalty
    if (best && best.damage && !missedRef.current.has(best.id)) {
      loggedRef.current.add(best.id);
      setLogged([...loggedRef.current]);
      showFlash(
        'hit',
        `BLADE ${String(best.id).padStart(2, '0')} · ${best.damage.toUpperCase()} LOGGED`
      );
      playSfx('/sounds/terminal_enter.mp3', 0.35);
    } else {
      falseRef.current += 1;
      setFalseStops(falseRef.current);
      showFlash(
        'false',
        best ? `BLADE ${String(best.id).padStart(2, '0')} · SERVICEABLE` : 'NO BLADE IN RETICLE'
      );
      playSfx('/sounds/digital_glitch.mp3', 0.25);
    }
  }, [setup]);

  // Motion loop.
  useEffect(() => {
    let raf = 0;
    let last = -1;
    let t = 0;
    const base = SWEEP / setup.duration;
    const tick = (ts: number) => {
      if (doneRef.current) return;
      const dt = last < 0 ? 0 : Math.min(0.05, Math.max(0, (ts - last) / 1000));
      last = ts;
      t += dt;
      const rate = base * (1 + setup.wobble * Math.sin(t * 1.9) * Math.sin(t * 0.7 + 1));
      sweepRef.current = Math.min(SWEEP, sweepRef.current + rate * dt);
      const sweep = sweepRef.current;
      rotorRef.current?.setAttribute('transform', `rotate(${sweep} ${CX} ${CY})`);
      if (progressRef.current) progressRef.current.style.width = `${(sweep / SWEEP) * 100}%`;
      let nearest = setup.blades[0];
      let nearOff = Infinity;
      for (const b of setup.blades) {
        const off = Math.abs(norm(b.init + sweep));
        if (off < nearOff) {
          nearOff = off;
          nearest = b;
        }
        if (
          b.damage &&
          !loggedRef.current.has(b.id) &&
          !missedRef.current.has(b.id) &&
          sweep - b.cross > setup.window
        ) {
          missedRef.current.add(b.id);
          setMissed([...missedRef.current]);
          showFlash('miss', `BLADE ${String(b.id).padStart(2, '0')} · DAMAGE MISSED`);
        }
      }
      if (bladeNoRef.current) bladeNoRef.current.textContent = String(nearest.id).padStart(2, '0');
      if (sweep >= SWEEP) {
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const cap = window.setTimeout(finish, (setup.duration * 2.2 + 3) * 1000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(cap);
    };
  }, [setup, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) stop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stop]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 650);
    return () => window.clearTimeout(id);
  }, [flash]);

  const wpx = R_RET * Math.tan(rad(setup.window));
  const ringColor =
    flash?.kind === 'hit'
      ? 'var(--ph-400)'
      : flash?.kind
        ? 'var(--danger-500)'
        : 'color-mix(in srgb, var(--ph-500) 35%, transparent)';

  return (
    <div className="flex flex-col sm:flex-row gap-4 items-center justify-center">
      <svg
        viewBox="0 0 300 300"
        className="w-[260px] h-[260px] shrink-0 cursor-crosshair touch-none"
        onPointerDown={(e) => {
          e.preventDefault();
          stop();
        }}
        role="img"
        aria-label="Borescope view of the compressor stage"
      >
        <defs>
          <linearGradient id="bs-blade" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#4b524b" />
            <stop offset="0.45" stopColor="#9aa49a" />
            <stop offset="0.7" stopColor="#b8c2b8" />
            <stop offset="1" stopColor="#5c645c" />
          </linearGradient>
          <radialGradient id="bs-burn">
            <stop offset="0" stopColor="#3b1a0a" />
            <stop offset="0.5" stopColor="#7c3a12" stopOpacity="0.75" />
            <stop offset="1" stopColor="#a16207" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="bs-vignette" cx="0.45" cy="0.42" r="0.6">
            <stop offset="0.45" stopColor="#000" stopOpacity="0" />
            <stop offset="0.85" stopColor="#000" stopOpacity="0.75" />
            <stop offset="1" stopColor="#000" stopOpacity="1" />
          </radialGradient>
          <radialGradient id="bs-lamp" cx="0.38" cy="0.3" r="0.5">
            <stop offset="0" stopColor="#f0fdf4" stopOpacity="0.18" />
            <stop offset="1" stopColor="#f0fdf4" stopOpacity="0" />
          </radialGradient>
          <clipPath id="bs-lens">
            <circle cx="150" cy="150" r="138" />
          </clipPath>
        </defs>
        <circle cx="150" cy="150" r="149" fill="#020302" stroke="#1f2a1f" strokeWidth="2" />
        <g clipPath="url(#bs-lens)">
          <rect x="0" y="0" width="300" height="300" fill="#0b0e0b" />
          <circle cx={CX} cy={CY} r={R_ROOT - 2} fill="#151915" />
          <g ref={rotorRef} transform={`rotate(0 ${CX} ${CY})`}>
            {setup.blades.map((b) => (
              <BladeShape
                key={b.id}
                blade={b}
                pitch={setup.pitch}
                opacity={setup.opacity}
                logged={logged.includes(b.id)}
              />
            ))}
          </g>
          <circle cx={CX} cy={CY} r={R_TIP + 6} fill="none" stroke="#000" strokeWidth="10" />
          <rect x="0" y="0" width="300" height="300" fill="url(#bs-lamp)" />
          {/* reticle */}
          <g stroke="#6ee7b7" strokeWidth="1.5" fill="none" opacity="0.9">
            <path d={`M ${CX - wpx + 8} 92 H ${CX - wpx} V 262 H ${CX - wpx + 8}`} />
            <path d={`M ${CX + wpx - 8} 92 H ${CX + wpx} V 262 H ${CX + wpx - 8}`} />
            <line x1={CX} y1="140" x2={CX} y2="150" />
            <line x1={CX} y1="200" x2={CX} y2="210" />
          </g>
          <rect x="0" y="0" width="300" height="300" fill="url(#bs-vignette)" />
        </g>
        <circle
          cx="150"
          cy="150"
          r="139"
          fill="none"
          stroke={ringColor}
          strokeWidth={flash ? 4 : 1.5}
        />
        {Array.from({ length: 36 }, (_, i) => (
          <line
            key={i}
            x1="150"
            y1="3"
            x2="150"
            y2={i % 3 === 0 ? 10 : 6}
            stroke="#3f4f3f"
            transform={`rotate(${i * 10} 150 150)`}
          />
        ))}
      </svg>

      <div className="flex flex-col gap-3 w-full max-w-[260px] text-xs uppercase tracking-widest">
        <div className="flex justify-between text-emerald-400">
          <span>Blade in view</span>
          <span ref={bladeNoRef} className="text-emerald-200 font-bold tabular-nums">
            --
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="border border-emerald-800 py-1">
            <div className="text-[9px] text-emerald-500">Logged</div>
            <div className="text-lg text-emerald-200 tabular-nums">{logged.length}</div>
          </div>
          <div className="border border-red-900 py-1">
            <div className="text-[9px] text-red-400">False</div>
            <div className="text-lg text-red-300 tabular-nums">{falseStops}</div>
          </div>
          <div className="border border-amber-900 py-1">
            <div className="text-[9px] text-amber-400">Missed</div>
            <div className="text-lg text-amber-300 tabular-nums">{missed.length}</div>
          </div>
        </div>
        <div className="h-1.5 bg-emerald-950 border border-emerald-900">
          <div ref={progressRef} className="h-full bg-emerald-500" style={{ width: '0%' }} />
        </div>
        <p
          className={`min-h-[2.5em] text-[11px] ${
            flash?.kind === 'hit'
              ? 'text-emerald-300'
              : flash?.kind
                ? 'text-red-400'
                : 'text-zinc-400'
          }`}
          aria-live="polite"
        >
          {flash?.text ?? 'Nicks · burns · cracks'}
        </p>
        <p className="text-[10px] text-zinc-400 normal-case tracking-normal">
          [Space] or tap the lens when a damaged blade sits between the brackets. Carbon streaks are
          not damage.
        </p>
      </div>
    </div>
  );
};

export default BorescopeGame;
