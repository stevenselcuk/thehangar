import { GOVT_MIN_SYNDICATE, UNION_LOYALTY } from './storyState.ts';

/**
 * What standing with the Union and the Syndicate does outside the endings.
 * The thresholds are the ending thresholds (storyState.ts), so a number the
 * player sees in the resource bar means the same thing everywhere.
 *
 * - Union >= UNION_LOYALTY: the night crew covers for you. Delegating the
 *   night shift raises half the suspicion.
 * - Syndicate >= GOVT_MIN_SYNDICATE: the black gear people give you their
 *   price. Black market orders cost 20% less.
 * - Both at once: somebody notices. The night crew confronts the player
 *   once (UNION_DOUBLE_DEALING), and the player has to pick a side.
 */
export const NIGHT_CREW_UNION_SUSPICION_FACTOR = 0.5;
export const SYNDICATE_BLACK_MARKET_DISCOUNT = 0.2;
export const DOUBLE_DEALING_EVENT = 'UNION_DOUBLE_DEALING';
export const DOUBLE_DEALING_FLAG = 'doubleDealingExposed';
/** Per second, while both standings are high: about once every 8 minutes. */
export const DOUBLE_DEALING_RATE = 0.002;

interface Standing {
  unionReputation?: number;
  syndicateReputation?: number;
}

export const isUnionTrusted = (r: Standing): boolean => (r.unionReputation || 0) >= UNION_LOYALTY;

export const isSyndicateTrusted = (r: Standing): boolean =>
  (r.syndicateReputation || 0) >= GOVT_MIN_SYNDICATE;

export const isDoubleDealing = (r: Standing): boolean => isUnionTrusted(r) && isSyndicateTrusted(r);

/** What a black market item costs this player. */
export const blackMarketPrice = (cost: number, r: Standing): number =>
  isSyndicateTrusted(r) ? Math.round(cost * (1 - SYNDICATE_BLACK_MARKET_DISCOUNT)) : cost;
