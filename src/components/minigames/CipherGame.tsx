import React, { useCallback, useEffect, useRef, useState } from 'react';
import { playSfx } from '../../utils/sfx.ts';
import { MinigameBodyProps } from './types.ts';

const GLYPHS = ['◆', '▲', '●', '■', '✕', '⊕', '☍', '⌬'] as const;
const GLYPH_CLS = [
  'text-emerald-300',
  'text-amber-300',
  'text-sky-300',
  'text-zinc-100',
  'text-red-400',
  'text-lime-300',
  'text-fuchsia-300',
  'text-cyan-300',
];

export interface CipherSetup {
  symbols: number;
  length: number;
  guesses: number;
  duplicates: boolean;
  timeMs: number;
}

// eslint-disable-next-line react-refresh/only-export-components
export const cipherSetup = (difficulty: number): CipherSetup => {
  const d = Math.min(1, Math.max(0, difficulty));
  return {
    symbols: d < 0.4 ? 6 : d < 0.7 ? 7 : 8,
    length: d >= 0.8 ? 5 : 4,
    guesses: Math.round(8 - 2 * d),
    duplicates: d >= 0.5,
    timeMs: Math.round(150000 - 50000 * d),
  };
};

/** Mastermind scoring: exact = right glyph, right slot; near = right glyph, wrong slot. */
// eslint-disable-next-line react-refresh/only-export-components
export const scoreGuess = (key: number[], guess: number[]): { exact: number; near: number } => {
  let exact = 0;
  const kc = new Map<number, number>();
  const gc = new Map<number, number>();
  key.forEach((k, i) => {
    if (guess[i] === k) exact++;
    else {
      kc.set(k, (kc.get(k) ?? 0) + 1);
      gc.set(guess[i], (gc.get(guess[i]) ?? 0) + 1);
    }
  });
  let near = 0;
  gc.forEach((n, g) => (near += Math.min(n, kc.get(g) ?? 0)));
  return { exact, near };
};

const makeKey = (s: CipherSetup): number[] => {
  const pool = Array.from({ length: s.symbols }, (_, i) => i);
  const key: number[] = [];
  while (key.length < s.length) {
    const i = Math.floor(Math.random() * pool.length);
    key.push(pool[i]);
    if (!s.duplicates) pool.splice(i, 1);
  }
  return key;
};

interface Row {
  guess: number[];
  exact: number;
  near: number;
}

/** Mastermind against an encrypted AMM page. Number keys pick, Backspace, Enter. */
const CipherGame: React.FC<MinigameBodyProps> = ({ difficulty, onFinish, reducedMotion }) => {
  const [setup] = useState(() => cipherSetup(difficulty));
  const [key] = useState(() => makeKey(setup));
  const [rows, setRows] = useState<Row[]>([]);
  const [cur, setCur] = useState<number[]>([]);
  const [timeLeft, setTimeLeft] = useState(setup.timeMs);
  const [over, setOver] = useState<null | 'won' | 'lost'>(null);
  const doneRef = useRef(false);
  const perfectBy = Math.ceil(setup.guesses / 2) + 1;

  const finish = useCallback(
    (r: 'perfect' | 'good' | 'fail') => {
      if (doneRef.current) return;
      doneRef.current = true;
      onFinish(r);
    },
    [onFinish]
  );

  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      const left = Math.max(0, setup.timeMs - (Date.now() - start));
      setTimeLeft(left);
      if (left <= 0 && !doneRef.current) {
        window.clearInterval(id);
        setOver('lost');
        finish('fail');
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [setup.timeMs, finish]);

  const add = useCallback(
    (g: number) => {
      if (over || g < 0 || g >= setup.symbols) return;
      setCur((c) => (c.length >= setup.length ? c : [...c, g]));
      playSfx('/sounds/terminal_keypress.mp3', 0.2);
    },
    [over, setup]
  );

  const back = useCallback(() => {
    if (over) return;
    setCur((c) => c.slice(0, -1));
  }, [over]);

  const submit = useCallback(() => {
    if (over || cur.length !== setup.length) return;
    const sc = scoreGuess(key, cur);
    const next = [...rows, { guess: cur, ...sc }];
    setRows(next);
    setCur([]);
    if (sc.exact === setup.length) {
      setOver('won');
      playSfx('/sounds/level_up.mp3', 0.35);
      finish(next.length <= perfectBy ? 'perfect' : 'good');
    } else if (next.length >= setup.guesses) {
      setOver('lost');
      playSfx('/sounds/eldritch_whisper.mp3', 0.35);
      finish('fail');
    } else {
      playSfx('/sounds/terminal_enter.mp3', 0.25);
    }
  }, [over, cur, setup, key, rows, perfectBy, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[1-8]$/.test(e.key)) {
        e.preventDefault();
        add(Number(e.key) - 1);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        back();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [add, back, submit]);

  const glyph = (g: number, size = 'text-lg') => (
    <span className={`${size} leading-none ${GLYPH_CLS[g]}`} aria-label={`glyph ${g + 1}`}>
      {GLYPHS[g]}
    </span>
  );

  const secs = Math.ceil(timeLeft / 1000);
  const left = setup.guesses - rows.length;

  return (
    <div className="flex flex-col md:flex-row gap-4 text-xs">
      {/* Ledger of past attempts */}
      <div className="md:w-[54%] flex flex-col gap-1" aria-label="Attempts">
        <div className="flex justify-between uppercase tracking-widest text-[10px] text-zinc-300 mb-1">
          <span>Attempt log</span>
          <span>
            Perfect ≤ {perfectBy} · <span className="text-emerald-300">● exact</span>{' '}
            <span className="text-amber-300">○ misplaced</span>
          </span>
        </div>
        {Array.from({ length: setup.guesses }, (_, i) => {
          const r = rows[i];
          const active = i === rows.length && !over;
          return (
            <div
              key={i}
              className={`flex items-center gap-2 px-2 h-[26px] border ${
                active ? 'border-emerald-500 bg-emerald-950/40' : 'border-zinc-800 bg-black/40'
              } ${r && !reducedMotion && i === rows.length - 1 ? 'animate-[pulse_0.6s_ease-out_1]' : ''}`}
            >
              <span className="w-4 text-[10px] text-zinc-400 tabular-nums">{i + 1}</span>
              <span className="flex gap-2 flex-1">
                {Array.from({ length: setup.length }, (_, j) => {
                  const g = r ? r.guess[j] : active ? cur[j] : undefined;
                  return (
                    <span key={j} className="w-5 h-5 flex items-center justify-center">
                      {g !== undefined ? (
                        glyph(g, 'text-base')
                      ) : (
                        <span className="text-zinc-500">·</span>
                      )}
                    </span>
                  );
                })}
              </span>
              {r && (
                <span
                  className="flex gap-1 items-center"
                  aria-label={`${r.exact} exact, ${r.near} misplaced`}
                  role="img"
                >
                  {Array.from({ length: setup.length }, (_, j) => (
                    <span
                      key={j}
                      className={`w-2.5 h-2.5 rounded-full border ${
                        j < r.exact
                          ? 'bg-emerald-400 border-emerald-300'
                          : j < r.exact + r.near
                            ? 'border-amber-300'
                            : 'border-zinc-700'
                      }`}
                    />
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Input deck */}
      <div className="flex-1 flex flex-col gap-3">
        <div className="flex justify-between uppercase tracking-widest text-[10px]">
          <span className={left <= 2 ? 'text-red-400' : 'text-zinc-300'}>{left} attempts left</span>
          <span className={secs <= 20 ? 'text-red-400' : 'text-zinc-300'} role="timer">
            {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
          </span>
        </div>

        <div className="flex gap-2 justify-center" aria-label="Current guess" role="group">
          {Array.from({ length: setup.length }, (_, j) => (
            <button
              key={j}
              type="button"
              onClick={() => setCur((c) => c.slice(0, j))}
              disabled={!!over || cur[j] === undefined}
              aria-label={
                cur[j] !== undefined
                  ? `Slot ${j + 1}, glyph ${cur[j] + 1}, clear`
                  : `Slot ${j + 1} empty`
              }
              className={`w-10 h-10 flex items-center justify-center border-2 ${
                j === cur.length && !over ? 'border-emerald-400' : 'border-zinc-700'
              } bg-black/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400`}
            >
              {cur[j] !== undefined && glyph(cur[j], 'text-xl')}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {Array.from({ length: setup.symbols }, (_, g) => (
            <button
              key={g}
              type="button"
              onClick={() => add(g)}
              disabled={!!over}
              aria-label={`Glyph ${g + 1} ${GLYPHS[g]}`}
              className="relative h-10 border border-emerald-800 bg-emerald-950/30 hover:bg-emerald-900/40 hover:border-emerald-500 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50"
            >
              {glyph(g, 'text-xl')}
              <span className="absolute top-0.5 left-1 text-[9px] text-zinc-400">{g + 1}</span>
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={back}
            disabled={!!over || cur.length === 0}
            className="flex-1 py-1.5 border border-zinc-600 text-zinc-300 uppercase tracking-widest text-[10px] hover:border-zinc-400 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            ⌫ Back
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!!over || cur.length !== setup.length}
            className="flex-[2] py-1.5 border border-emerald-500 bg-emerald-950/60 text-emerald-200 font-bold uppercase tracking-widest text-[10px] hover:bg-emerald-900/60 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            Transmit ⏎
          </button>
        </div>
        <p className="text-[10px] text-zinc-400 leading-snug">
          {setup.duplicates ? 'Glyphs may repeat in the key.' : 'No glyph repeats in the key.'}{' '}
          {over === 'lost' && (
            <span className="text-red-400">Key was {key.map((g) => GLYPHS[g]).join(' ')}</span>
          )}
        </p>
      </div>
    </div>
  );
};

export default CipherGame;
