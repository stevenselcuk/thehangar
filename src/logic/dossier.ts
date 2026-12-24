import { GameState } from '../types.ts';
import { DOUBLE_DEALING_FLAG, isSyndicateTrusted, isUnionTrusted } from './reputation.ts';
import {
  EndingId,
  GOVT_MAX_SUSPICION,
  StoryStateView,
  getEndingAvailability,
} from './storyState.ts';

/**
 * The case file shown before the ending text: what the hangar wrote down
 * about the player. Pure: built from state, nothing stored.
 *
 * Choices the player never made still get a line, blacked out, so the file
 * shows how much of it they never saw.
 */

export type DossierTone = 'neutral' | 'warn' | 'danger';

export interface DossierEntry {
  label: string;
  value: string;
  /** Printed as a black bar. The value is a stand-in of the right length. */
  redacted?: boolean;
  tone?: DossierTone;
}

export interface DossierSection {
  heading: string;
  entries: DossierEntry[];
}

export interface Dossier {
  caseNumber: string;
  sections: DossierSection[];
}

export type DossierView = StoryStateView & {
  stats?: Partial<GameState['stats']>;
  time?: Partial<Pick<GameState['time'], 'shiftCycle' | 'totalPlayTime'>>;
};

const story = (state: DossierView, key: string): boolean => state.flags.storyFlags?.[key] === true;

/** Story flags the file knows about, in the order it lists them. */
const CONDUCT: { flag: string; label: string; line: string }[] = [
  {
    flag: 'confrontedSuits',
    label: 'Mezzanine',
    line: 'Subject looked up. Subject was seen looking up.',
  },
  {
    flag: 'payphoneSuit',
    label: 'Payphone, Bay 4',
    line: 'Subject held the line. Duration of call: not logged.',
  },
  {
    flag: 'metArchivist',
    label: 'Records Office',
    line: 'Subject confronted the Archivist. Filed under subject surname.',
  },
  {
    flag: 'foundPhoto',
    label: 'Personal effects',
    line: 'One postcard retained. Location depicted: unverified.',
  },
  {
    flag: 'srfAcceptedRole',
    label: 'SRF disposition',
    line: 'Subject accepted role. Signature matches prior filings.',
  },
  {
    flag: 'srfWhistleblower',
    label: 'Records breach',
    line: 'Copies made. Copies not recovered.',
  },
  {
    flag: 'janitorFarewell',
    label: 'Canteen, cold spot',
    line: 'Resolved. Floor still mopped nightly. Requisition not found.',
  },
  {
    flag: 'hemlockNotes',
    label: 'Hemlock, T.',
    line: 'Notes transferred to subject. Box sealed unopened.',
  },
  {
    flag: DOUBLE_DEALING_FLAG,
    label: 'Divided loyalty',
    line: 'Night crew raised the matter. Subject was made to choose.',
  },
];

const ENDING_LABELS: Record<EndingId, string> = {
  ALIEN: 'Transfer (off-site)',
  GOVT: 'Recruitment',
  CRAZY: 'Medical retirement',
};

/** A bar of the same length as the text it hides. */
const redact = (text: string): string => '█'.repeat(Math.min(28, Math.max(8, text.length / 2)));

const pad = (n: number, width: number): string =>
  Math.max(0, Math.floor(n)).toString().padStart(width, '0');

const formatHours = (ms: number): string => {
  const hours = ms / 3_600_000;
  return hours < 1 ? `${Math.floor(ms / 60_000)} min` : `${hours.toFixed(1)} h`;
};

const unionLine = (state: DossierView): DossierEntry => {
  const v = Math.floor(state.resources.unionReputation || 0);
  if (isUnionTrusted(state.resources)) {
    return { label: 'Union standing', value: `${v} — One of theirs. They cover the night shift.` };
  }
  if (v > 0) return { label: 'Union standing', value: `${v} — Known to the night crew.` };
  return { label: 'Union standing', value: '0 — Not on the roster.' };
};

const syndicateLine = (state: DossierView): DossierEntry => {
  const v = Math.floor(state.resources.syndicateReputation || 0);
  if (isSyndicateTrusted(state.resources)) {
    return {
      label: 'Syndicate standing',
      value: `${v} — Vouched for. Black gear, cracked, stamped on file.`,
      tone: 'warn',
    };
  }
  if (v > 0) return { label: 'Syndicate standing', value: `${v} — Has bought from them.` };
  return { label: 'Syndicate standing', value: '0 — No transactions recorded.' };
};

const suspicionLine = (state: DossierView): DossierEntry => {
  const v = Math.floor(state.resources.suspicion);
  if (v >= 70) return { label: 'Suspicion', value: `${v}% — Under active review.`, tone: 'danger' };
  if (v >= GOVT_MAX_SUSPICION)
    return { label: 'Suspicion', value: `${v}% — File is loud.`, tone: 'warn' };
  return { label: 'Suspicion', value: `${v}% — Unremarkable. Useful.` };
};

export const buildDossier = (state: DossierView): Dossier => {
  const level = state.resources.level;
  const shifts = state.time?.shiftCycle ?? 0;
  const stats = state.stats ?? {};

  const subject: DossierEntry[] = [
    { label: 'Name', value: redact('Aircraft Maintenance Technician'), redacted: true },
    { label: 'Clearance', value: `Level ${level}` },
    { label: 'Shifts logged', value: pad(shifts, 3) },
  ];
  if (state.time?.totalPlayTime) {
    subject.push({ label: 'Time on the floor', value: formatHours(state.time.totalPlayTime) });
  }

  const standing = [unionLine(state), syndicateLine(state), suspicionLine(state)];

  const conduct: DossierEntry[] = CONDUCT.map(({ flag, label, line }) =>
    story(state, flag)
      ? {
          label,
          value: line,
          tone: flag === 'srfWhistleblower' || flag === 'confrontedSuits' ? 'warn' : 'neutral',
        }
      : { label: redact(label), value: redact(line), redacted: true }
  );

  const work: DossierEntry[] = [
    { label: 'Job cards closed', value: pad(stats.jobsCompleted ?? 0, 3) },
    { label: 'SRFs filed', value: pad(stats.srfsFiled ?? 0, 3) },
    { label: 'Anomalies analyzed', value: pad(stats.anomaliesAnalyzed ?? 0, 3) },
    { label: 'Events resolved', value: pad(stats.eventsResolved ?? 0, 3) },
  ];
  const violations = stats.accessViolations ?? 0;
  work.push({
    label: 'Access violations',
    value: violations > 0 ? `${pad(violations, 3)} — Noted.` : '000',
    tone: violations > 0 ? 'danger' : 'neutral',
  });

  const availability = getEndingAvailability(state);
  const disposition: DossierEntry[] = (Object.keys(ENDING_LABELS) as EndingId[]).map((id) => {
    const a = availability[id];
    return a.available
      ? { label: ENDING_LABELS[id], value: 'Eligible.' }
      : { label: ENDING_LABELS[id], value: `Denied. ${a.reason ?? ''}`.trim(), tone: 'danger' };
  });

  return {
    caseNumber: `HGR-${pad(level, 2)}-${pad(shifts, 4)}`,
    sections: [
      { heading: 'Subject', entries: subject },
      { heading: 'Standing', entries: standing },
      { heading: 'Recorded conduct', entries: conduct },
      { heading: 'Work record', entries: work },
      { heading: 'Disposition options', entries: disposition },
    ],
  };
};
