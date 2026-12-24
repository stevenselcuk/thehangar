import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MinigameResult } from '../../data/minigames.ts';
import { MinigameBodyProps } from './types.ts';

interface Props {
  title: string;
  brief: string;
  /** Small line above the title, e.g. the tool or aircraft. */
  subject?: string;
  difficulty: number;
  Body: React.ComponentType<MinigameBodyProps>;
  onComplete: (result: MinigameResult) => void;
  /** Leaving before the round is decided. Omit to make the game mandatory. */
  onCancel?: () => void;
}

const RESULT_STYLE: Record<MinigameResult, { label: string; cls: string; sub: string }> = {
  perfect: {
    label: 'PERFECT',
    cls: 'text-emerald-300 border-emerald-400 shadow-[0_0_30px_rgba(16,185,129,0.35)]',
    sub: 'Rewards increased',
  },
  good: { label: 'PASS', cls: 'text-amber-300 border-amber-400', sub: 'Within tolerance' },
  fail: {
    label: 'FAIL',
    cls: 'text-red-400 border-red-500 shadow-[0_0_30px_rgba(239,68,68,0.3)]',
    sub: 'Rewards reduced',
  },
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const difficultyLabel = (d: number) =>
  d < 0.3 ? 'ROUTINE' : d < 0.55 ? 'DEMANDING' : d < 0.8 ? 'HAZARDOUS' : 'CRITICAL';

/**
 * Shared shell: intro card → the game body → a result stamp. Escape cancels
 * from the intro; once play starts the only way out is to finish.
 */
const MinigameFrame: React.FC<Props> = ({
  title,
  brief,
  subject,
  difficulty,
  Body,
  onComplete,
  onCancel,
}) => {
  const [phase, setPhase] = useState<'intro' | 'play' | 'result'>('intro');
  const [result, setResult] = useState<MinigameResult | null>(null);
  const [reducedMotion] = useState(prefersReducedMotion);
  const doneRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    startRef.current?.focus();
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const finish = useCallback(
    (r: MinigameResult) => {
      if (doneRef.current) return;
      doneRef.current = true;
      setResult(r);
      setPhase('result');
      timerRef.current = window.setTimeout(() => onComplete(r), reducedMotion ? 600 : 1100);
    },
    [onComplete, reducedMotion]
  );

  useEffect(() => {
    if (phase !== 'intro') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onCancel) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, onCancel]);

  const tier = difficultyLabel(difficulty);
  const tierCls =
    difficulty < 0.3
      ? 'text-emerald-400 border-emerald-700'
      : difficulty < 0.55
        ? 'text-amber-300 border-amber-700'
        : 'text-red-400 border-red-700';

  return (
    <div
      className="fixed inset-0 z-[2500] bg-black/85 backdrop-blur-[2px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="relative w-full max-w-[640px] border-2 border-emerald-800 bg-[#060906] shadow-[0_0_60px_rgba(0,0,0,0.9)] font-mono select-none">
        <div className="flex items-center justify-between border-b border-emerald-900/70 px-4 py-2 bg-emerald-950/20">
          <div className="min-w-0">
            {subject && (
              <p className="text-[9px] uppercase tracking-[0.3em] text-emerald-500 truncate">
                {subject}
              </p>
            )}
            <h2 className="text-sm md:text-base font-bold uppercase tracking-[0.2em] text-emerald-300">
              {title}
            </h2>
          </div>
          <span className={`text-[9px] tracking-[0.25em] border px-2 py-0.5 shrink-0 ${tierCls}`}>
            {tier}
          </span>
        </div>

        <div className="p-4 min-h-[300px] relative">
          {phase === 'intro' && (
            <div className="flex flex-col items-center justify-center text-center h-full min-h-[280px] gap-5">
              <p className="text-emerald-400 text-sm leading-relaxed max-w-md">{brief}</p>
              <div className="flex gap-3">
                {onCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="px-4 py-2 border border-zinc-700 text-zinc-300 text-xs uppercase tracking-widest hover:border-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    Back out [Esc]
                  </button>
                )}
                <button
                  ref={startRef}
                  type="button"
                  onClick={() => setPhase('play')}
                  className="px-6 py-2 border border-emerald-500 bg-emerald-950/60 text-emerald-200 text-xs font-bold uppercase tracking-widest hover:bg-emerald-900/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  [ Begin ]
                </button>
              </div>
              <p className="text-[10px] text-zinc-400">
                Perfect ×1.5 rewards · Fail ×0.35 rewards and costs sanity
              </p>
            </div>
          )}

          {phase !== 'intro' && (
            <div className={phase === 'result' ? 'pointer-events-none opacity-40' : ''}>
              <Body difficulty={difficulty} onFinish={finish} reducedMotion={reducedMotion} />
            </div>
          )}

          {phase === 'result' && result && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pointer-events-none">
              <div
                className={`border-4 px-6 py-2 text-3xl md:text-4xl font-black tracking-[0.3em] bg-black/80 ${reducedMotion ? '' : 'ob-stamp'} ${RESULT_STYLE[result].cls}`}
                role="status"
              >
                {RESULT_STYLE[result].label}
              </div>
              <p className="text-[10px] uppercase tracking-widest text-zinc-300 bg-black/70 px-2">
                {RESULT_STYLE[result].sub}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MinigameFrame;
