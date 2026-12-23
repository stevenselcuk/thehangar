import { Inventory } from '../types.ts';

/**
 * rookieTasks.ts - Apprentice task cards
 *
 * The work an unlicensed technician is actually given: short, supervised,
 * signed off by somebody else. Each card pays a little experience and a
 * little time in the technical logbook, which is the only currency the
 * licence examiners accept.
 *
 * All twelve are handled by the single parameterised PERFORM_ROOKIE_TASK
 * case in hangarSlice, keyed by id.
 */
export interface RookieTask {
  id: string;
  label: string;
  description: string;
  /** Technical logbook hours credited. Never multiplied by anything. */
  hours: number;
  xp: number;
  focus: number;
  /** Optional tool gate, checked against inventory at the point of use. */
  requires?: (keyof Inventory)[];
  /** What the log says the first time the card is worked. */
  log: string;
  /**
   * What it says on later runs, picked at random. The first-run line is a
   * story beat and loses its effect on repeat; these keep the card from
   * reading the same every time.
   */
  repeatLogs?: string[];
  /** Log styling for `log`. Defaults to 'info'; 'vibration' is for the cards
   *  whose log ends on an uncanny beat rather than a routine completion. */
  logType?: 'info' | 'vibration';
}

export const ROOKIE_TASKS: Record<string, RookieTask> = {
  ROOKIE_FOD_WALK: {
    id: 'ROOKIE_FOD_WALK',
    label: 'Walk the FOD Line',
    description: 'Line abreast across Bay 7, grid by grid, bucket in hand.',
    hours: 2,
    xp: 40,
    focus: 5,
    log: 'Lockwire, two washers, a shirt button. The button goes down as debris of unknown origin, which is the correct entry.',
    repeatLogs: [
      'Bay 7 walked end to end. A rivet stem, a zip tie, half a cable clamp. Bucket emptied, sheet signed.',
      'Clean line tonight. Nothing in the bucket at all, which the lead says has never happened, and he makes you walk it again.',
      'A washer, a nut, a split pin. And a second shirt button, same as the first one. It goes in the book as debris of unknown origin.',
    ],
  },
  ROOKIE_SHADOW_BOARD: {
    id: 'ROOKIE_SHADOW_BOARD',
    label: 'Return Tools to the Shadow Board',
    description: 'Every tool back to its own silhouette before the shift closes.',
    hours: 2,
    xp: 50,
    focus: 5,
    log: 'Board full, count agrees, sheet initialled. One outline has nothing to fill it and no stencil number under it. You leave it empty.',
    repeatLogs: [
      'Every outline filled, count agrees, sheet initialled. The lead checks it twice and grunts.',
      'One 10mm short. It turns up in your own pocket, warm. Board full, sheet initialled.',
      'Board full, count agrees. The empty outline is still there. Someone has written a stencil number under it in pencil: yours.',
    ],
  },
  ROOKIE_FUEL_STRAINER: {
    id: 'ROOKIE_FUEL_STRAINER',
    label: 'Clean Main Fuel Strainer',
    description: 'Bowl off, element out, wash, new O-ring, safety it.',
    hours: 4,
    xp: 90,
    focus: 10,
    requires: ['flashlight'],
    log: 'Element clean, seal renewed, no leaks at pressure. The sediment in the bowl is fine and grey and does not smell of anything at all.',
    repeatLogs: [
      'Bowl off, element washed, new O-ring, lockwired. No leaks at pressure. Routine.',
      'Element clean, seal renewed. The sediment is ordinary brown grit this time. You notice that you are relieved.',
      'Strainer serviced and safetied. The grey sediment is back, fine as ash, and settles in the bowl in a perfect ring.',
    ],
  },
  ROOKIE_NAV_LIGHT: {
    id: 'ROOKIE_NAV_LIGHT',
    label: 'Replace Port Nav Light Assembly',
    description: 'Four screws, one connector, new lens, continuity check.',
    hours: 3,
    xp: 80,
    focus: 10,
    requires: ['flashlight'],
    log: 'Fitted, bonded, tested serviceable. It was already burning red on the bench, before you connected it. You connected it anyway.',
    logType: 'vibration',
    repeatLogs: [
      'Lens changed, connector reseated, continuity good. Port light tested serviceable.',
      'Fitted and tested. The old assembly goes in the scrap bin, and it is still faintly warm an hour later.',
      'Fitted, bonded, tested. You disconnect it on the bench to check the spare. It keeps burning red for a second after.',
    ],
  },
  ROOKIE_LOGBOOK: {
    id: 'ROOKIE_LOGBOOK',
    label: 'Transcribe the Shift Logbook',
    description: 'Copy the night entries into the day book in block capitals.',
    hours: 3,
    xp: 70,
    focus: 8,
    requires: ['pencil'],
    log: 'Fourteen entries carried across, no abbreviations, no erasures. Two of them are in your handwriting. You have never worked a night shift.',
    logType: 'vibration',
    repeatLogs: [
      'Night entries carried into the day book, block capitals, no erasures. Your wrist aches.',
      'Eleven entries transcribed. One references a work order you closed yourself. You do not remember closing it, but the signature is right.',
      'Entries carried across. There is a blank line where an entry should be. You leave it blank. The pencil will not write on it.',
    ],
  },
  ROOKIE_TIRE_PRESSURE: {
    id: 'ROOKIE_TIRE_PRESSURE',
    label: 'Check Tire Pressures',
    description: 'Read cold, correct to the chart, record every wheel position.',
    hours: 3,
    xp: 70,
    focus: 8,
    log: 'Four mains and the nose, all within limits, two topped to spec. The nose tire is warm. Nothing has moved this airframe in eleven days.',
    logType: 'vibration',
    repeatLogs: [
      'All positions read cold and corrected to the chart. Two mains topped up. Card filed.',
      'Pressures in limits, every position recorded. The hangar is cold enough tonight that your breath fogs over the gauge.',
      'All within limits. The nose tire is warm again. The tow log says it has not moved. You stop writing the temperature down.',
    ],
  },
  ROOKIE_OIL_CHECK: {
    id: 'ROOKIE_OIL_CHECK',
    label: 'Check Engine Oil Levels',
    description: 'Sight glass on both engines, uplift if below the band.',
    hours: 2,
    xp: 60,
    focus: 6,
    log: 'Both within limits, no uplift required. The book says check within fifteen minutes of shutdown. Nothing has been shut down since Tuesday. The cowlings are warm.',
    logType: 'vibration',
    repeatLogs: [
      'Both engines in the band, no uplift. Sight glasses clean, cowlings closed.',
      'Number two needed a quart. Uplift recorded, caps torqued and checked.',
      'Both within limits. The oil in the sight glass is moving, slow, like something is breathing on the other side of it.',
    ],
  },
  ROOKIE_SUMP_DRAIN: {
    id: 'ROOKIE_SUMP_DRAIN',
    label: 'Drain Fuel Tank Sumps',
    description: 'A cup from each drain point, checked for water and sediment.',
    hours: 3,
    xp: 75,
    focus: 10,
    requires: ['flashlight'],
    log: 'Nine drain points, nine cups, all clear and returned to the waste drum. The last cup was clear too, and heavier than the others.',
    repeatLogs: [
      'Every drain point sampled. Clear, bright, no water. Cups emptied into the waste drum.',
      'One cup showed water. Drained again until clear, as per the card. Logged and reported to the lead.',
      'Nine cups, all clear. The waste drum is fuller than nine cups should make it. You do not look inside.',
    ],
  },
  ROOKIE_STATIC_WICKS: {
    id: 'ROOKIE_STATIC_WICKS',
    label: 'Replace Static Discharge Wicks',
    description: 'Bases cleaned, wicks renewed, bonding resistance measured.',
    hours: 4,
    xp: 95,
    focus: 12,
    log: 'Eleven changed, all within resistance limits. The card says twelve. You walk the trailing edges twice and find eleven.',
    logType: 'vibration',
    repeatLogs: [
      'Wicks renewed, bases cleaned, resistance within limits on every one. Card closed.',
      'Twelve changed, twelve measured, twelve on the card. You count them three times anyway.',
      'All changed and measured. When you walk away, one of the old wicks in the bin is humming. They are not powered.',
    ],
  },
  ROOKIE_SEAT_TRACKS: {
    id: 'ROOKIE_SEAT_TRACKS',
    label: 'Clean and Lubricate Seat Tracks',
    description: 'Rows 14 to 22: vacuum, scrape, dry film, function check.',
    hours: 4,
    xp: 85,
    focus: 10,
    log: 'Coins, a pen, hair, and a boarding pass for a flight number the company does not operate. Standard yield. Bagged and handed to the lead.',
    repeatLogs: [
      'Rows 14 to 22 vacuumed, scraped and lubricated. Coins and crumbs, bagged and handed over.',
      'Tracks cleaned and function checked. A wedding ring in row 19. The lead logs it without looking up.',
      'Rows done. Another boarding pass for the flight number the company does not operate. Same seat. Same name, smudged.',
    ],
  },
  ROOKIE_PLACARDS: {
    id: 'ROOKIE_PLACARDS',
    label: 'Renew Cabin Placards',
    description: 'Faded exit and life-vest placards replaced to the IPC.',
    hours: 2,
    xp: 55,
    focus: 6,
    log: 'Nine placards renewed, part numbers checked against the catalogue. The old ones were correct too, in a typeface this manufacturer stopped using in 1971.',
    repeatLogs: [
      'Placards renewed and checked against the catalogue. Old ones peeled and binned.',
      'Exit and life-vest placards replaced. The adhesive on the old ones has gone the colour of tea.',
      'Placards renewed. Under one of the old ones is another, older one, in a language you do not recognise.',
    ],
  },
  ROOKIE_COCKPIT_GLASS: {
    id: 'ROOKIE_COCKPIT_GLASS',
    label: 'Clean Cockpit Windows',
    description: 'Approved cleaner, clean cloths, straight strokes, no circles.',
    hours: 2,
    xp: 50,
    focus: 5,
    log: "The captain's side clears. The first officer's side keeps one handprint on the outside, at forty feet, and you clean around it.",
    logType: 'vibration',
    repeatLogs: [
      'Both sides clean, straight strokes, no circles. The cloth goes in the laundry bin.',
      "Windows cleaned and inspected. No pitting, no crazing. A good night's work.",
      "Both sides clear. In the morning there is a handprint on the inside, on the first officer's side, at shoulder height.",
    ],
  },
};

/** Story flag marking that a rookie card has been worked once. */
export const rookieSeenFlag = (id: string) => `rookieSeen_${id}`;

/**
 * The log line for working a card: its own line the first time, then one
 * of its repeat lines.
 */
export const rookieTaskLog = (task: RookieTask, seenBefore: boolean): string => {
  if (!seenBefore || !task.repeatLogs?.length) return task.log;
  return task.repeatLogs[Math.floor(Math.random() * task.repeatLogs.length)];
};

/** Display order for the apprentice task board. */
export const ROOKIE_TASK_LIST: RookieTask[] = Object.values(ROOKIE_TASKS);

/**
 * The tool gate for a rookie task, in one place. Both the reducer
 * (PERFORM_ROOKIE_TASK, which must refuse) and the button (which must show
 * the same refusal before the player spends focus on it) call this rather
 * than each re-deriving it from `requires`.
 */
export const missingToolFor = (
  task: RookieTask,
  inventory: Inventory
): keyof Inventory | undefined => (task.requires || []).find((item) => inventory[item] !== true);
