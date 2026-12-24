import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MinigameResult } from '../../data/minigames.ts';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

/**
 * Hardware sort. Loose parts drop onto the tray one at a time. Read the part
 * number on the front part and send it to its bin (click the bin or press
 * 1–4). The tray holds five; when a sixth arrives the oldest falls on the
 * floor. Parts come faster as the round goes on. Harder rounds add the screw
 * bin, hide the shape silhouette (number only) and lean on look-alike
 * numbers: AN960 is a washer, AN365 is a nut, AN3–AN8 are bolts.
 */

type Kind = 'bolt' | 'nut' | 'washer' | 'screw';

interface Part {
  id: number;
  pn: string;
  kind: Kind;
}

interface BinDef {
  kind: Kind;
  label: string;
  families: string;
}

const BINS: BinDef[] = [
  { kind: 'bolt', label: 'Bolts', families: 'AN3–AN8 · NAS6204' },
  { kind: 'nut', label: 'Nuts', families: 'MS21042 · AN365 · AN310' },
  { kind: 'washer', label: 'Washers', families: 'AN960 · NAS1149 · AN970' },
  { kind: 'screw', label: 'Screws', families: 'MS24693 · NAS1351 · AN526' },
];

const TRAY = 5;

const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const GENERATORS: Record<Kind, (() => string)[]> = {
  bolt: [
    () =>
      `AN${pick([3, 4, 5, 6, 7, 8])}-${pick([3, 4, 5, 6, 7, 10, 11, 12, 14, 16, 20])}${pick(['', 'A', 'A'])}`,
    () => `NAS${pick(['6203', '6204', '6205', '6206'])}-${pick([4, 6, 8, 10, 12])}`,
  ],
  nut: [
    () => `MS21042${pick(['-', 'L'])}${pick([3, 4, 5, 6])}`,
    () => `AN365-${pick(['428A', '524A', '624A', '1032A'])}`,
    () => `AN310-${pick([3, 4, 5, 6])}`,
  ],
  washer: [
    () => `AN960${pick(['-', 'C', 'PD'])}${pick([416, 516, 616, 10, 8])}${pick(['', 'L'])}`,
    () => `NAS1149F0${pick(['363', '463', '332', '563'])}P`,
    () => `AN970-${pick([3, 4, 5, 6])}`,
  ],
  screw: [
    () => `MS24693-S${pick([26, 28, 50, 274])}`,
    () => `NAS1351-${pick(['3', '4', '08'])}-${pick([6, 8, 12, 16])}P`,
    () => `AN526-${pick(['832R8', '1032R10', '632R6'])}`,
  ],
};

// eslint-disable-next-line react-refresh/only-export-components
export const buildPart = (id: number, binCount: number): Part => {
  const kind = BINS[Math.floor(Math.random() * binCount)].kind;
  return { id, kind, pn: pick(GENERATORS[kind])() };
};

// eslint-disable-next-line react-refresh/only-export-components
export const sortResult = (correct: number, errors: number, total: number): MinigameResult => {
  if (errors === 0 && correct === total) return 'perfect';
  if (errors <= 3 && correct >= Math.ceil(total * 0.7)) return 'good';
  return 'fail';
};

const PartIcon: React.FC<{ kind: Kind; size?: number }> = ({ kind, size = 34 }) => (
  <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
    <g fill="none" stroke="#a7b3a7" strokeWidth="2">
      {kind === 'bolt' && (
        <>
          <rect x="6" y="14" width="8" height="12" fill="#3f473f" />
          <rect x="14" y="17" width="22" height="6" />
          <path d="M26 17 v6 M29 17 v6 M32 17 v6" strokeWidth="1" />
        </>
      )}
      {kind === 'nut' && (
        <>
          <polygon points="20,5 33,12.5 33,27.5 20,35 7,27.5 7,12.5" fill="#3f473f" />
          <circle cx="20" cy="20" r="6" />
        </>
      )}
      {kind === 'washer' && (
        <>
          <circle cx="20" cy="20" r="14" fill="#3f473f" />
          <circle cx="20" cy="20" r="6" fill="#060906" />
        </>
      )}
      {kind === 'screw' && (
        <>
          <path d="M5 14 q5 -4 10 0 v12 q-5 4 -10 0 z" fill="#3f473f" />
          <path d="M9 17 v6" />
          <path d="M15 18 h20 l-2 4 h-18 z" />
          <path d="M20 18 l2 4 M25 18 l2 4 M30 18 l2 4" strokeWidth="1" />
        </>
      )}
    </g>
  </svg>
);

type BinFlash = { bin: number; ok: boolean; key: number } | null;

const HardwareSortGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const d = clamp(difficulty, 0, 1);
  const [cfg] = useState(() => ({
    binCount: d < 0.3 ? 3 : 4,
    total: Math.round(lerp(14, 22, d)),
    firstGap: lerp(1.7, 1.05, d) * (reducedMotion ? 1.15 : 1),
    showIcons: d < 0.5,
  }));
  const bins = BINS.slice(0, cfg.binCount);

  const [tray, setTray] = useState<Part[]>([]);
  const [stats, setStats] = useState({ correct: 0, wrong: 0, dropped: 0, spawned: 0 });
  const [flash, setFlash] = useState<BinFlash>(null);
  const [note, setNote] = useState('');

  const trayRef = useRef<Part[]>([]);
  const statsRef = useRef(stats);
  const doneRef = useRef(false);
  const finishRef = useRef(onFinish);
  const flashKey = useRef(0);

  useEffect(() => {
    finishRef.current = onFinish;
  }, [onFinish]);

  const commit = useCallback(() => {
    setTray([...trayRef.current]);
    setStats({ ...statsRef.current });
  }, []);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    const s = statsRef.current;
    const left = trayRef.current.length + (cfg.total - s.spawned);
    finishRef.current(sortResult(s.correct, s.wrong + s.dropped + left, cfg.total));
  }, [cfg]);

  const send = useCallback(
    (binIdx: number) => {
      if (doneRef.current) return;
      const part = trayRef.current[0];
      if (!part || binIdx >= cfg.binCount) return;
      trayRef.current = trayRef.current.slice(1);
      const ok = BINS[binIdx].kind === part.kind;
      if (ok) {
        statsRef.current.correct += 1;
        setNote('');
        playSfx('/sounds/terminal_keypress.mp3', 0.3);
      } else {
        statsRef.current.wrong += 1;
        const right = BINS.find((b) => b.kind === part.kind)!;
        setNote(`${part.pn} is a ${part.kind}. ${right.label} bin.`);
        playSfx('/sounds/digital_glitch.mp3', 0.25);
      }
      flashKey.current += 1;
      setFlash({ bin: binIdx, ok, key: flashKey.current });
      commit();
      if (statsRef.current.spawned >= cfg.total && trayRef.current.length === 0) finish();
    },
    [cfg, commit, finish]
  );

  // Arrival loop.
  useEffect(() => {
    let raf = 0;
    let last = -1;
    let gap = cfg.firstGap;
    let wait = 0.35;
    const tick = (ts: number) => {
      if (doneRef.current) return;
      const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, (ts - last) / 1000));
      last = ts;
      wait -= dt;
      if (wait <= 0 && statsRef.current.spawned < cfg.total) {
        statsRef.current.spawned += 1;
        const part = buildPart(statsRef.current.spawned, cfg.binCount);
        let next = [...trayRef.current, part];
        if (next.length > TRAY) {
          const fallen = next[0];
          next = next.slice(1);
          statsRef.current.dropped += 1;
          setNote(`${fallen.pn} rolled off the tray.`);
          playSfx('/sounds/shocked.mp3', 0.2);
        }
        trayRef.current = next;
        commit();
        gap = Math.max(0.45, gap * 0.955);
        wait = gap;
      }
      if (statsRef.current.spawned >= cfg.total && trayRef.current.length === 0) {
        finish();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // Hard stop: everything delivered plus a few seconds to clear the tray.
    let sum = 0.35;
    let g = cfg.firstGap;
    for (let i = 0; i < cfg.total; i++) {
      sum += g;
      g = Math.max(0.45, g * 0.955);
    }
    const cap = window.setTimeout(finish, (sum + 4) * 1000);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(cap);
    };
  }, [cfg, commit, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= cfg.binCount) {
        e.preventDefault();
        if (!e.repeat) send(n - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cfg, send]);

  useEffect(() => {
    if (!flash) return;
    const id = window.setTimeout(() => setFlash(null), 300);
    return () => window.clearTimeout(id);
  }, [flash]);

  const front = tray[0];
  const done = stats.correct + stats.wrong + stats.dropped;

  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="flex items-center justify-between text-[10px] uppercase tracking-widest">
        <span className="text-emerald-400">
          Sorted <span className="text-emerald-200 tabular-nums">{done}</span> / {cfg.total}
        </span>
        <span className="text-red-400">
          Errors <span className="tabular-nums">{stats.wrong + stats.dropped}</span>
        </span>
      </div>

      {/* Tray */}
      <div className="relative flex items-stretch gap-2 h-[92px] border-2 border-zinc-600 bg-[#0d100d] p-2 shadow-[inset_0_0_20px_rgba(0,0,0,0.8)]">
        {Array.from({ length: TRAY }, (_, i) => {
          const p = tray[i];
          const isFront = i === 0 && !!p;
          return (
            <div
              key={p ? p.id : `empty-${i}`}
              className={`flex-1 flex flex-col items-center justify-center gap-1 border ${
                isFront
                  ? 'border-emerald-400 bg-emerald-950/40'
                  : p
                    ? 'border-zinc-600 bg-zinc-900/60'
                    : 'border-dashed border-zinc-800'
              } ${p && !reducedMotion ? 'hs-drop' : ''} ${i === TRAY - 1 && p ? 'border-red-500' : ''}`}
            >
              {p && cfg.showIcons && <PartIcon kind={p.kind} size={isFront ? 32 : 24} />}
              {p && (
                <span
                  className={`font-bold tabular-nums ${isFront ? 'text-[13px] text-emerald-100' : 'text-[10px] text-zinc-300'}`}
                >
                  {p.pn}
                </span>
              )}
            </div>
          );
        })}
        {tray.length >= TRAY - 1 && (
          <span className="absolute -top-2 right-2 bg-[var(--bg)] px-1 text-[9px] tracking-widest text-red-400">
            TRAY FULL
          </span>
        )}
      </div>

      {/* Bins */}
      <div className={`grid gap-2 ${cfg.binCount === 3 ? 'grid-cols-3' : 'grid-cols-4'}`}>
        {bins.map((b, i) => {
          const f = flash && flash.bin === i ? flash : null;
          return (
            <button
              key={b.kind}
              type="button"
              onClick={() => send(i)}
              disabled={!front}
              className={`flex flex-col items-center gap-1 border-2 py-2 px-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                f
                  ? f.ok
                    ? 'border-emerald-400 bg-emerald-900/50'
                    : 'border-red-500 bg-red-950/60'
                  : 'border-emerald-800 hover:border-emerald-500'
              }`}
            >
              <span className="text-[10px] text-zinc-300">[{i + 1}]</span>
              <span className="text-sm font-bold uppercase tracking-widest text-emerald-200">
                {b.label}
              </span>
              <span className="text-[9px] text-zinc-300 leading-tight text-center">
                {b.families}
              </span>
            </button>
          );
        })}
      </div>
      <p className="min-h-[1.4em] text-[11px] text-red-400" aria-live="polite">
        {note}
      </p>
      <style>{`@keyframes hs-drop{0%{transform:translateY(-14px);opacity:0}100%{transform:none;opacity:1}}.hs-drop{animation:hs-drop 180ms ease-out}`}</style>
    </div>
  );
};

export default HardwareSortGame;
