/**
 * Progressive reveal: the whole game opens one piece at a time.
 *
 * Every button, panel, bar, tab and menu has an id here. A thing with an id
 * is not drawn until its trigger is met; then it appears with one log line,
 * and stays open. Ids that are not listed here are always open.
 *
 * A trigger is a set of conditions, all of which must hold:
 *   level     player level reached
 *   did       action counts (key: action type, or `PERFORM_ROOKIE_TASK:<id>`)
 *   didAny    total actions taken, any kind
 *   res       a resource has reached a value
 *   after     another unlock is open, and has been for `wait` ms of play time
 *   flag      a GameFlags boolean, or `story:<key>` for storyFlags
 */

export type UnlockKind = 'ui' | 'action' | 'tab' | 'task';

export interface UnlockTrigger {
  level?: number;
  did?: Record<string, number>;
  didAny?: number;
  res?: Record<string, number>;
  after?: string;
  wait?: number;
  flag?: string;
}

export interface UnlockDef {
  id: string;
  kind: UnlockKind;
  when: UnlockTrigger;
  /** Shown in the log when it opens. Omit for quiet reveals. */
  log?: string;
}

const s = 1000;
const min = 60 * s;

const ui = (id: string, when: UnlockTrigger, log?: string): UnlockDef => ({
  id: `ui.${id}`,
  kind: 'ui',
  when,
  log,
});
const act = (id: string, when: UnlockTrigger, log?: string): UnlockDef => ({
  id,
  kind: 'action',
  when,
  log,
});
const tab = (id: string, when: UnlockTrigger, log?: string): UnlockDef => ({
  id: `tab.${id}`,
  kind: 'tab',
  when,
  log,
});
const task = (id: string, when: UnlockTrigger, log?: string): UnlockDef => ({
  id: `PERFORM_ROOKIE_TASK:${id}`,
  kind: 'task',
  when,
  log,
});
const R = (id: string) => `PERFORM_ROOKIE_TASK:${id}`;

export const UNLOCKS: UnlockDef[] = [
  // ───────────── ACT 0 · THE TERMINAL (level 0, first minutes) ─────────────
  // The screen is one line of text and one task card.
  task('ROOKIE_FOD_WALK', {}),
  ui('log', { didAny: 1 }, 'A printer somewhere starts keeping track.'),
  task(
    'ROOKIE_SHADOW_BOARD',
    { did: { [R('ROOKIE_FOD_WALK')]: 2 } },
    'A lead hands you a second card.'
  ),
  ui('res.focus', { didAny: 3 }, 'You notice how tired the work makes you.'),
  task('ROOKIE_LOGBOOK', { didAny: 4 }),
  ui('res.level', { didAny: 5 }, 'Your hours are going on a record. Somebody reads it.'),
  task('ROOKIE_TIRE_PRESSURE', { didAny: 6 }),
  ui('res.credits', { didAny: 7 }, 'First pay stub. It is smaller than the offer letter said.'),
  task('ROOKIE_OIL_CHECK', { didAny: 9 }),
  ui('res.sanity', { didAny: 10 }, 'The hangar hums at a pitch you can feel in your teeth.'),
  ui('workorder', { didAny: 11 }, 'The supervisor has stopped pretending you are a visitor.'),
  act('START_STANDARD_JOB', { after: 'ui.workorder' }),
  ui(
    'res.materials',
    { did: { COMPLETE_JOB: 1 } },
    'Stores opens a ledger in your name. Aluminium, rivets, hours.'
  ),
  task('ROOKIE_SUMP_DRAIN', { did: { COMPLETE_JOB: 1 } }),
  ui('res.health', { didAny: 14 }),
  task('ROOKIE_FUEL_STRAINER', { didAny: 16 }),
  ui(
    'header',
    { didAny: 18 },
    'Your badge photo comes back from the printer. W&M. Walker & Morley.'
  ),
  ui('res.hf', { after: 'ui.header', wait: 30 * s }),
  tab('CANTEEN', { didAny: 20 }, 'Someone mentions a break room. Nobody says where.'),
  ui('tabs', { after: 'tab.CANTEEN' }),
  act('BUY_VENDING', { after: 'tab.CANTEEN' }),
  act('NAP_TABLE', { after: 'tab.CANTEEN', wait: 1 * min }),
  act('READ_MAGAZINE', { after: 'tab.CANTEEN', wait: 2 * min }),
  task('ROOKIE_NAV_LIGHT', { didAny: 24 }),
  act(
    'INSPECT_VENDING_MACHINE',
    { did: { BUY_VENDING: 2 } },
    'The vending machine has a serial plate. It is warm.'
  ),
  act('KICK_VENDING_MACHINE', { did: { BUY_VENDING: 3 } }),
  act('RUMMAGE_LOST_FOUND', { after: 'tab.CANTEEN', wait: 4 * min }),
  ui('hotkeys', { didAny: 30 }),
  ui(
    'res.suspicion',
    { didAny: 32 },
    'A man in a grey suit was at the end of the hangar. Then he was not.'
  ),
  task('ROOKIE_STATIC_WICKS', { didAny: 34 }),
  task('ROOKIE_SEAT_TRACKS', { didAny: 40 }),

  // ───────────── ACT I · ORIENTATION (levels 1–5) ─────────────
  tab('TOOLROOM', { level: 1 }, 'The toolroom window slides open for you. Sign here. And here.'),
  act('GET_TOOLROOM_ITEM', { after: 'tab.TOOLROOM' }),
  act('RETURN_TOOLROOM_ITEM', { did: { GET_TOOLROOM_ITEM: 1 } }),
  act('TOOLROOM_MASTER_TALK', { after: 'tab.TOOLROOM', wait: 1 * min }),
  act('DISPENSE_CONSUMABLE', { did: { GET_TOOLROOM_ITEM: 2 } }),
  act(
    'SORT_HARDWARE',
    { level: 1, did: { TOOLROOM_MASTER_TALK: 1 } },
    'The Master pushes a bin of mixed hardware at you.'
  ),
  act('REPAIR_TOOL', { level: 1, did: { GET_TOOLROOM_ITEM: 3 } }),
  act('START_CALIBRATION_MINIGAME', { level: 2, did: { REPAIR_TOOL: 1 } }),
  act(
    'ASK_MASTER_LORE',
    { level: 2, did: { TOOLROOM_MASTER_TALK: 3 } },
    'The Master looks at you for a long time before speaking.'
  ),
  task('ROOKIE_PLACARDS', { level: 1, didAny: 50 }),
  task('ROOKIE_COCKPIT_GLASS', { level: 2 }),
  act(
    'PET_CAT',
    { level: 1, didAny: 45 },
    'Something small and grey watches you from a parts shelf.'
  ),
  act('FEED_CAT', { did: { PET_CAT: 2 } }),
  act('PLAY_WITH_CAT', { did: { FEED_CAT: 2 } }),
  act('TALK_TO_REGULAR', { level: 3 }),
  act('JANITOR_INTERACTION', { level: 2, after: 'tab.CANTEEN', wait: 6 * min }),
  ui('logfilter', { level: 2 }),
  ui('sparklines', { level: 2, didAny: 70 }),

  tab(
    'APRON',
    { level: 2 },
    'Ramp access granted. Hi-vis vest, size L, someone else’s name on it.'
  ),
  act('FOD_SWEEP', { after: 'tab.APRON' }),
  act('MARSHALLING', { did: { FOD_SWEEP: 2 } }, 'A lead hands you the wands. "Don’t be creative."'),
  act('GET_NEW_AIRCRAFT_TASK', { did: { MARSHALLING: 1 } }),
  act('LISTEN_RADIO', { after: 'tab.APRON', wait: 2 * min }),
  act('SMOKE_CIGARETTE', { level: 2, didAny: 90 }),
  act('DRINK_GALLEY_COFFEE', { did: { GET_NEW_AIRCRAFT_TASK: 1 } }),
  act('SCAVENGE_GALLEYS', { did: { DRINK_GALLEY_COFFEE: 2 } }),
  act('WATCH_RUNWAY', { level: 3, after: 'tab.APRON', wait: 5 * min }),
  act('SMALL_TALK_CABIN', { level: 3, did: { GET_NEW_AIRCRAFT_TASK: 2 } }),
  act('SERVICE_LAVATORY', { level: 3, did: { GET_NEW_AIRCRAFT_TASK: 3 } }),
  act('DOWNLOAD_DATA', { level: 4, did: { GET_NEW_AIRCRAFT_TASK: 4 } }),

  tab(
    'OFFICE',
    { level: 3 },
    'You are given a desk. The previous occupant left a mug and a phone number.'
  ),
  act('SEARCH_MANUALS', { after: 'tab.OFFICE' }),
  act('CREATE_SRF', { level: 3, did: { SEARCH_MANUALS: 1 } }),
  act('CHECK_INTERNAL_MAIL', { level: 3 }),
  act('INSPECT_PRINTER', { after: 'tab.OFFICE', wait: 3 * min }),
  act('ASSEMBLE_PC', { level: 4, after: 'tab.OFFICE', wait: 2 * min }),
  act('DIGITAL_STUDY', { did: { ASSEMBLE_PC: 1 } }),
  act('UPGRADE_PC_HDD', { did: { ASSEMBLE_PC: 1 } }),
  act('UPGRADE_PC_GPU', { did: { UPGRADE_PC_HDD: 1 } }),
  act('DEEP_CLEAN_VENTS', { level: 4 }),
  act('MAINTAIN_LOW_PROFILE', { level: 4, res: { suspicion: 25 } }, 'You learn how to look busy.'),
  act('CREATE_NON_ROUTINE_REPORT', { flag: 'ndtFinding' }),

  act('INSTALL_RIVETS', { level: 4 }),
  act('HARVEST_ROTABLE', { level: 4 }),
  act('INSTALL_ROTABLE', { level: 4 }),
  act('REMOVE_ROTABLE', { level: 4 }),
  tab(
    'STRUCTURE_SHOP',
    { level: 5 },
    'Structures needs another pair of hands. The sheet metal is still warm.'
  ),
  act('ORBITAL_SAND', { after: 'tab.STRUCTURE_SHOP' }),
  act('MIX_PAINT', { level: 5, did: { ORBITAL_SAND: 2 } }),
  act('SONIC_CLEAN', { level: 5, did: { MIX_PAINT: 1 } }),
  act('BUY_SHOP_ITEM', { level: 5, after: 'tab.STRUCTURE_SHOP', wait: 2 * min }),
  ui(
    'procurement',
    { level: 5, did: { BUY_SHOP_ITEM: 1 } },
    'Someone slides a supplier catalogue under your elbow. Half the part numbers are crossed out.'
  ),
  ui(
    'backroom',
    { level: 6, did: { BUY_SHOP_ITEM: 3 } },
    'The storeman nods at a door behind the racks. "For regulars."'
  ),

  // ───────────── ACT II · FIRST ANOMALIES (levels 6–15) ─────────────
  ui(
    'wm',
    { level: 6 },
    'A sealed envelope on your desk: your personnel file. Someone has already read it.'
  ),
  act('DELEGATE_NIGHT_CREW', { level: 6 }),
  tab('TERMINAL', { level: 8 }),
  act('WATCH_BOARDS', { after: 'tab.TERMINAL' }),
  act('CHECK_DELAYED_GATE', { level: 8, did: { WATCH_BOARDS: 1 } }),
  act('EAT_TERMINAL_BURGER', { after: 'tab.TERMINAL', wait: 1 * min }),
  act('GO_TERMINAL_RESTROOM', { after: 'tab.TERMINAL', wait: 2 * min }),
  act('SMALL_TALK_PERSONNEL', { level: 9, after: 'tab.TERMINAL' }),
  act('OFFER_ASSISTANCE', { level: 9, did: { SMALL_TALK_PERSONNEL: 2 } }),
  act('SLEEP_AT_GATE', { level: 10, res: { fatigue: 60 } }),
  act('USE_PAYPHONE', { level: 11 }, 'The payphone at gate 12 rings once as you pass.'),

  tab('BACKSHOPS', { level: 15 }),
  act('WASH_CUSHIONS', { after: 'tab.BACKSHOPS' }),
  act('CLEAN_ULD', { after: 'tab.BACKSHOPS', wait: 1 * min }),
  act('REPAIR_GALLEY_UNIT', { level: 15, did: { WASH_CUSHIONS: 2 } }),
  act('OVERHAUL_IDG', { level: 16 }),
  act('REPAIR_HP_VALVE', { level: 17 }),
  act('RENEW_DATABUS', { level: 18 }),
  act('XRAY_WELDS', { level: 19 }),
  act('RECONFIGURE_ADIRS', { level: 20 }),
  act('DECONSTRUCT_FDR', { level: 22 }),

  act('PERFORM_NDT', { level: 8 }),
  act('PERFORM_BORESCOPE_INSPECTION', { level: 8 }),
  act('PERFORM_HFEC_SCAN', { level: 8 }),
  act('QUALIFY_DYE_PENETRANT', { level: 8 }),
  act('PERFORM_DYE_PENETRANT', { level: 8, did: { QUALIFY_DYE_PENETRANT: 1 } }),
  act(
    'LISTEN_FUSELAGE',
    { level: 8 },
    'At the end of shift, the fuselage on bay 7 ticks as it cools. Mostly.'
  ),

  tab('HR_FLOOR', { level: 10 }),
  act('SHOW_ID_CARD', { after: 'tab.HR_FLOOR' }),
  act('GIVE_URINE_SAMPLE', { after: 'tab.HR_FLOOR', wait: 1 * min }),
  act('REVIEW_COMPLIANCE', { level: 10, did: { SHOW_ID_CARD: 1 } }),
  act('REPORT_MUNDANE', { level: 10 }),
  act('REQUEST_LEAVE', { level: 11 }),
  act('PERFORMANCE_REVIEW', { level: 11 }),
  act('FORGE_SAMPLE', { level: 12, did: { GIVE_URINE_SAMPLE: 2 } }),
  act('REPORT_ANOMALOUS', { level: 13 }),
  act('OPEN_ARCHIVE_TERMINAL', { level: 14 }),
  act('SCAVENGE_CORROSION_CORNER', { level: 11 }),

  tab('TRAINING_DEPT', { level: 12 }),
  act('TAKE_MANDATORY_COURSE', { after: 'tab.TRAINING_DEPT' }),
  act('START_EASA_MODULE', { level: 14 }),
  act('TAKE_AP_WRITTEN', { level: 14 }),
  act('TAKE_NDT_SUBTASK_EXAM', { level: 14 }),
  act('TAKE_NDT_EXAM', { level: 15 }),
  act('TAKE_AVIONICS_EXAM', { level: 16 }),
  act('TAKE_AP_EXAM', { level: 17 }),
  act('TAKE_TYPE_RATING', { level: 18 }),
  act('CERTIFY_EASA_LICENSE', { level: 20 }),

  act('OPEN_MAINTENANCE_TERMINAL', { level: 12 }),
  act('ANALYZE_DATA', { level: 13 }),
  act('BOEING_SUPPORT', { level: 14 }),
  act('CROSS_REFERENCE_MANIFESTS', { level: 15 }),
  act('CHECK_REDACTED_LOGS', { level: 15 }),
  act('ANALYZE_ANOMALY', { level: 15 }),

  // ───────────── ACT III · THE PATTERN (levels 16–25) ─────────────
  act('OBSERVE_SEDAN', { level: 18 }, 'The sedan is parked by the fence again. Engine running.'),
  act('OBSERVE_CORROSION_CORNER', { level: 18 }),
  act('ALTER_DOCUMENTS', { level: 19 }),
  act('REVIEW_SURVEILLANCE_LOGS', { level: 20 }),
  act('DESTROY_DOCUMENTS', { level: 21 }),
  act('PRINT_FORBIDDEN_PAGE', { level: 22 }),
  act('DECRYPT_AMM', { level: 22 }),
  act('UPLOAD_CLEAN_PROTOCOL', { level: 25 }),

  // ───────────── ACT IV–V · DEEP LORE AND THE END (levels 26–40) ─────────────
  act('CROSS_REFERENCE_KARDEX', { level: 28 }),
  act('CONSULT_LEGACY_ARCHIVES', { level: 30 }),
  act('DESCEND_INTO_SLS3', { level: 32 }),
  act('CHECK_BLACK_MARKET', { level: 35 }),
  tab('AOG_DEPLOYMENT', { level: 25 }),
  act('TRIGGER_ALIEN_ENDING', { level: 40 }),
  act('TRIGGER_GOVT_ENDING', { level: 40 }),
  act('TRIGGER_CRAZY_ENDING', { level: 40 }),
];

export const UNLOCK_BY_ID: Record<string, UnlockDef> = Object.fromEntries(
  UNLOCKS.map((u) => [u.id, u])
);

/** Every id the reveal system manages. Anything else is always open. */
export const MANAGED_IDS: ReadonlySet<string> = new Set(UNLOCKS.map((u) => u.id));

export const VITALS_REVEAL_IDS = [
  'ui.res.health',
  'ui.res.sanity',
  'ui.res.suspicion',
  'ui.res.focus',
];
export const LEDGER_REVEAL_IDS = [
  'ui.res.level',
  'ui.res.credits',
  'ui.res.materials',
  'ui.res.hf',
];
/** Anything in the resource strip; the strip itself waits for the first. */
export const RESOURCE_REVEAL_IDS = [...VITALS_REVEAL_IDS, ...LEDGER_REVEAL_IDS];
