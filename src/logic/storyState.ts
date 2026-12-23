import { GameState } from '../types.ts';

/**
 * Story state: what the player's choices add up to.
 *
 * Choices write story flags (flags.storyFlags) and move Union and Syndicate
 * reputation. This module is the one place that reads them back: which
 * endings the player has earned, and the epilogue that tells them why.
 * The Office and Corrosion Corner buttons, the ending reducers and the
 * ending screen all ask here, so they cannot disagree.
 */

export type EndingId = 'ALIEN' | 'GOVT' | 'CRAZY';

export interface StoryStateView {
  resources: Pick<
    GameState['resources'],
    'level' | 'suspicion' | 'syndicateReputation' | 'unionReputation'
  >;
  flags: Pick<GameState['flags'], 'storyFlags'>;
  inventory: Pick<GameState['inventory'], 'metallicSphere'>;
}

export const ENDING_LEVEL = 40;
/** The Suits recruit from people the Syndicate already vouches for. */
export const GOVT_MIN_SYNDICATE = 25;
/** ...who have kept their record clean enough to be useful. */
export const GOVT_MAX_SUSPICION = 30;
/** The Suits do not recruit the union's people. */
export const UNION_LOYALTY = 50;

export interface EndingAvailability {
  available: boolean;
  /** Why it is closed, in the game's voice. Absent when available. */
  reason?: string;
}

const story = (state: StoryStateView, key: string): boolean =>
  state.flags.storyFlags?.[key] === true;

const closed = (reason: string): EndingAvailability => ({ available: false, reason });
const open: EndingAvailability = { available: true };

export const getEndingAvailability = (
  state: StoryStateView
): Record<EndingId, EndingAvailability> => {
  if (state.resources.level < ENDING_LEVEL) {
    const notYet = closed('The final shift has not started.');
    return { ALIEN: notYet, GOVT: notYet, CRAZY: notYet };
  }

  const syndicate = state.resources.syndicateReputation || 0;
  const union = state.resources.unionReputation || 0;

  let govt = open;
  if (story(state, 'confrontedSuits')) {
    govt = closed('You looked up at the mezzanine. They do not hire people who look.');
  } else if (union >= UNION_LOYALTY) {
    govt = closed('You are union. The Suits do not recruit the union.');
  } else if (syndicate < GOVT_MIN_SYNDICATE) {
    govt = closed('Nobody has vouched for you.');
  } else if (state.resources.suspicion >= GOVT_MAX_SUSPICION) {
    govt = closed('Your file is too loud.');
  }

  const facedTheAnomaly =
    story(state, 'srfAcceptedRole') ||
    (story(state, 'payphoneSuit') && story(state, 'metArchivist'));
  let alien = open;
  if (!facedTheAnomaly) {
    alien = closed('You never answered when it called.');
  } else if (!state.inventory.metallicSphere) {
    alien = closed('You have nothing to go home with.');
  }

  return { ALIEN: alien, GOVT: govt, CRAZY: open };
};

/**
 * One line per choice that shaped the run, in a fixed order, for the
 * ending screen. The mezzanine line always appears: not looking is a
 * choice the Suits recorded too.
 */
export const getEndingEpilogue = (state: StoryStateView): string[] => {
  const lines: string[] = [];
  lines.push(
    story(state, 'confrontedSuits')
      ? 'You looked up at the mezzanine. They remember your face.'
      : 'You never looked up at the mezzanine. They noted that, too.'
  );
  if (story(state, 'payphoneSuit')) {
    lines.push('You stared back down the line. The dial tone still matches your pulse.');
  }
  if (story(state, 'metArchivist')) {
    lines.push('The Archivist filed your confrontation under your surname.');
  }
  if (story(state, 'foundPhoto')) {
    lines.push('You kept the postcard. The place on it is still impossibly bright.');
  }
  if (story(state, 'srfAcceptedRole')) {
    lines.push('You accepted your role. The SRFs are still being filed in your hand.');
  }
  if (story(state, 'srfWhistleblower')) {
    lines.push('You copied the records. They were never found.');
  }
  if (story(state, 'janitorFarewell')) {
    lines.push('The cold spot by the canteen tables is gone. Someone still mops it.');
  }
  if (story(state, 'hemlockNotes')) {
    lines.push("Hemlock's notes went into the box with your things. Nobody opened it.");
  }
  if ((state.resources.unionReputation || 0) >= UNION_LOYALTY) {
    lines.push('The night crew still asks after you.');
  }
  if ((state.resources.syndicateReputation || 0) >= GOVT_MIN_SYNDICATE) {
    lines.push('A black gear with a crack through it is stamped on your file.');
  }
  return lines;
};
