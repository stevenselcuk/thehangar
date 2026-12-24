import React, { Suspense } from 'react';
import { MINIGAME_DEFS, MinigameResult, minigameDifficulty } from '../../data/minigames.ts';
import { GameState } from '../../types.ts';
import MinigameFrame from './MinigameFrame.tsx';
import { MINIGAME_BODIES } from './registry.ts';

interface Props {
  actionType: string;
  state: GameState;
  onComplete: (result: MinigameResult) => void;
  onCancel: () => void;
}

const MinigameHost: React.FC<Props> = ({ actionType, state, onComplete, onCancel }) => {
  const def = MINIGAME_DEFS[actionType];
  const Body = MINIGAME_BODIES[actionType];
  if (!def || !Body) return null;
  const difficulty = minigameDifficulty(
    state.resources.level,
    state.hfStats.fatigue,
    state.resources.sanity
  );
  return (
    <Suspense fallback={<div className="fixed inset-0 z-[2500] bg-black/85" />}>
      <MinigameFrame
        title={def.title}
        brief={def.brief}
        difficulty={difficulty}
        Body={Body}
        onComplete={onComplete}
        onCancel={onCancel}
      />
    </Suspense>
  );
};

export default MinigameHost;
