import React, { useId } from 'react';
import {
  PHOSPHORS,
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

const SettingsPanel: React.FC = () => {
  const settings = useVisualSettings();

  return (
    <div className="h-full overflow-y-auto pr-2 font-mono space-y-4 w-full">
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

      <Section title="Gameplay">
        <Toggle
          label="Minigames"
          hint="Hands-on tasks before some actions. Off runs the action plainly."
          checked={settings.minigamesEnabled}
          onChange={(v) => setVisualSettings({ minigamesEnabled: v })}
        />
      </Section>

      <Section title="Display // FX">
        <div className="py-2">
          <span className="text-[11px] uppercase tracking-widest text-emerald-300">Phosphor</span>
          <span className="block text-[10px] normal-case text-zinc-400 mt-0.5">
            P1 green or P3 amber tube. Changes the whole screen.
          </span>
          <div role="radiogroup" aria-label="Phosphor" className="mt-2 flex gap-2">
            {PHOSPHORS.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={settings.phosphor === p}
                onClick={() => setVisualSettings({ phosphor: p })}
                className={`flex-1 border px-3 py-2 text-[11px] uppercase tracking-widest transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${settings.phosphor === p ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}
              >
                <span
                  aria-hidden="true"
                  className="mr-2 inline-block h-2 w-2 align-middle"
                  style={{ background: p === 'green' ? '#4cdc70' : '#ffb32e' }}
                />
                {p === 'green' ? 'P1 Green' : 'P3 Amber'}
              </button>
            ))}
          </div>
        </div>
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
    </div>
  );
};

export default SettingsPanel;
