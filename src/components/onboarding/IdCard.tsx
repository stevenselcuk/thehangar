import React, { useMemo } from 'react';
import { authCode, barcodeBars } from './identity.ts';

interface IdCardProps {
  name: string;
  initials: string;
  employeeId: string;
  /** play the slot-print + stamp animation */
  printing?: boolean;
}

const Field: React.FC<{ label: string; children: React.ReactNode; className?: string }> = ({
  label,
  children,
  className = '',
}) => (
  <div className={className}>
    <dt className="text-emerald-500 text-[10px] uppercase tracking-widest mb-0.5">{label}</dt>
    <dd className="text-emerald-300 font-bold tracking-wider">{children}</dd>
  </div>
);

/**
 * Walker & Morley personnel badge. With `printing`, it slides out of a
 * printer slot in thermal-printer steps, then gets stamped AUTHORIZED.
 */
const IdCard: React.FC<IdCardProps> = ({ name, initials, employeeId, printing = false }) => {
  const bars = useMemo(() => barcodeBars(`${name}|${employeeId}`), [name, employeeId]);
  const code = useMemo(() => authCode(name, employeeId), [name, employeeId]);

  return (
    <figure className="w-full max-w-md mx-auto">
      {/* Printer slot */}
      <div
        aria-hidden="true"
        className="relative h-2 mx-[-6px] bg-zinc-900 border border-zinc-700 rounded-sm shadow-[0_2px_8px_rgba(0,0,0,0.8)] z-20"
      >
        <div className="absolute inset-x-2 top-1/2 h-px bg-emerald-400/60 ob-slot-glow" />
      </div>

      <div className="overflow-hidden -mt-1 pb-2">
        <div
          className={`relative bg-[var(--bg)] border-2 border-emerald-500 p-4 sm:p-5 shadow-[inset_0_0_20px_color-mix(in_srgb,var(--ph-500)_8%,transparent),0_0_30px_color-mix(in_srgb,var(--ph-500)_8%,transparent)] ${
            printing ? 'ob-print' : ''
          }`}
        >
          {/* Grid */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(color-mix(in_srgb,var(--ph-500)_4%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_srgb,var(--ph-500)_4%,transparent)_1px,transparent_1px)] bg-[size:16px_16px] pointer-events-none"
          />

          {/* Header strip */}
          <div className="relative flex items-baseline justify-between border-b border-emerald-700 pb-2 mb-3">
            <span className="text-emerald-400 text-xs font-bold uppercase tracking-[0.25em]">
              Walker &amp; Morley
            </span>
            <span className="text-emerald-500 text-[10px] uppercase tracking-widest">
              Personnel
            </span>
          </div>

          <div className="relative flex gap-4 items-start">
            <div className="relative w-20 h-28 sm:w-24 sm:h-32 bg-black border border-emerald-600 overflow-hidden shrink-0">
              <div className="absolute inset-0 bg-emerald-950/40" aria-hidden="true" />
              <img
                src="/images/ID_photo.png"
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-80 mix-blend-screen"
              />
              <span className="absolute bottom-0 inset-x-0 bg-black/80 text-emerald-300 text-[10px] text-center tracking-[0.3em] py-0.5">
                {initials}
              </span>
            </div>

            <dl className="flex-1 min-w-0 space-y-2 font-mono">
              <Field label="Employee Name">
                <span className="block text-base sm:text-lg break-words leading-tight">{name}</span>
              </Field>
              <Field label="Employee No.">{employeeId}</Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Clearance">LEVEL 0</Field>
                <Field label="Dept">MAINT</Field>
              </div>
              <Field label="Assignment">HANGAR BAY 4</Field>
            </dl>
          </div>

          {/* Barcode */}
          <div className="relative mt-4 pt-3 border-t border-emerald-700 flex flex-col items-center">
            <div className="flex gap-[2px] justify-center h-9 w-full" aria-hidden="true">
              {bars.map((w, i) => (
                <div
                  key={i}
                  className={`bg-emerald-400 ${i % 5 === 0 ? 'h-full' : 'h-4/5 self-end'}`}
                  style={{ width: `${w}px` }}
                />
              ))}
            </div>
            <p className="text-emerald-400 text-[10px] tracking-[0.25em] font-mono mt-1.5 text-center">
              {code} • VALID INDEFINITELY
            </p>
          </div>

          {/* Stamp */}
          <div
            aria-hidden="true"
            className={`absolute top-[38%] right-3 sm:right-6 rotate-[-12deg] border-[3px] border-emerald-400/70 text-emerald-400/80 font-black text-2xl sm:text-3xl px-2 py-0.5 tracking-[0.2em] pointer-events-none mix-blend-screen ${
              printing ? 'ob-stamp' : ''
            }`}
          >
            AUTHORIZED
          </div>

          {/* Print head sweep */}
          {printing && (
            <div
              aria-hidden="true"
              className="ob-print-head absolute inset-x-0 top-0 h-6 pointer-events-none"
            />
          )}
        </div>
      </div>
      <figcaption className="sr-only">
        {name}, {employeeId}, clearance level 0, maintenance department, assigned to hangar bay 4.
        Authorized.
      </figcaption>
    </figure>
  );
};

export default IdCard;
