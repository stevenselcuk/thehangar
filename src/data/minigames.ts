/**
 * Minigames that sit in front of an ordinary action. The player's result rides
 * along in the action payload as `minigameResult` and scales what the action
 * gives (see logic/minigameOutcome.ts). Cancelling a minigame sends nothing.
 */
export type MinigameResult = 'perfect' | 'good' | 'fail';

export interface MinigameDef {
  title: string;
  /** One-line instruction shown under the title. */
  brief: string;
  perfectLog: string;
  failLog: string;
}

export const MINIGAME_DEFS: Record<string, MinigameDef> = {
  INSTALL_RIVETS: {
    title: 'Rivet Bucking',
    brief: 'Hold to drive the gun. Release when the shop head forms in the green.',
    perfectLog: 'Every shop head flat and round. The inspector will not find a thing.',
    failLog: 'Two rivets clinched crooked. You drill them out and do it again, slower.',
  },
  MARSHALLING: {
    title: 'Marshalling',
    brief: 'Repeat the signal sequence before the aircraft rolls past the stop line.',
    perfectLog: 'Nosewheel stops dead on the mark. The captain flashes the taxi light at you.',
    failLog: 'The aircraft overshoots the line by a metre. Somebody in the tower writes that down.',
  },
  XRAY_WELDS: {
    title: 'Radiograph Review',
    brief: 'Mark every real defect in the film. Grain and artefacts are not defects.',
    perfectLog: 'You catch every flaw on the film, including the one that should not be there.',
    failLog: 'You sign the film off. Later, under the lightbox, you see what you missed.',
  },
  PERFORM_HFEC_SCAN: {
    title: 'Eddy Current Scan',
    brief: 'Trace the probe along the seam. Mark the point where the signal spikes.',
    perfectLog: 'The crack sits exactly where you marked it. Textbook signal.',
    failLog: 'Lift-off noise everywhere. Your marks are guesses and the lead knows it.',
  },
  PERFORM_DYE_PENETRANT: {
    title: 'Dye Penetrant',
    brief: 'Let the dye dwell, wipe at the right moment, then mark the indications.',
    perfectLog: 'Bright red lines bloom under the developer. Nothing hides from you.',
    failLog: 'Over-washed. The indications bled away with the cleaner.',
  },
  DECONSTRUCT_FDR: {
    title: 'FDR Teardown',
    brief:
      'Remember the fastener order, then undo them in sequence. Wrong order trips the tamper seal.',
    perfectLog: 'The crash-survivable module opens without a scratch. The tape is intact.',
    failLog: 'A tamper seal snaps. The memory module is scorched along one edge.',
  },
  DECRYPT_AMM: {
    title: 'Cipher Break',
    brief: 'Find the glyph key. Each guess tells you how close you are.',
    perfectLog: 'The page resolves into plain English. You wish it had not.',
    failLog: 'The cipher folds back on itself. You recover fragments, nothing more.',
  },
  RECONFIGURE_ADIRS: {
    title: 'ADIRS Alignment',
    brief: 'Rotate the junctions until every channel carries signal end to end.',
    perfectLog: 'All three IRs align on the first try. Present position matches the gate.',
    failLog: 'IR 2 drifts out of tolerance. You realign it twice before it holds.',
  },
  PERFORM_BORESCOPE_INSPECTION: {
    title: 'Borescope',
    brief: 'Watch the blades turn. Stop on every damaged blade.',
    perfectLog: 'You log every nick and burn by blade number. The engine report writes itself.',
    failLog: 'You lose count of the blades. The engine will have to be scoped again.',
  },
  MIX_PAINT: {
    title: 'Colour Match',
    brief: 'Mix the pigments to match the reference chip.',
    perfectLog: 'The patch disappears into the livery. Nobody will ever know it was there.',
    failLog: 'The patch dries a shade off. From the ramp it looks like a bruise.',
  },
  SORT_HARDWARE: {
    title: 'Hardware Sort',
    brief: 'Bin each part by its part number before the tray fills.',
    perfectLog: 'Every bin correct. The bench looks like a catalogue page.',
    failLog: 'An AN bolt in the MS bin. You tip the tray out and start again.',
  },
  CLEAN_ULD: {
    title: 'Containment Scrub',
    brief: 'Scrub the residue off the container wall before it sets.',
    perfectLog: 'The wall comes up clean. Whatever was written underneath is gone now.',
    failLog: 'The residue sets in streaks. Some of them look like handwriting.',
  },
};

export const isMinigameAction = (type: string): boolean => type in MINIGAME_DEFS;

export const isMinigameResult = (v: unknown): v is MinigameResult =>
  v === 'perfect' || v === 'good' || v === 'fail';

/** 0 (easy) … 1 (brutal), from the player's state. Shared by every minigame. */
export const minigameDifficulty = (level: number, fatigue: number, sanity: number): number => {
  const d = 0.15 + level * 0.015 + fatigue / 300 + Math.max(0, 100 - sanity) / 400;
  return Math.min(1, Math.max(0, d));
};
