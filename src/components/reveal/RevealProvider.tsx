import React, { useMemo } from 'react';
import { isRevealed } from '../../logic/unlockEngine.ts';
import type { ProgressionState } from '../../types.ts';
import { RevealContext, type RevealApi } from './RevealContext.ts';

/** How long after opening something still plays its reveal animation. */
const FRESH_MS = 6000;

const RevealProvider: React.FC<{
  progression: ProgressionState | undefined;
  playTime: number;
  children: React.ReactNode;
}> = ({ progression, playTime, children }) => {
  // Recomputed when something opens, and once a second for `fresh`.
  const bucket = Math.floor(playTime / 1000);
  const api = useMemo<RevealApi>(
    () => ({
      has: (id) => isRevealed(progression, id),
      fresh: (id) => {
        const at = progression?.unlocked[id];
        return at !== undefined && at > 0 && bucket * 1000 - at < FRESH_MS;
      },
    }),
    [progression, bucket]
  );
  return <RevealContext.Provider value={api}>{children}</RevealContext.Provider>;
};

export default RevealProvider;
