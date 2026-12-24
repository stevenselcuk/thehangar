import React, { useState } from 'react';
import { ENDINGS } from '../data/endings.ts';
import { Dossier, DossierEntry, DossierTone } from '../logic/dossier.ts';
import { EndingId } from '../logic/storyState.ts';

interface EndingScreenProps {
  endingType: EndingId | 'TRY_AGAIN';
  /** One line per choice that shaped the run (logic/storyState). */
  epilogue?: string[];
  /** The case file shown before the ending text (logic/dossier). */
  dossier?: Dossier;
  onReset: () => void;
}

const TRY_AGAIN = {
  title: 'SIMULATION RESET',
  color: 'text-zinc-400',
  borderColor: 'border-zinc-600',
  description: 'The timeline has collapsed. Attempting restoration...',
  bgColor: 'bg-zinc-950/20',
};

const TONE: Record<DossierTone, string> = {
  neutral: 'text-zinc-300',
  warn: 'text-amber-400',
  danger: 'text-red-400',
};

const Redacted: React.FC<{ text: string }> = ({ text }) => (
  <>
    <span aria-hidden="true" className="bg-zinc-700 text-transparent select-none">
      {text}
    </span>
    <span className="sr-only">Redacted</span>
  </>
);

const DossierRow: React.FC<{ entry: DossierEntry }> = ({ entry }) => (
  <li className="grid grid-cols-[minmax(0,11rem)_1fr] gap-3 py-1 border-b border-zinc-800/60">
    <span className="text-zinc-400 uppercase tracking-wider text-[10px] pt-0.5 truncate">
      {entry.redacted ? <Redacted text={entry.label} /> : entry.label}
    </span>
    <span className={TONE[entry.tone ?? 'neutral']}>
      {entry.redacted ? <Redacted text={entry.value} /> : entry.value}
    </span>
  </li>
);

const DossierPage: React.FC<{ dossier: Dossier; onContinue: () => void }> = ({
  dossier,
  onContinue,
}) => (
  <div className="fixed inset-0 z-[3000] bg-black flex items-center justify-center p-4 md:p-8 animate-[fadeIn_1.5s] overflow-y-auto">
    <div className="max-w-2xl w-full my-auto bg-zinc-950 border border-zinc-700 font-mono text-xs md:text-sm relative">
      <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-700 bg-black">
        <span className="text-zinc-400 uppercase tracking-[0.3em] text-[10px]">
          Personnel Review // Internal
        </span>
        <span className="text-zinc-300 tracking-widest">{dossier.caseNumber}</span>
      </div>

      <div
        aria-hidden="true"
        className="absolute right-6 top-14 rotate-[-12deg] border-2 border-red-500 text-red-400 px-3 py-1 text-xs font-black uppercase tracking-[0.3em] opacity-80 pointer-events-none"
      >
        Confidential
      </div>

      <div className="px-5 py-5 space-y-5">
        <h2 className="text-emerald-400 font-black uppercase tracking-[0.25em] text-base md:text-lg">
          Case File
        </h2>
        {dossier.sections.map((section) => (
          <section key={section.heading}>
            <h3 className="text-amber-500 uppercase tracking-[0.2em] text-[10px] font-bold mb-1">
              § {section.heading}
            </h3>
            <ul>
              {section.entries.map((entry, i) => (
                <DossierRow key={`${section.heading}-${i}`} entry={entry} />
              ))}
            </ul>
          </section>
        ))}
        <p className="text-zinc-400 text-[10px] uppercase tracking-widest pt-2">
          Distribution: need-to-know. Do not discuss on the hangar floor.
        </p>
      </div>

      <div className="px-5 py-4 border-t border-zinc-700 flex justify-end">
        <button
          onClick={onContinue}
          autoFocus
          className="px-6 py-2 bg-black border-2 border-emerald-600 text-emerald-400 font-bold uppercase tracking-widest hover:bg-emerald-950/40 transition-all"
        >
          Continue
        </button>
      </div>
    </div>
  </div>
);

const EndingScreen: React.FC<EndingScreenProps> = ({
  endingType,
  epilogue = [],
  dossier,
  onReset,
}) => {
  const content = endingType === 'TRY_AGAIN' ? TRY_AGAIN : ENDINGS[endingType];
  const [showDossier, setShowDossier] = useState(Boolean(dossier) && endingType !== 'TRY_AGAIN');

  if (dossier && showDossier) {
    return <DossierPage dossier={dossier} onContinue={() => setShowDossier(false)} />;
  }

  return (
    <div className="fixed inset-0 z-[3000] bg-black flex items-center justify-center p-8 animate-[fadeIn_2s]">
      <div
        className={`max-w-2xl w-full p-8 border-4 ${content.borderColor} ${content.bgColor} backdrop-blur-md relative`}
      >
        <div
          className={`absolute -top-6 left-1/2 -translate-x-1/2 bg-black px-6 py-2 border-2 ${content.borderColor}`}
        >
          <h1
            className={`text-2xl md:text-4xl font-black uppercase tracking-widest ${content.color} flicker`}
          >
            {content.title}
          </h1>
        </div>

        <div className="mt-8 text-center space-y-8">
          <p className={`text-lg md:text-xl leading-relaxed ${content.color} opacity-90`}>
            "{content.description}"
          </p>

          {epilogue.length > 0 && (
            <ul
              className={`pt-6 border-t border-white/10 space-y-2 text-sm ${content.color} opacity-70`}
            >
              {epilogue.map((line) => (
                <li key={line}>· {line}</li>
              ))}
            </ul>
          )}

          <div className="pt-8 border-t border-white/10">
            <button
              onClick={onReset}
              className={`px-8 py-3 bg-black border-2 ${content.borderColor} ${content.color} font-bold uppercase tracking-widest hover:bg-white/10 transition-all`}
            >
              Start New Shift
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EndingScreen;
