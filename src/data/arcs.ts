/**
 * The two people in the hangar who have been here longer than anyone: the
 * Janitor (canteen) and the Toolroom Master. Each has an arc the player
 * moves along by coming back, and each arc needs one thing found in the
 * archive terminal before it can finish.
 *
 * Progress lives in flags.janitorArcStage / flags.toolroomMasterArcStage;
 * the terminal sets the story flags the arcs wait on.
 */

/** Janitor stages: 0 met → 1 hint → 2 card → 3 he shows you → 4 gone. */
export const JANITOR_ARC_FINAL = 4;

export const JANITOR_ARC_LOGS = {
  /** Stage 1, and the card is already in the player's pocket. */
  KNOWS_CARD:
    'The Janitor stops mopping beside you. He looks at the pocket where you keep the retired ID card, then at you. He knows you have it. He goes back to work.',
  /** Stage 2, before the player has read personnel_log.db. */
  WAITING:
    'The Janitor taps his own chest, where an ID card would hang, and nods towards the archive terminal. He waits. When you do not move, he goes back to mopping.',
  /** Stage 3, the farewell. */
  FAREWELL:
    "The Janitor leans the mop against the wall and speaks, for the first time. His voice is yours, worn thin. 'I signed for it too.' He walks into the cold spot by the corner tables and is not there. The mop is dry.",
  /** After the farewell, in case he is somehow called again. */
  GONE: 'The corner by the tables is only a corner now. Someone has mopped it.',
};

/** Story flags the Janitor arc reads and sets. */
export const JANITOR_FLAGS = {
  readPersonnelLog: 'readPersonnelLog',
  farewell: 'janitorFarewell',
} as const;

/**
 * Toolroom Master stages 0–3 tell the old stories in order (MASTER_LORE).
 * At stage 4 he waits for the player to have looked Hemlock up; then he
 * hands over Hemlock's notes (stage 5) and the terminal file opens.
 */
export const MASTER_ARC_NOTES_STAGE = 4;

export const MASTER_ARC_LOGS = {
  NOT_YET:
    "Master: 'You want the rest? Look him up first. Hemlock. On the old archive terminal. Read what they wrote about him, then come back and I'll tell you what they didn't.'",
  NOTES:
    "Master: 'So you read it. \"Retired due to health concerns.\"' He laughs once, without any humour. He takes a folded notebook out of the drawer under the calibration bench and puts it in your hand. 'He was not sick. He was listening. These are his. They open on the archive terminal as hemlock_bay4.txt. Don't stand over the seam after midnight.'",
};

export const MASTER_FLAGS = {
  queriedHemlock: 'queriedHemlock',
  notes: 'hemlockNotes',
} as const;

export const HEMLOCK_NOTES_FILE = [
  'HEMLOCK, O. -- PERSONAL NOTES. NOT FOR FILING.',
  '',
  'Bay 4, 03:10. The hum is back. 19 Hz. It comes up through the floor, not the walls.',
  'Measured with the old sound level meter. Strongest over the seam on the west taxiway.',
  "They poured new concrete on that seam in '71. There is no work order for it. I checked.",
  'The aircraft under it was not one of ours. The rivets were set from the inside.',
  'Medical says my hearing is going. My hearing is fine. I can hear it breathing.',
  '',
  'If you are reading this, the boy in the toolroom trusted you. He was my apprentice.',
  'Do not stand over the seam after midnight.',
];
