import React from 'react';

export const STEPS = [
  { id: 'NDA', label: 'NDA' },
  { id: 'IDENT', label: 'Identification' },
  { id: 'ISSUE', label: 'Issue' },
] as const;

export type OnboardingStep = (typeof STEPS)[number]['id'];

const StepIndicator: React.FC<{ current: OnboardingStep }> = ({ current }) => {
  const currentIndex = STEPS.findIndex((s) => s.id === current);
  return (
    <nav aria-label="Onboarding progress">
      <ol className="flex items-stretch gap-1 sm:gap-2 text-[10px] sm:text-xs uppercase tracking-widest font-mono">
        {STEPS.map((s, i) => {
          const state = i < currentIndex ? 'done' : i === currentIndex ? 'current' : 'todo';
          return (
            <li
              key={s.id}
              aria-current={state === 'current' ? 'step' : undefined}
              className={`flex-1 min-w-0 border-t-2 pt-2 transition-colors duration-300 ${
                state === 'current'
                  ? 'border-emerald-400 text-emerald-300'
                  : state === 'done'
                    ? 'border-emerald-600 text-emerald-500'
                    : 'border-zinc-700 text-zinc-400'
              }`}
            >
              <span className="block truncate">
                <span className="tabular-nums">{String(i + 1).padStart(2, '0')}</span> {s.label}
                {state === 'done' && (
                  <>
                    <span aria-hidden="true"> ✓</span>
                    <span className="sr-only"> (complete)</span>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

export default StepIndicator;
