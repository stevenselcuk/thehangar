import React, { useEffect, useId, useRef, useState } from 'react';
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

interface Props {
  onOpen?: () => void;
  className?: string;
}

const VisualSettingsMenu: React.FC<Props> = ({ onOpen, className = '' }) => {
  const settings = useVisualSettings();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const sliderId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => {
          onOpen?.();
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Display settings"
        title="Display settings"
        className={`h-full px-3 flex items-center justify-center border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${open ? 'border-emerald-500 text-emerald-300 bg-emerald-900/20' : 'border-emerald-900/50 text-emerald-500 hover:text-emerald-300'}`}
      >
        <svg
          viewBox="0 0 24 24"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Display settings"
          className="absolute right-0 top-full mt-2 z-[1100] w-64 border border-emerald-800 bg-[#0a0a0a] shadow-[0_0_20px_rgba(16,185,129,0.15)] p-4 font-mono normal-case"
        >
          <div className="text-[10px] uppercase tracking-[0.25em] text-emerald-400 border-b border-emerald-900/50 pb-2 mb-2">
            Display // FX
          </div>

          <Toggle
            label="CRT overlay"
            hint="Scanlines, vignette, flicker"
            checked={settings.crtEnabled}
            onChange={(v) => setVisualSettings({ crtEnabled: v })}
          />

          <div className={`py-2 ${settings.crtEnabled ? '' : 'opacity-50'}`}>
            <div className="flex justify-between items-center mb-1">
              <label
                htmlFor={sliderId}
                className="text-[11px] uppercase tracking-widest text-emerald-300"
              >
                Intensity
              </label>
              <span className="text-[10px] text-zinc-300 tabular-nums">
                {settings.crtIntensity}%
              </span>
            </div>
            <input
              id={sliderId}
              type="range"
              min={0}
              max={100}
              step={5}
              value={settings.crtIntensity}
              disabled={!settings.crtEnabled}
              onChange={(e) => setVisualSettings({ crtIntensity: Number(e.target.value) })}
              className="w-full accent-emerald-500"
            />
          </div>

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
            Reset to defaults
          </button>
          <p className="mt-2 text-[10px] text-zinc-400 leading-snug">
            Defaults follow your system&apos;s reduced-motion setting.
          </p>
        </div>
      )}
    </div>
  );
};

export default VisualSettingsMenu;
