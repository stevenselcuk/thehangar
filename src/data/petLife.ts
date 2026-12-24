import { PetLocation, PetMood, ResourceState } from '../types.ts';

/**
 * F.O.D.'s day-to-day life: moods, his spot, the daily visit and the VOID.
 * Text only; the rules live in state/slices/petSlice.ts.
 */

export const PET_MOODS: PetMood[] = ['content', 'curious', 'aloof', 'agitated'];

/** Short label for the status readout. */
export const PET_MOOD_LABELS: Record<PetMood, string> = {
  content: 'CONTENT',
  curious: 'CURIOUS',
  aloof: 'ALOOF',
  agitated: 'AGITATED',
};

/** One flavour line per mood, shown under his name. `{name}` is replaced. */
export const PET_MOOD_LINES: Record<PetMood, string[]> = {
  content: [
    '{name} is loafed on a warm hydraulic cart, eyes half shut. All systems nominal.',
    '{name} is purring at roughly ground-idle RPM.',
  ],
  curious: [
    '{name} is inspecting the underside of a panel nobody has opened since the last C-check.',
    '{name} is following a sound you cannot hear, ears tracking left to right.',
  ],
  aloof: [
    '{name} is facing the wall. He is aware of you. He has filed you as non-urgent.',
    '{name} is sitting just out of reach, as if by regulation.',
  ],
  agitated: [
    '{name} is pacing the length of the bench, tail lashing like a loose static wick.',
    '{name} is growling at the floor drain. Low, steady, and not at you. Probably.',
  ],
};

export const PET_LOCATION_NAMES: Record<Exclude<PetLocation, 'VOID'>, string> = {
  HANGAR: 'the hangar floor',
  OFFICE: 'the office',
  CANTEEN: 'the canteen',
  TOOLROOM: 'the toolroom',
};

/** Where he likes to be, and the line shown when he is there. */
export const PET_SPOT_LINES: Record<Exclude<PetLocation, 'VOID'>, string> = {
  HANGAR: 'He is on the warm patch under the GPU cable. His spot.',
  OFFICE: 'He is on top of the technical log binders. His spot.',
  CANTEEN: 'He is on the vending machine, where the compressor hums. His spot.',
  TOOLROOM: 'He is on the toolroom counter, next to the calibration stickers. His spot.',
};

type PetReward = Partial<
  Pick<ResourceState, 'sanity' | 'focus' | 'rivets' | 'steelWire' | 'credits'>
>;

export interface PetVisit {
  text: string;
  reward: PetReward;
  /** Minimum trust before he leaves this one. */
  minTrust?: number;
}

/** Once per in-game day, if he is in the mood, he leaves something. */
export const PET_DAILY_VISITS: PetVisit[] = [
  {
    text: '{name} leaves three rivets on your toolbox lid, lined up by grip length. None of the bins are short.',
    reward: { rivets: 3 },
  },
  {
    text: 'You find a dead moth on your clipboard, wings folded like a signed-off task card. {name} watches from the shelf to see if you approve.',
    reward: { sanity: 3 },
  },
  {
    text: '{name} slept on your jacket through the shift change. It is still warm when you put it on.',
    reward: { sanity: 4 },
  },
  {
    text: "There is a pawprint on the shift handover sheet, in the 'Remarks' box. Nobody saw him come in.",
    reward: { focus: 5 },
  },
  {
    text: '{name} drops a safety-wire pigtail at your boots. It is cut to regulation length.',
    reward: { steelWire: 1 },
  },
  {
    text: "{name} brings you a creased canteen voucher. The date on it is tomorrow's.",
    reward: { credits: 5 },
    minTrust: 60,
  },
];

/** The day he is not in the mood. No reward. */
export const PET_SNUB_LINES: string[] = [
  '{name} walks past your station without looking at you. He has been counting you, though.',
  '{name} sits by your locker for exactly one minute, then leaves. Nothing is left behind. You checked.',
];

/** He goes somewhere the hangar does not have. */
export const PET_VOID_DEPARTURES: string[] = [
  '{name} walks behind the APU cart and does not come out the other side. The cart is against the wall.',
  'The toolroom camera logs {name} entering. It does not log him leaving. It does not log the toolroom either, for eleven seconds.',
  '{name} stops at the seam of the hangar door and looks back at you once, the way a crew chief does before signing. Then the seam is only a seam.',
];

/** While he is gone, once. */
export const PET_VOID_ECHOES: string[] = [
  'Somewhere above the hangar lights, a purr. The frequency matches nothing on the floor.',
  "His food bowl is half empty. You didn't fill it. Nobody did.",
];

export interface PetVoidReturn {
  text: string;
  /** Written to flags.storyFlags on this return. */
  storyFlag: string;
}

/**
 * What he comes back with. The first few returns are fixed, in order; after
 * that he picks from the last one onwards. Every return also gives one KARDEX
 * fragment and a little sanity: he is back, and that is worth something.
 */
export const PET_VOID_RETURNS: PetVoidReturn[] = [
  {
    text: '{name} is back in {spot} as if he never left. His fur is cold and smells of hydraulic fluid nobody poured. Under his paw: a torn task card, stamped by a station that closed in 1987.',
    storyFlag: 'fod_void_task_card',
  },
  {
    text: '{name} returns with frost on his whiskers, in a heated hangar. He drops a brass tag at your boots. The serial number on it is your employee ID.',
    storyFlag: 'fod_void_brass_tag',
  },
  {
    text: '{name} reappears in {spot} mid-yawn. There is desert sand between his claws. The last aircraft in from the Gulf left the bay three weeks ago.',
    storyFlag: 'fod_void_sand',
  },
  {
    text: '{name} is back. He brought a KARDEX sliver and a smell of ozone. He will not say where he was. He is a cat.',
    storyFlag: 'fod_void_returned',
  },
];

export const fillPetText = (text: string, name: string, spot?: string): string =>
  text.replace(/\{name\}/g, name).replace(/\{spot\}/g, spot ?? 'his spot');
