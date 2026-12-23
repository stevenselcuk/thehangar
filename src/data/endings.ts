import { EndingId } from '../logic/storyState.ts';

/**
 * The one source of ending text. Which endings the player has earned is
 * decided in logic/storyState.ts; this file only says what each one reads
 * like: the action that triggers it, the line written to the log as it
 * fires, and the ending screen.
 */
export interface EndingDefinition {
  action: string;
  /** Button label on the Final Protocols panel / in Corrosion Corner. */
  label: string;
  /** Button description. */
  prompt: string;
  /** Written to the log the moment the ending fires. */
  log: string;
  title: string;
  description: string;
  color: string;
  borderColor: string;
  bgColor: string;
}

export const ENDINGS: Record<EndingId, EndingDefinition> = {
  ALIEN: {
    action: 'TRIGGER_ALIEN_ENDING',
    label: 'Activate Sphere',
    prompt: 'The sphere hums. It wants to go home. So do you.',
    log: 'The sphere opens. It is not empty.',
    title: 'THE STARWARD ASCENSION',
    description:
      "You weren't crazy. The patterns in the static, the hum of the pylons... it was all real. As you board the craft you helped maintain, you realize your shift is finally over. You are going home, to a place you've never been.",
    color: 'text-purple-500',
    borderColor: 'border-purple-600',
    bgColor: 'bg-purple-950/20',
  },
  GOVT: {
    action: 'TRIGGER_GOVT_ENDING',
    label: 'Accept Recruitment Offer',
    prompt: 'The Suits have been watching. They are impressed. Leave the hangar behind.',
    log: 'You shake the hand of the man in the suit. His skin is cold.',
    title: 'CLEARANCE GRANTED',
    description:
      "The Suits approach you, not with handcuffs, but with a dossier. You've passed the test. The things you've seen are a matter of national security, and now, so are you. Welcome to the other side of the fence.",
    color: 'text-blue-500',
    borderColor: 'border-blue-600',
    bgColor: 'bg-blue-950/20',
  },
  CRAZY: {
    action: 'TRIGGER_CRAZY_ENDING',
    label: 'Surrender to the Noise',
    prompt: "It's too loud. It's too bright. Just let go.",
    log: 'You stop fighting the noise. It welcomes you.',
    title: 'INSTITUTIONALIZED',
    description:
      "They say it was stress. Fatigue. The fumes. You spend your days in a white room now. It's quiet. But sometimes, when the AC hums just right, you can still hear the machine calling your name.",
    color: 'text-emerald-500',
    borderColor: 'border-emerald-600',
    bgColor: 'bg-emerald-950/20',
  },
};
