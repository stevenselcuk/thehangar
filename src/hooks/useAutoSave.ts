import React, { useEffect, useRef } from 'react';
import { writeSave } from '../services/saveService.ts';
import { GameState, TabType } from '../types';

/** How often the game saves while it runs. */
export const AUTOSAVE_INTERVAL_MS = 15000;
/** How long after a milestone (level, job, event, purchase) the extra save waits. */
const MILESTONE_SAVE_DELAY_MS = 1000;

/**
 * Saves the game every AUTOSAVE_INTERVAL_MS, soon after each milestone,
 * and when the page is hidden or left.
 *
 * The interval is set up once: the callbacks are read through refs, so a
 * caller passing inline functions (a new one every render) cannot reset it.
 * The game renders many times a second, and an interval that restarts on
 * every render never fires.
 */
export const useAutoSave = (
  state: GameState,
  activeTab: TabType,
  onSaveStart: () => void,
  onSaveEnd: () => void,
  isRebootingRef: React.MutableRefObject<boolean>
) => {
  const stateRef = useRef(state);
  const activeTabRef = useRef(activeTab);
  const onSaveStartRef = useRef(onSaveStart);
  const onSaveEndRef = useRef(onSaveEnd);
  useEffect(() => {
    stateRef.current = state;
    activeTabRef.current = activeTab;
    onSaveStartRef.current = onSaveStart;
    onSaveEndRef.current = onSaveEnd;
  });

  useEffect(() => {
    const saveQuietly = () => {
      if (isRebootingRef.current) return;
      writeSave(stateRef.current, activeTabRef.current);
    };
    const saveWithIndicator = () => {
      if (isRebootingRef.current) return;
      onSaveStartRef.current();
      writeSave(stateRef.current, activeTabRef.current);
      setTimeout(() => onSaveEndRef.current(), 800);
    };

    const intervalId = setInterval(saveWithIndicator, AUTOSAVE_INTERVAL_MS);
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') saveQuietly();
    };

    window.addEventListener('beforeunload', saveQuietly);
    window.addEventListener('pagehide', saveQuietly);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('beforeunload', saveQuietly);
      window.removeEventListener('pagehide', saveQuietly);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isRebootingRef]);

  // Milestones: a level, a work order opened or closed, an event resolved,
  // or credits spent. Saved shortly after, so the moment is not lost.
  const milestone = [
    state.resources.level,
    state.activeJob?.id ?? '',
    state.activeEvent?.id ?? '',
    state.resources.credits,
  ].join('|');
  const isFirstMilestone = useRef(true);
  useEffect(() => {
    if (isFirstMilestone.current) {
      isFirstMilestone.current = false;
      return;
    }
    const id = setTimeout(() => {
      if (!isRebootingRef.current) writeSave(stateRef.current, activeTabRef.current);
    }, MILESTONE_SAVE_DELAY_MS);
    return () => clearTimeout(id);
  }, [milestone, isRebootingRef]);
};
