import React from 'react';
import { ENDINGS } from '../data/endings.ts';
import { EndingId } from '../logic/storyState.ts';

interface EndingScreenProps {
  endingType: EndingId | 'TRY_AGAIN';
  /** One line per choice that shaped the run (logic/storyState). */
  epilogue?: string[];
  onReset: () => void;
}

const TRY_AGAIN = {
  title: 'SIMULATION RESET',
  color: 'text-zinc-500',
  borderColor: 'border-zinc-600',
  description: 'The timeline has collapsed. Attempting restoration...',
  bgColor: 'bg-zinc-950/20',
};

const EndingScreen: React.FC<EndingScreenProps> = ({ endingType, epilogue = [], onReset }) => {
  const content = endingType === 'TRY_AGAIN' ? TRY_AGAIN : ENDINGS[endingType];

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
