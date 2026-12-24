import { createContext, useContext } from 'react';

export interface RevealApi {
  /** Is this id open? Ids the reveal system does not manage are always open. */
  has: (id: string) => boolean;
  /** Did it open in the last few seconds of play (play the reveal animation)? */
  fresh: (id: string) => boolean;
}

/** Without a provider (tests, stories) everything is open and nothing is fresh. */
export const RevealContext = createContext<RevealApi>({
  has: () => true,
  fresh: () => false,
});

export const useReveal = (): RevealApi => useContext(RevealContext);
