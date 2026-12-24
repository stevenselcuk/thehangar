import React from 'react';

export interface ResourceState {
  alclad: number;
  titanium: number;
  fiberglass: number;
  rivets: number;
  hiloks: number;
  collars: number;
  grommets: number;
  steelWire: number;
  skydrol: number;
  mek: number;
  grease: number;
  sealant: number;
  sanity: number;
  suspicion: number;
  focus: number;
  experience: number;
  level: number;
  credits: number;
  kardexFragments: number;
  crystallineResonators: number;
  bioFilament: number;
  technicalLogbookHours: number;
  syndicateReputation: number;
  unionReputation: number;
  canned_tuna: number; // Added for F.O.D.
  // New items from aircraft scenarios
  hardwareBolts: number;
  threadlocker: number;
  cableTools: number;
  fdrData: number;
  fqpu: number;
  pressureTransducer: number;
  aimsData: number;
  ram: number;
  smokeDetector: number;
  // New items from aircraft scenarios - Part 2
  doorSeal: number;
  balanceWeights: number;
  autopilotComputer: number;
  rudderFeelComputer: number;
  emergencyBatteryPack: number;
  adfReceiver: number;
  // Data Resources
  flightComputerMemory: number;
  // Chemistry & Hazards
  health: number; // 0-100, physical condition
  contaminatedSkydrol: number;
  primer: number;
  ventilationUnit: number;
  ppeMask: number;
  nitrileGloves: number;
  // Medical
  paracetamol: number;
  ibuprofen: number;
  naproxen: number;
  ketamine: number;
  firstAidKit: number;
  calibrationGas: number;
}

export enum SuitType {
  FAA = 'FAA_INSPECTOR',
  EASA = 'EASA_AUDITOR',
  CORPORATE = 'INTERNAL_SECURITY',
  FEDERAL = 'FEDERAL_AGENT',
  REGULATORY = 'REGULATORY_OFFICIAL',
  NONE = 'NONE',
  VOID = 'THE_SUITS',
}

export interface ComponentHistoryEntry {
  date: number;
  event: 'MANUFACTURED' | 'INSTALLED' | 'REMOVED' | 'REPAIRED' | 'INCIDENT' | 'FALSIFIED';
  description: string;
  aircraftStart?: string; // e.g. "N12345"
  aircraftEnd?: string;
}

export interface RotableItem {
  id: string;
  label: string;
  pn: string;
  sn: string;
  condition: number;
  isInstalled: boolean;
  /** The aircraft type it is fitted to while isInstalled. */
  installedOn?: string;
  isUntraceable: boolean;
  isRedTagged?: boolean;
  // Provenance
  history: ComponentHistoryEntry[];
  donorAircraft?: string; // Tail number of origin
  manufactureDate: number;
}

export interface Anomaly {
  id: string;
  name: string;
  description: string;
  templateId: string;
}

export interface EventChoice {
  id: string;
  label: string;
  cost?: { resource: keyof ResourceState | 'sanity' | 'focus'; amount: number };
  effects?: Partial<Record<keyof ResourceState, number>>;
  nextEventId?: string;
  storyFlag?: { key: string; value: boolean };
  log?: string;
  event?: { type: string; id: string };
}

export interface EventOutcome {
  log: string;
  effects?: Partial<Record<keyof ResourceState, number>>;
  nextEventId?: string;
  storyFlag?: { key: string; value: boolean };
  event?: { type: string; id: string };
}

export interface GameEvent {
  id: string;
  title: string;
  description: string;
  type:
    | 'accident'
    | 'incident'
    | 'audit'
    | 'bureaucratic_horror'
    | 'eldritch_manifestation'
    | 'canteen_incident'
    | 'component_failure'
    | 'story_event'
    | 'management';
  suitType?: SuitType | string;
  timeLeft: number;
  totalTime: number;

  choices?: EventChoice[]; // For multi-choice events
  requiredAction?: string; // For single-action, time-sensitive tasks
  /**
   * Narrows an umbrella `requiredAction` to the sub-actions that actually
   * represent the work. `AIRCRAFT_ACTION` covers everything done at an
   * airframe, including a 5-focus log read; an event that asks the player to
   * isolate a hydraulic system must not be satisfied by reading the cabin
   * log. When present, the dispatched payload's `actionType` must be one of
   * these for the event to resolve.
   */
  requiredActionSubtypes?: string[];
  /**
   * Human-readable instruction shown on the event placard: the authored
   * maintenance prose plus where in the hangar the work is done. Without it
   * the panel can only print the action id, which tells the player neither
   * what the task is nor where to go.
   */
  requiredActionLabel?: string;
  successOutcome?: EventOutcome; // If a requiredAction is completed in time
  failureOutcome: EventOutcome; // What happens on timeout.
  imagePath?: string; // Optional path to an image asset for the event
}

export interface EnvironmentalHazard {
  id: string;
  name: string;
  description: string;
  type: 'weather' | 'system_failure' | 'containment';
  effects: {
    tarmacActionsDisabled?: boolean;
    focusCostModifier?: number;
    sanityDrain?: number;
    healthDrain?: number;
    randomEvent?: { type: string; id: string; chance: number };
  };
  duration: number;
}

export interface Inventory {
  flashlight: boolean;
  pencil: boolean;
  ruler: boolean;
  inspectionMirror: boolean;
  notebook: boolean;
  leatherman: boolean;
  radio: boolean;
  technicianToolbox: boolean;
  torxScrewdriver: boolean;
  snapOnWrenchSet: boolean;
  snaponToolbox: boolean;
  hammer: boolean;
  atlasCopcoDrill: boolean;
  rivetGun: boolean;
  allenKeys: boolean;
  torquemeter: boolean;
  malabar: boolean;
  greaseGun: boolean; // Added missing tool
  airDataTestBox: boolean;
  hfecDevice: boolean;
  rototestDevice: boolean;
  orbitalSander: boolean;
  irLamp: boolean;
  sonicCleaner: boolean;
  hasAPLicense: boolean;
  apWrittenPassed: boolean;
  apPracticalPassed: boolean;
  hasAvionicsCert: boolean;
  isToolboxWithPlayer: boolean;
  pcAssembled: boolean;
  pcGpuUpgrade: boolean;
  pcHddUpgrade: boolean;
  foundRetiredIDCard: boolean;
  ford150: boolean;
  tireKit: boolean;
  mixedTouchUpPaint: number; // 0-100% volume
  mainboard: boolean;
  graphicCard: boolean;
  cdRom: boolean;
  floppyDrive: boolean;
  metallicSphere: boolean;
  earmuffs: boolean;
  pressureStandard: boolean;
  referenceTransducer: boolean;
  hasTruckLockbox: boolean;
  hasHfInitial: boolean;
  hasHfRecurrent: boolean;
  hasFts: boolean;
  hasHdi: boolean;
  hasNdtLevel1: boolean;
  hasNdtLevel2: boolean;
  hasNdtLevel3: boolean;
  ndtCerts: ('eddy' | 'hfec' | 'tap' | 'borescope' | 'dye')[];
  hasEasaB1_1: boolean;
  hasEasaB2: boolean;
  hasEasaC: boolean;

  // Rotables
  idg?: boolean;
  adirs?: boolean;
  hp_valve?: boolean;
  csd?: boolean;
  apu?: boolean;
  nose_cowl?: boolean;
  coffee_maker?: boolean;
  toilet_assy?: boolean;

  // Carried
  wallet?: boolean;
  cigarettes?: boolean;
  lighter?: boolean;
  typeRating737: number;
  typeRatingA330: number;
  laser_pointer?: boolean; // Added for F.O.D.
  wrench: boolean;
  canned_tuna: boolean;
}

export interface GameFlags {
  foundNote: boolean;
  lightsFlickered: boolean;
  officeUnlocked: boolean;
  hangarUnlocked: boolean;
  tarmacUnlocked: boolean;
  foundManifest: boolean;
  revealedTruth: boolean;
  kardexActive: boolean;
  suitsVisiting: boolean;
  underSurveillance: boolean;
  nightCrewActive: boolean;
  isHallucinating: boolean;
  isAfraid: boolean;
  toolroomMasterPissed: boolean;
  nightCrewUnlocked: boolean;
  transitCheckDelegationActive: boolean;
  activeComponentFailure: string | null;
  suspicionEvent30Triggered: boolean;
  suspicionEvent60Triggered: boolean;
  suspicionEvent90Triggered: boolean;
  autoSrfActive: boolean;
  venomSurgeActive: boolean;
  migraineActive: boolean;
  onPerformanceImprovementPlan: boolean;
  janitorPresent: boolean;
  ndtFinding: {
    type: 'HFEC' | 'Borescope' | 'Visual' | 'Ultrasonic' | 'Dye Penetrant';
    description: string;
    severity: 'minor' | 'major' | 'suspicious';
  } | null;
  sls3Unlocked: boolean;
  storyFlags: Record<string, boolean>;
  // Character Arcs
  janitorArcStage: number;
  toolroomMasterArcStage: number;
  // Endings
  endingTriggered: 'ALIEN' | 'GOVT' | 'CRAZY' | 'TRY_AGAIN' | null;
  foundPhoto: boolean;
  foundSnapon: boolean;
}

export interface JobCard {
  id: string;
  title: string;
  description: string;
  requirements: {
    alclad?: number;
    rivets?: number;
    titanium?: number;
    tools?: (keyof Inventory)[];
    crystallineResonators?: number;
    bioFilament?: number;
    skydrol?: number;
    // Anomaly-specific retrofit requirements
    phosphorescentAccumulator?: number;
    torqueWrench?: number;
    neuralCircuitBreaker?: number;
    electricalTape?: number;
    wirelock?: number;
    regenerativeRivets?: number;
    rivetGun?: number;
    buckingBar?: number;
    whisperingBlade?: number;
    safetywire?: number;
    engineOil?: number;
    recursiveCVR?: number;
    coaxCable?: number;
    cannonPlugs?: number;
    impossibleFuel?: number;
    fuelTestKit?: number;
    bonding?: number;
    paradoxTorqueLink?: number;
    locknut?: number;
    hydraulicFluid?: number;
    breathingACM?: number;
    pneumaticDuct?: number;
    packValve?: number;
    antiCausalityBrakes?: number;
    brakeFluid?: number;
    torqueMeter?: number;
  };
  rewardXP: number;
  timeLeft: number;
  totalTime: number;
  /**
   * Which pool the card was drawn from. Rookie cards are apprentice work
   * signed off by somebody else; anything without a tier (anomaly retrofits,
   * dev-mode cards) is standard work.
   */
  tier?: 'rookie' | 'standard';
  isRetrofit?: boolean;
  bonusId?: string;
}

export interface LogMessage {
  id: string;
  text: string;
  type: 'info' | 'warning' | 'error' | 'story' | 'vibration' | 'levelup' | 'flavor';
  timestamp: number;
}

export type NotificationVariant =
  | 'default'
  | 'info'
  | 'warning'
  | 'danger'
  | 'hazard'
  | 'success'
  | 'levelup'
  | 'system';

export interface NotificationAction {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
}

export interface Notification {
  id: string;
  title: string;
  message?: React.ReactNode;
  variant?: NotificationVariant;
  duration?: number; // 0 for persistent
  actions?: NotificationAction[];
  isExiting?: boolean;
}

export interface NotificationRequest {
  id: string;
  title: string;
  message: string;
  variant: NotificationVariant;
  duration?: number;
  actions?: { label: string; onClick: () => void }[];
}

export interface MailMessage {
  id: string;
  from: string;
  subject: string;
  body: string;
  read: boolean;
  effects?: Partial<Record<keyof ResourceState, number>>;
}

export interface ProficiencyState {
  skillPoints: number;
  unlocked: string[]; // Array of skill IDs
  unlockedBonuses: string[];
  easaModulesPassed: number[];
}

export enum AircraftType {
  MD_80 = 'MD_80',
  B737_400 = 'B737_400',
  B737_700 = 'B737_700',
  A330 = 'A330',
  B777_200ER = 'B777_200ER',
  A300_CARGO = 'A300_CARGO',
}

export interface AircraftData {
  id: AircraftType;
  name: string;
  description: string;
  isSuspicious?: boolean;
  flightLogEntries: string[];
  cabinLogEntries: string[];
  eventPool: { id: string; type: GameEvent['type'] }[];
}

export interface ActiveAircraft {
  id: AircraftType;
  task: 'TRANSIT_CHECK' | 'DAILY_CHECK' | 'ETOPS_CHECK';
}

export interface ArchiveTerminalState {
  output: string[];
  lastCommand: string;
  securityAlertTimer: number;
}

export interface MaintenanceTerminalState {
  output: string[];
  lastCommand: string;
}

export interface AircraftScenarioOutcome {
  log: string;
  effects?: Partial<Record<keyof ResourceState, number>>;
  event?: { type: string; id: string };
}

export interface AircraftScenarioChoice {
  text: string;
  outcome: AircraftScenarioOutcome;
}

export interface AircraftScenario {
  id: string;
  description: string;
  choices: AircraftScenarioChoice[];
}

export interface ChemicalProcess {
  id: string;
  targetComponent: string; // e.g., "Left Wing Tank"
  stage:
    | 'dirty'
    | 'cleaning'
    | 'cleaned'
    | 'priming'
    | 'primed'
    | 'sealing'
    | 'sealed'
    | 'curing'
    | 'cured';
  stepsCompleted: string[];
  startTime: number;
  cureProgress: number; // 0-100
  contaminationRisk: number; // 0-100
  fumeLevel: number; // 0-100
  quality: number; // 0-100, affects outcome
}

export interface GameStats {
  jobsCompleted: number;
  srfsFiled: number;
  ndtScansPerformed: number;
  anomaliesAnalyzed: number;
  rotablesRepaired: number;
  rotablesScavenged: number;
  eventsResolved: number;
  accessViolations: number;
}

export interface TimeState {
  totalPlayTime: number; // in ms
  sessionTime: number; // in ms
  shiftTime: number; // in ms
  shiftCycle: number; // integer count
  lastTick: number; // timestamp
}

export interface GameState {
  time: TimeState;
  resources: ResourceState;
  inventory: Inventory;
  personalInventory: Record<string, number>;
  rotables: RotableItem[];
  anomalies: Anomaly[];
  toolConditions: Record<string, number>;
  flags: GameFlags;
  logs: LogMessage[];
  journal: LogMessage[];
  mail: MailMessage[];
  lastUpdate: number;
  eventTimestamps: Record<string, number>;
  activeJob: JobCard | null;
  activeEvent: GameEvent | null;
  activeHazards: EnvironmentalHazard[];
  activeAircraft: ActiveAircraft | null;
  activeScenario: AircraftScenario | null;
  vendingPrices: Record<string, number>;
  proficiency: ProficiencyState;
  archiveTerminal: ArchiveTerminalState;
  maintenanceTerminal: MaintenanceTerminalState;
  stats: GameStats;
  calibrationMinigame: {
    active: boolean;
    toolId: string | null;
    toolLabel: string | null;
  };
  hfStats: {
    fatigue: number; // Percentage
    noiseExposure: number;
    socialStress: number;
    trainingProgress: number;
    compliancePressureTimer: number;
    efficiencyBoost: number;
    temperature: number;
    lightingLevel: number;
    fearTimer: number;
    venomSurgeTimer: number;
    toolroomMasterCooldown: number;
    migraineTimer: number;
    performanceReviewCooldown: number;
    janitorCooldown: number;
    scheduleCompressionTimer: number;
    sanityShieldTimer: number;
    foundLoopholeTimer: number;
    clearanceLevel: number;
    hfRecurrentDueDate: number;
    restCooldown: number;
  };
  aog: {
    active: boolean;
    stationId: string | null;
    scenarioId: string | null;
    startTime: number;
    completedActions: string[];
    currentProgress: number;
    progressRequired: number;
    actionInProgress: {
      actionId: string;
      startTime: number;
      duration: number;
    } | null;
  };
  activeChemicalProcess: ChemicalProcess | null;
  notificationQueue: NotificationRequest[];
  procurement: ProcurementState;
  toolroom: {
    status: ToolroomStatusType;
    unavailableTools: string[]; // List of tool IDs currently not available
    nextStatusChange: number;
  };
  bulletinBoard: BulletinBoardState;
  pet: PetState;
  playerName: string;
  employeeId: string;
  /** Progressive reveal: what is open, and how often each action was taken. */
  progression: ProgressionState;
}

export interface ProgressionState {
  /** Unlock id -> totalPlayTime (ms) when it opened. */
  unlocked: Record<string, number>;
  /** Action type (or `TYPE:subId`) -> times taken. */
  counts: Record<string, number>;
  /** Every counted action. */
  total: number;
}

export type PetLocation = 'HANGAR' | 'OFFICE' | 'CANTEEN' | 'TOOLROOM' | 'VOID';
export type PetMood = 'content' | 'curious' | 'aloof' | 'agitated';

export interface PetState {
  name: string;
  trust: number; // 0-100
  hunger: number; // 0-100 (0 is full, 100 is starving)
  location: PetLocation;
  /** Optional for old saves: read through getPetMood (defaults to content). */
  mood?: PetMood;
  /** The room he prefers. Never VOID. Read through getFavouriteSpot. */
  favouriteSpot?: Exclude<PetLocation, 'VOID'>;
  /** In-game day of his last daily visit to the player's station. */
  lastVisitDay?: number;
  /** While he is in the VOID: when (Date.now ms) he comes back. */
  voidReturnAt?: number | null;
  /** How many times he has come back from the VOID. */
  voidVisits?: number;
  cooldowns: {
    pet: number;
    feed: number;
    play: number;
  };
  flags: {
    hasMet: boolean;
    isSleeping: boolean;
    isStaringAtNothing: boolean; // Classic cat behavior, or seeing ghosts
    foundGift: string | null; // Item ID if cat found something
  };
}

export interface BulletinBoardState {
  activeIndices: {
    teamRosters: number[];
    companyNews: number[];
    deployments: number[];
    suitsIntel: number[];
    conspiracyTheories: number[];
  };
  mechanicOfTheMonthIndex: number;
  lastUpdate: number;
}

export type ToolroomStatusType = 'OPEN' | 'CLOSED' | 'AUDIT' | 'LUNCH';

export interface ProcurementOrder {
  id: string;
  itemId: string;
  itemLabel: string;
  orderTimestamp: number;
  deliveryEta: number;
  status: 'ORDERED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
  cost: number;
}

export interface ProcurementState {
  orders: ProcurementOrder[];
  catalogueUnlockLevel: number; // 0 = Basic, 1 = Advanced, 2 = Black Market
}

export enum TabType {
  STRUCTURE_SHOP = 'STRUCTURE_SHOP',
  OFFICE = 'OFFICE',
  HANGAR = 'HANGAR',
  APRON_LINE = 'APRON',
  TOOLROOM = 'TOOLROOM',
  CANTEEN = 'CANTEEN',
  TERMINAL = 'TERMINAL',
  HR_FLOOR = 'HR_FLOOR',
  BACKSHOPS = 'BACKSHOPS',
  TRAINING = 'TRAINING_DEPT',
  AOG_DEPLOYMENT = 'AOG_DEPLOYMENT',
}

export interface ExportMetadata {
  version: string; // Export format version, e.g., "1.0.0"
  exportedAt: number; // Unix timestamp
  gameVersion?: string; // Game version from package.json
}

export interface ExportData {
  metadata: ExportMetadata;
  state: GameState;
}
