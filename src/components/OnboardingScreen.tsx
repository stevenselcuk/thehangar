/**
 * OnboardingScreen - First-time player experience
 *
 * One-time view shown at Level 0 for players who haven't completed onboarding.
 *
 * Sequence:
 * 01 NDA            – read the agreement, sign it by typing your full legal name
 * 02 IDENTIFICATION – the terminal confirms the record (initials derived from the name)
 * 03 ISSUE          – the ID card prints, gets stamped, BEGIN SHIFT
 *
 * After completion, sets storyFlags.onboardingComplete = true
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameReducerAction } from '../state/gameReducer.ts';
import { GameState } from '../types.ts';
import IdCard from './onboarding/IdCard.tsx';
import { deriveInitials, NAME_MAX, normalizeName, validateName } from './onboarding/identity.ts';
import StepIndicator, { OnboardingStep } from './onboarding/StepIndicator.tsx';
import TypeLine from './onboarding/TypeLine.tsx';
import { useReducedMotion } from './onboarding/useReducedMotion.ts';

interface OnboardingScreenProps {
  gameState: GameState;
  dispatch: React.Dispatch<GameReducerAction>;
}

const STEP_OUT_MS = 220;
const PRINT_DONE_MS = 1500; // card print (1.1s) + stamp (1.2s delay + 0.3s)

const FOCUS_RING =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300';

const PRIMARY_BTN = `w-full py-3 sm:py-4 font-bold uppercase tracking-widest text-sm border-2 transition-colors duration-150 ${FOCUS_RING}`;
const PRIMARY_ON =
  'bg-emerald-950 text-emerald-200 border-emerald-500 hover:bg-emerald-900 hover:text-emerald-50 hover:border-emerald-300';
const PRIMARY_OFF = 'bg-black text-zinc-500 border-zinc-800 cursor-not-allowed';

const reveal = (ms: number) => ({ '--ob-delay': `${ms}ms` }) as React.CSSProperties;

const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ gameState, dispatch }) => {
  const reducedMotion = useReducedMotion();
  const [step, setStep] = useState<OnboardingStep>('NDA');
  const [leaving, setLeaving] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [printed, setPrinted] = useState(false);
  const beginRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Generate employee ID once on initial render (lazy initializer is allowed)
  const [employeeId] = useState(() =>
    Math.floor(Math.random() * 999)
      .toString()
      .padStart(3, '0')
  );
  const techId = `TECH-${employeeId}`;
  const initials = deriveInitials(name);

  // Every timeout goes through schedule() so unmount clears them all.
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);
  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);

  const goTo = useCallback(
    (next: OnboardingStep) => {
      if (reducedMotion) {
        setStep(next);
        return;
      }
      setLeaving(true);
      schedule(() => {
        setStep(next);
        setLeaving(false);
      }, STEP_OUT_MS);
    },
    [reducedMotion, schedule]
  );

  // ISSUE: wait for the card to print, then hand focus to BEGIN SHIFT.
  useEffect(() => {
    if (step !== 'ISSUE') return;
    const id = setTimeout(
      () => {
        setPrinted(true);
        beginRef.current?.focus();
      },
      reducedMotion ? 0 : PRINT_DONE_MS
    );
    return () => clearTimeout(id);
  }, [step, reducedMotion]);

  const completeOnboarding = () => {
    dispatch({
      type: 'UPDATE_STATE',
      payload: {
        playerName: name || 'Unknown Tech',
        employeeId: techId,
        // UPDATE_STATE merges at the root only: pass every flag, or the rest are wiped.
        flags: {
          ...gameState.flags,
          storyFlags: { ...gameState.flags.storyFlags, onboardingComplete: true },
        },
      },
    });
  };

  const handleSign = (e: React.FormEvent) => {
    e.preventDefault();
    if (leaving) return;
    const problem = validateName(nameInput);
    if (problem) {
      setError(problem);
      const el = inputRef.current;
      el?.focus();
      if (!reducedMotion && typeof el?.animate === 'function') {
        el.animate(
          [
            { transform: 'translateX(0)' },
            { transform: 'translateX(-5px)' },
            { transform: 'translateX(5px)' },
            { transform: 'translateX(0)' },
          ],
          { duration: 220, iterations: 2 }
        );
      }
      return;
    }
    setError(null);
    setName(normalizeName(nameInput));
    goTo('IDENT');
  };

  const nameValid = validateName(nameInput) === null;
  const trimmedLength = normalizeName(nameInput).length;

  const renderNda = () => (
    <form onSubmit={handleSign} noValidate className="space-y-5">
      <div className="space-y-1 text-xs sm:text-sm text-emerald-400">
        <TypeLine text="> W&M PERSONNEL TERMINAL // SESSION OPEN" speed={14} />
        <TypeLine
          text="> LOADING FORM NDA-7B ... CONFIDENTIALITY AGREEMENT"
          delay={reducedMotion ? 0 : 600}
          speed={14}
          className="text-emerald-500"
        />
      </div>

      <div
        className="ob-reveal space-y-3 text-emerald-400 text-sm leading-relaxed max-h-[38vh] sm:max-h-64 overflow-y-auto pr-2 border-l-2 border-emerald-700 pl-4"
        style={reveal(250)}
        tabIndex={0}
        aria-label="Confidentiality agreement text"
      >
        <p>
          By signing below, you acknowledge that all information, procedures, anomalies,
          manifestations, temporal disturbances, and "incidents" witnessed during your employment
          are considered CLASSIFIED.
        </p>
        <p>You agree to not discuss, document, photograph, or remember details pertaining to:</p>
        <ul className="list-disc list-inside space-y-1 text-emerald-500">
          <li>Unscheduled aircraft arrivals (especially those without registration)</li>
          <li>Personnel in charcoal grey suits</li>
          <li>Components marked with symbols not found in any maintenance manual</li>
          <li>The door behind the component cage</li>
          <li>The sounds from Storage 4C</li>
        </ul>
        <p className="text-emerald-500 text-xs">
          Violation of this agreement may result in termination, reassignment, or [REDACTED].
        </p>
      </div>

      <div className="ob-reveal space-y-2 pt-1" style={reveal(400)}>
        <label
          htmlFor="ob-name"
          className="flex items-baseline justify-between text-emerald-400 text-xs font-bold uppercase tracking-widest"
        >
          <span>Full legal name</span>
          <span
            className={`tabular-nums font-normal ${trimmedLength > NAME_MAX ? 'text-red-400' : 'text-emerald-500'}`}
            aria-hidden="true"
          >
            {trimmedLength}/{NAME_MAX}
          </span>
        </label>
        <input
          id="ob-name"
          ref={inputRef}
          type="text"
          value={nameInput}
          onChange={(e) => {
            setNameInput(e.target.value);
            if (error) setError(null);
          }}
          autoFocus
          autoComplete="name"
          spellCheck={false}
          maxLength={NAME_MAX + 8}
          placeholder="e.g. Alex Morgan"
          aria-invalid={error ? true : undefined}
          aria-describedby="ob-name-hint"
          className={`w-full bg-[#050505] border-b-2 text-emerald-200 text-lg sm:text-xl tracking-wider px-3 py-3 placeholder:text-zinc-500 transition-colors focus:outline-none focus:bg-emerald-950/30 ${
            error ? 'border-red-500' : 'border-emerald-600 focus:border-emerald-300'
          }`}
        />

        <p
          id="ob-name-hint"
          aria-live="polite"
          className={`text-xs ${error ? 'text-red-400' : 'text-emerald-500'}`}
        >
          {error ?? 'Typing your name signs this agreement. Press Enter to sign.'}
        </p>
      </div>

      <button
        type="submit"
        disabled={leaving}
        aria-disabled={!nameValid}
        className={`ob-reveal ${PRIMARY_BTN} ${nameValid ? PRIMARY_ON : PRIMARY_OFF}`}
        style={reveal(480)}
      >
        [ Acknowledge &amp; Sign ]
      </button>
    </form>
  );

  const record: [string, string][] = [
    ['Name', name],
    ['Initials', initials],
    ['Employee No.', techId],
    ['Department', 'MAINT'],
    ['Clearance', 'LEVEL 0'],
    ['Assignment', 'HANGAR BAY 4'],
  ];

  const renderIdent = () => (
    <div className="space-y-5">
      <div className="space-y-1 text-xs sm:text-sm">
        <TypeLine
          text="> SIGNATURE ACCEPTED. NDA-7B FILED."
          speed={14}
          className="text-emerald-400"
        />
        <TypeLine
          text="> Cross-referencing personnel records..."
          delay={reducedMotion ? 0 : 550}
          speed={14}
          className="text-emerald-500"
        />
      </div>

      <dl className="border border-emerald-700 bg-[#050505] divide-y divide-emerald-900 font-mono text-sm">
        {record.map(([k, v], i) => (
          <div
            key={k}
            className="ob-reveal flex justify-between gap-4 px-4 py-2"
            style={reveal(900 + i * 90)}
          >
            <dt className="text-emerald-500 uppercase tracking-widest text-xs self-center">{k}</dt>
            <dd className="text-emerald-200 font-bold tracking-wider text-right break-words min-w-0">
              {v}
            </dd>
          </div>
        ))}
      </dl>

      <p className="ob-reveal text-xs text-emerald-500" style={reveal(1500)}>
        &gt; 1 prior record found under this name. Status:{' '}
        <span className="text-emerald-300">[SEALED]</span>
      </p>

      <div className="ob-reveal flex flex-col-reverse sm:flex-row gap-3" style={reveal(1500)}>
        <button
          type="button"
          onClick={() => goTo('NDA')}
          disabled={leaving}
          className={`sm:w-1/3 py-3 text-xs uppercase tracking-widest border border-emerald-700 text-emerald-400 hover:border-emerald-400 hover:text-emerald-200 transition-colors ${FOCUS_RING}`}
        >
          [ Amend name ]
        </button>
        <button
          type="button"
          autoFocus
          onClick={() => goTo('ISSUE')}
          disabled={leaving}
          className={`sm:flex-1 ${PRIMARY_BTN} ${PRIMARY_ON}`}
        >
          [ Print ID card ]
        </button>
      </div>
    </div>
  );

  const renderIssue = () => (
    <div className="flex flex-col md:flex-row gap-6 md:gap-8 items-center md:items-start">
      <div className="w-full md:w-1/2">
        <p className="text-emerald-400 text-xs uppercase tracking-widest mb-3 text-center md:text-left">
          {printed ? '■ Credentials issued' : '▌Printing credentials... do not move'}
        </p>
        <IdCard name={name} initials={initials} employeeId={techId} printing={!reducedMotion} />
      </div>

      <div
        className="ob-reveal w-full md:w-1/2 space-y-5"
        style={reveal(reducedMotion ? 0 : PRINT_DONE_MS - 100)}
      >
        <div className="border-l-4 border-emerald-500 pl-4 py-1">
          <h2 className="text-emerald-300 text-2xl sm:text-3xl font-black uppercase tracking-widest">
            Orientation complete
          </h2>
          <p className="text-emerald-500 text-xs tracking-widest mt-1 uppercase">
            New personnel logged • Protocol 7 applied
          </p>
        </div>

        <ul className="space-y-2 text-sm text-emerald-400 bg-[#050505] border border-emerald-800 p-4">
          <li className="flex gap-3">
            <span className="text-emerald-500" aria-hidden="true">
              ✓
            </span>
            Your paperwork has been processed.
          </li>
          <li className="flex gap-3">
            <span className="text-emerald-500" aria-hidden="true">
              ✓
            </span>
            Your ID card has been issued.
          </li>
          <li className="flex gap-3 pt-3 mt-1 border-t border-emerald-900 text-emerald-200 font-bold">
            <span className="text-amber-400" aria-hidden="true">
              ⚠
            </span>
            Report to Hangar Bay 4 immediately.
          </li>
        </ul>

        <figure className="relative p-4 pt-5 border border-emerald-800 bg-black">
          <figcaption className="absolute -top-2 left-4 px-2 bg-black text-emerald-500 text-[10px] uppercase tracking-widest">
            Protocol Reminder
          </figcaption>
          <blockquote className="text-emerald-400 text-xs tracking-widest uppercase text-center leading-relaxed">
            "If you see something, say nothing.
            <br />
            If you hear something, you didn't."
          </blockquote>
        </figure>

        <button
          ref={beginRef}
          type="button"
          onClick={completeOnboarding}
          className={`${PRIMARY_BTN} ${PRIMARY_ON} py-4 sm:py-5 text-base sm:text-lg font-black tracking-[0.2em] ${printed ? 'glow-pulse-border' : ''}`}
        >
          [ Begin shift ]
        </button>
      </div>
    </div>
  );

  const titles: Record<OnboardingStep, string> = {
    NDA: 'Confidentiality agreement',
    IDENT: 'Identification',
    ISSUE: 'Credential issue',
  };

  return (
    <div
      className="fixed inset-0 z-[3000] bg-black overflow-y-auto font-mono text-emerald-400"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ob-title"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.06),transparent_70%)]"
      />
      <div className="relative min-h-full flex items-center justify-center p-3 sm:p-6">
        <div
          className={`w-full ${step === 'ISSUE' ? 'max-w-4xl' : 'max-w-2xl'} transition-[max-width] duration-300 bg-black border-2 border-emerald-700 p-4 sm:p-6 space-y-5 shadow-[0_0_40px_rgba(16,185,129,0.08)]`}
        >
          <header className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-emerald-700 pb-3">
              <div>
                <p className="text-emerald-300 text-lg sm:text-xl font-bold uppercase tracking-widest">
                  Walker &amp; Morley
                </p>
                <p className="text-emerald-500 text-[10px] uppercase tracking-widest">
                  Aircraft Maintenance // a [REDACTED] Aerospace company
                </p>
              </div>
              <h1 id="ob-title" className="text-emerald-400 text-xs uppercase tracking-widest">
                {titles[step]}
              </h1>
            </div>
            <StepIndicator current={step} />
          </header>

          <div key={step} className={leaving ? 'ob-step-out' : 'ob-step-in'}>
            {step === 'NDA' && renderNda()}
            {step === 'IDENT' && renderIdent()}
            {step === 'ISSUE' && renderIssue()}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnboardingScreen;
