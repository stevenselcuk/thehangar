import React from 'react';
import { MinigameBodyProps } from './types.ts';

type Body = React.LazyExoticComponent<React.ComponentType<MinigameBodyProps>>;

/** Action id → minigame body. Titles and briefs live in data/minigames.ts. */
export const MINIGAME_BODIES: Record<string, Body> = {
  INSTALL_RIVETS: React.lazy(() => import('./RivetGame.tsx')),
  MARSHALLING: React.lazy(() => import('./MarshallingGame.tsx')),
  XRAY_WELDS: React.lazy(() => import('./XrayGame.tsx')),
  PERFORM_HFEC_SCAN: React.lazy(() => import('./EddyCurrentGame.tsx')),
  PERFORM_DYE_PENETRANT: React.lazy(() => import('./DyePenetrantGame.tsx')),
  DECONSTRUCT_FDR: React.lazy(() => import('./FdrTeardownGame.tsx')),
  DECRYPT_AMM: React.lazy(() => import('./CipherGame.tsx')),
  RECONFIGURE_ADIRS: React.lazy(() => import('./AdirsGame.tsx')),
  PERFORM_BORESCOPE_INSPECTION: React.lazy(() => import('./BorescopeGame.tsx')),
  MIX_PAINT: React.lazy(() => import('./PaintMatchGame.tsx')),
  SORT_HARDWARE: React.lazy(() => import('./HardwareSortGame.tsx')),
  CLEAN_ULD: React.lazy(() => import('./ScrubGame.tsx')),
};
