import { buildDossier, DossierView } from '@/logic/dossier';
import { getTrend } from '@/hooks/useValueHistory';
import { describe, expect, it } from 'vitest';

const base = (over: Partial<DossierView['resources']> = {}, flags: Record<string, boolean> = {}) =>
  ({
    resources: { level: 40, suspicion: 10, syndicateReputation: 0, unionReputation: 0, ...over },
    flags: { storyFlags: flags },
    inventory: { metallicSphere: false },
    stats: {
      jobsCompleted: 12,
      srfsFiled: 3,
      anomaliesAnalyzed: 2,
      eventsResolved: 5,
      accessViolations: 0,
    },
    time: { shiftCycle: 7, totalPlayTime: 2 * 3_600_000 },
  }) as DossierView;

const section = (d: ReturnType<typeof buildDossier>, heading: string) =>
  d.sections.find((s) => s.heading === heading)!;

describe('buildDossier', () => {
  it('has a stable case number and fixed sections', () => {
    const d = buildDossier(base());
    expect(d.caseNumber).toBe('HGR-40-0007');
    expect(d.sections.map((s) => s.heading)).toEqual([
      'Subject',
      'Standing',
      'Recorded conduct',
      'Work record',
      'Disposition options',
    ]);
  });

  it('redacts choices the player never made and prints the ones they did', () => {
    const d = buildDossier(base({}, { confrontedSuits: true }));
    const conduct = section(d, 'Recorded conduct').entries;
    const mezz = conduct.find((e) => e.label === 'Mezzanine');
    expect(mezz?.redacted).toBeFalsy();
    expect(mezz?.value).toMatch(/looked up/);
    expect(conduct.filter((e) => e.redacted).length).toBe(conduct.length - 1);
    expect(conduct.filter((e) => e.redacted).every((e) => /^█+$/.test(e.value))).toBe(true);
  });

  it('reads standing against the ending thresholds', () => {
    const d = buildDossier(base({ unionReputation: 60, syndicateReputation: 30, suspicion: 80 }));
    const [union, syndicate, suspicion] = section(d, 'Standing').entries;
    expect(union.value).toMatch(/One of theirs/);
    expect(syndicate.value).toMatch(/Vouched for/);
    expect(suspicion.tone).toBe('danger');
  });

  it('lists disposition with the same reasons as storyState', () => {
    const d = buildDossier(base({ unionReputation: 60 }, { confrontedSuits: true }));
    const disp = section(d, 'Disposition options').entries;
    expect(disp.find((e) => e.label === 'Recruitment')?.value).toMatch(/^Denied\. You looked up/);
    expect(disp.find((e) => e.label === 'Medical retirement')?.value).toBe('Eligible.');
    expect(disp.find((e) => e.label === 'Transfer (off-site)')?.value).toMatch(/^Denied/);
  });

  it('copes with missing stats and time', () => {
    const v = base();
    delete v.stats;
    delete v.time;
    const d = buildDossier(v);
    expect(d.caseNumber).toBe('HGR-40-0000');
    expect(section(d, 'Work record').entries[0].value).toBe('000');
  });

  it('flags access violations', () => {
    const v = base();
    v.stats = { accessViolations: 2 };
    const last = section(buildDossier(v), 'Work record').entries.at(-1)!;
    expect(last.tone).toBe('danger');
    expect(last.value).toMatch(/Noted/);
  });
});

describe('getTrend', () => {
  it('is flat with too few samples or small changes', () => {
    expect(getTrend([5]).trend).toBe('flat');
    expect(getTrend([5, 5.2, 5.1]).trend).toBe('flat');
  });
  it('compares against the sample `window` back', () => {
    expect(getTrend([1, 2, 3, 4, 5, 6, 7], 5)).toEqual({ trend: 'up', delta: 5 });
    expect(getTrend([10, 9, 8], 5).trend).toBe('down');
  });
});
