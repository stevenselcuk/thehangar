import React, { useEffect, useId, useState } from 'react';
import {
  resetVisualSettings,
  setVisualSettings,
  useVisualSettings,
} from '../hooks/useVisualSettings.ts';

const Toggle: React.FC<{
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, hint, checked, disabled, onChange }) => (
  <label
    className={`flex items-start justify-between gap-3 py-2 ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
  >
    <span className="flex flex-col">
      <span className="text-[11px] uppercase tracking-widest text-emerald-300">{label}</span>
      {hint && <span className="text-[10px] normal-case text-zinc-400 mt-0.5">{hint}</span>}
    </span>
    <input
      type="checkbox"
      role="switch"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className="peer sr-only"
    />
    <span
      aria-hidden="true"
      className={`mt-0.5 relative inline-block w-8 h-4 shrink-0 border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-400 ${checked ? 'border-emerald-400 bg-emerald-500/30' : 'border-zinc-600 bg-zinc-900'}`}
    >
      <span
        className={`absolute top-0.5 h-2.5 w-2.5 transition-all ${checked ? 'left-[18px] bg-emerald-300' : 'left-0.5 bg-zinc-400'}`}
      />
    </span>
  </label>
);

const Slider: React.FC<{
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (v: number) => void;
}> = ({ label, value, disabled, onChange }) => {
  const id = useId();
  return (
    <div className={`py-2 ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex justify-between items-center mb-1">
        <label htmlFor={id} className="text-[11px] uppercase tracking-widest text-emerald-300">
          {label}
        </label>
        <span className="text-[10px] text-zinc-300 tabular-nums">{value}%</span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-emerald-500"
      />
    </div>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="border border-emerald-900/60 bg-black/40 p-4">
    <h2 className="text-[10px] uppercase tracking-[0.25em] text-emerald-400 border-b border-emerald-900/50 pb-2 mb-2">
      {title}
    </h2>
    {children}
  </section>
);

interface Props {
  onReset: () => void;
}

const RESET_PHRASE = 'RESET';

const SettingsPanel: React.FC<Props> = ({ onReset }) => {
  const settings = useVisualSettings();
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
    <div className="h-full overflow-y-auto pr-2 font-mono space-y-4 max-w-xl">
      <h1 className="text-xl text-emerald-300 font-bold border-b border-emerald-800 pb-2">
        Terminal Settings
      </h1>

      <Section title="Audio">
        <Toggle
          label="Sound effects"
          hint="Clicks, terminals, alarms and ambience"
          checked={settings.soundEnabled}
          onChange={(v) => setVisualSettings({ soundEnabled: v })}
        />
        <Slider
          label="Volume"
          value={settings.soundVolume}
          disabled={!settings.soundEnabled}
          onChange={(v) => setVisualSettings({ soundVolume: v })}
        />
      </Section>

      <Section title="Display // FX">
        <Toggle
          label="CRT overlay"
          hint="Scanlines, vignette, flicker"
          checked={settings.crtEnabled}
          onChange={(v) => setVisualSettings({ crtEnabled: v })}
        />
        <Slider
          label="Intensity"
          value={settings.crtIntensity}
          disabled={!settings.crtEnabled}
          onChange={(v) => setVisualSettings({ crtIntensity: v })}
        />
        <Toggle
          label="CRT motion"
          hint="Rolling scanlines and flicker"
          checked={settings.crtAnimated}
          disabled={!settings.crtEnabled}
          onChange={(v) => setVisualSettings({ crtAnimated: v })}
        />
        <Toggle
          label="Cursor glow"
          hint="Light that follows the pointer"
          checked={settings.cursorEnabled}
          onChange={(v) => setVisualSettings({ cursorEnabled: v })}
        />
        <button
          type="button"
          onClick={resetVisualSettings}
          className="mt-3 w-full py-1.5 border border-zinc-700 text-[10px] uppercase tracking-widest text-zinc-300 hover:text-emerald-300 hover:border-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          Restore default settings
        </button>
        <p className="mt-2 text-[10px] text-zinc-400 leading-snug">
          Defaults follow your system&apos;s reduced-motion setting.
        </p>
      </Section>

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
    </div>
  );
};

export default SettingsPanel;
