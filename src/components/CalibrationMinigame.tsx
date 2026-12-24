import React from 'react';
import MinigameFrame from './minigames/MinigameFrame.tsx';
import CalibrationGame from './minigames/CalibrationGame.tsx';

interface Props {
  toolLabel: string;
  fatigue: number;
  onComplete: (result: 'perfect' | 'good' | 'fail') => void;
}

/** Fatigue 0..100 → difficulty 0.2..0.87. Tired hands, tighter bands. */
const calibrationDifficulty = (fatigue: number): number =>
  Math.min(0.95, Math.max(0.15, 0.2 + (Number.isFinite(fatigue) ? fatigue : 0) / 150));

/**
 * Tool calibration. The credits are already spent when this opens, so there is
 * no way to back out: lock the needle at all three reference points.
 */
const CalibrationMinigame: React.FC<Props> = ({ toolLabel, fatigue, onComplete }) => (
  <MinigameFrame
    title="Calibration"
    subject={toolLabel || 'Tool'}
    brief="Lock the needle on three reference points: LOW, MID, HIGH. Each band is tighter than the last. The swing settles if you wait, but every point has a clock."
    difficulty={calibrationDifficulty(fatigue)}
    Body={CalibrationGame}
    onComplete={onComplete}
  />
);

export default CalibrationMinigame;
