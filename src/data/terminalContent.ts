import { HEMLOCK_NOTES_FILE, MASTER_FLAGS } from './arcs.ts';

export const ASCII_ART = {
  HEADER: [
    '    ________________',
    '   /_______________/\\',
    '   \\ \\            / /',
    '    \\ \\    ______/_/_______',
    '     \\ \\  /\\______________/\\',
    '   ___\\ \\_\\_\\__/ /_      / /',
    '  /\\___\\ \\____/ /__\\    / /',
    '  \\ \\   \\ \\ \\ \\/ / /   / /',
    '   \\ \\   \\ \\/\\ \\/ /   / /',
    '    \\ \\   \\/_/\\/ /   / /',
    '     \\ \\      / /\\  / /',
    '      \\ \\    / /\\ \\/ /',
    '       \\ \\  / /  \\_\\/',
    '        \\ \\/ /',
    '         \\/_/',
  ],
  ALIEN: [
    '      .   .       ',
    '      |\\ /|      ',
    '     /_o_o_\\     ',
    '    ( ._. )      ',
    '     \\___/       ',
  ],
  EYE: [
    '      /` .  `\\ ',
    '     /  _ ._  \\',
    '    |  (o)(o)  |',
    '     \\   L    / ',
    '      \\ .__. /  ',
  ],
};

export const TERMINAL_FILES: Record<
  string,
  {
    type: 'text' | 'encrypted';
    content: string[];
    /** Story flags (flags.storyFlags) that must all be set to read the file. */
    reqStoryFlags?: string[];
    /** Inventory items the player must hold. An encrypted file's key. */
    reqItems?: 'foundRetiredIDCard'[];
  }
> = {
  'manifest_407.txt': {
    type: 'text',
    content: [
      'FLIGHT 407 CARGO MANIFEST',
      'ORIGIN: [REDACTED]',
      'DESTINATION: HANGAR 4',
      '--------------------------------',
      'ITEM 1: AVIIONICS SUITE (STANDARD)',
      'ITEM 2: CRATE 77-B (DO NOT OPEN)',
      'ITEM 3: BIO-SAMPLES (CAT 5 HAZARD)',
      '--------------------------------',
      'NOTE: Handling crew reported nausea.',
    ],
  },
  'personnel_log.db': {
    type: 'encrypted',
    content: [
      'ACCESSING PERSONNEL DATABASE...',
      'ERROR: CORRUPT SECTORS FOUND',
      '--------------------------------',
      'USER: MORLEY, T.',
      'STATUS: DECEASED (OFFICIAL) / TRANSFERRED (INTERNAL)',
      'NOTE: Subject showed signs of [REDACTED] infection.',
      '--------------------------------',
      'USER: YOU',
      'STATUS: ACTIVE',
      'NOTE: Keep under surveillance. Efficiency exceeds parameters.',
    ],
    reqItems: ['foundRetiredIDCard'],
  },
  'project_blue_truth.txt': {
    type: 'text',
    content: [
      'PROJECT BLUE TRUTH',
      '------------------',
      'The greys are a lie. The government is a lie.',
      'They are distracting you from the [REDACTED] that lives below terminal 3.',
      'Do not trust the suits. Do not trust the voices.',
      'Trust the machine.',
    ],
    reqStoryFlags: ['revealedTruth'],
  },
  // Handed over by the Toolroom Master at the end of his arc (data/arcs.ts).
  'hemlock_bay4.txt': {
    type: 'text',
    content: HEMLOCK_NOTES_FILE,
    reqStoryFlags: [MASTER_FLAGS.notes],
  },
  'conspiracy.log': {
    type: 'text',
    content: [
      'CONSPIRACY LOG ENTRY #481',
      'We saw them move the "weather balloon" last night.',
      'It was bleeding.',
      'Why does a balloon bleed?',
    ],
  },
};

export const HELP_TEXT = [
  'AVAILABLE COMMANDS:',
  '  help                  - Displays this list of commands.',
  '  dir / ls              - List files in current directory',
  '  open / access <id>    - Open a file or archive (e.g., access manifest_407)',
  '  query <employee_id>   - Retrieves a personnel file. (e.g., query HEMLOCK)',
  '  decrypt               - Spend 1 K-FRAG to read a recovered KARDEX record',
  '  cls / clear           - Clear screen',
  '  whoami                - Display user info',
  '  exit                  - Close terminal',
];

type TerminalFile = (typeof TERMINAL_FILES)[string];

/**
 * The one gate for archive files, shared by `ls` (the [LOCKED] marker) and
 * `open` (whether the content is shown), so the two cannot disagree.
 */
export const isTerminalFileUnlocked = (
  file: TerminalFile,
  storyFlags: Record<string, boolean> | undefined,
  inventory: { foundRetiredIDCard: boolean }
): boolean =>
  (file.reqStoryFlags ?? []).every((flag) => storyFlags?.[flag] === true) &&
  (file.reqItems ?? []).every((item) => inventory[item] === true);
