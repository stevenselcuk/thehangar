import { GameEvent } from '../types.ts';
import { DOUBLE_DEALING_EVENT, DOUBLE_DEALING_FLAG } from '../logic/reputation.ts';

type EventTemplates = Omit<GameEvent, 'timeLeft'>;

/** Story events that standing, not chance, sets off (logic/reputation.ts). */
export const reputationEvents: EventTemplates[] = [
  {
    id: DOUBLE_DEALING_EVENT,
    type: 'story_event',
    title: 'Two Pay Packets',
    description:
      "The night crew is waiting at your locker. The rep holds up a delivery slip with a black gear printed on it, cracked through the middle. 'Found this in your toolbox. We look after you. Who else are you looking after?'",
    choices: [
      {
        id: 'confess',
        label: 'Tell them the truth',
        log: "You tell them. Nobody says anything for a long time. Then the rep tears the slip in half. 'Once,' he says. 'You get to do that once.'",
        effects: { unionReputation: -10, suspicion: 5 },
        storyFlag: { key: DOUBLE_DEALING_FLAG, value: true },
      },
      {
        id: 'deny',
        label: 'Deny it',
        log: 'You say it is not yours. They nod as if they believe you. The next morning your torque wrench is missing from your box.',
        effects: { unionReputation: -25, sanity: -5 },
        storyFlag: { key: DOUBLE_DEALING_FLAG, value: true },
      },
      {
        id: 'inform',
        label: 'Give their names to the gear',
        log: 'You make a phone call from the payphone by the canteen. Two of the night crew do not come in the next week. Nobody asks you about the slip again.',
        effects: { unionReputation: -40, syndicateReputation: 10, suspicion: 10, sanity: -10 },
        storyFlag: { key: DOUBLE_DEALING_FLAG, value: true },
      },
    ],
    totalTime: 0,
    failureOutcome: { log: '', effects: {} },
  },
];
