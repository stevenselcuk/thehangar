import React, { useEffect, useId, useState } from 'react';

const RESET_PHRASE = 'RESET';

/** Wipes the save behind a typed confirmation. Lives at the foot of the personnel file. */
const ResetGameSection: React.FC<{ onReset: () => void }> = ({ onReset }) => {
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const confirmId = useId();

  useEffect(() => {
    if (!confirming) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setConfirming(false);
        setTyped('');
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [confirming]);

  return (
    <section className="border border-red-900/70 bg-red-950/10 p-4">
      <h2 className="text-[10px] uppercase tracking-[0.25em] text-red-400 border-b border-red-900/50 pb-2 mb-3">
        Termination of Employment
      </h2>
      <p className="text-xs text-zinc-300 leading-relaxed mb-3">
        Wipe your save and start again from your first shift. Your file, progress, and everything
        you found will be lost. Display and audio settings are kept.
      </p>
      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="w-full py-2 border border-red-700 text-red-400 text-[11px] font-bold uppercase tracking-widest hover:bg-red-900/20 hover:text-red-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
        >
          [ Start a new game ]
        </button>
      ) : (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (typed.trim().toUpperCase() === RESET_PHRASE) onReset();
          }}
        >
          <label htmlFor={confirmId} className="block text-[11px] text-red-300">
            Type <span className="font-bold text-red-200">{RESET_PHRASE}</span> to confirm. This
            cannot be undone.
          </label>
          <input
            id={confirmId}
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className="w-full bg-black border border-red-800 text-red-200 px-3 py-2 text-sm tracking-widest uppercase focus:outline-none focus:border-red-500"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirming(false);
                setTyped('');
              }}
              className="flex-1 py-2 border border-zinc-700 text-zinc-300 text-[11px] uppercase tracking-widest hover:border-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={typed.trim().toUpperCase() !== RESET_PHRASE}
              className="flex-1 py-2 border border-red-600 bg-red-900/30 text-red-200 text-[11px] font-bold uppercase tracking-widest enabled:hover:bg-red-800/40 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            >
              Wipe &amp; restart
            </button>
          </div>
        </form>
      )}
    </section>
  );
};

export default ResetGameSection;
