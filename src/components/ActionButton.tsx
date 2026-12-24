/// <reference types="vite/client" />
import { playSfx } from '../utils/sfx.ts';
import React, { memo, useEffect, useState } from 'react';
import { getActionRequiredLevel } from '../data/featureRegistry.ts';
import { useFocusCostModifier, usePlayerLevel } from './FocusCostContext.ts';
import { useReveal } from './reveal/RevealContext.ts';
import { formatUnlockHint, usePlayerXp } from './PlayerXpContext.ts';
import { Tooltip } from './common/Tooltip';

export interface ActionButtonProps {
  label: string;
  onClick: () => void;
  onStart?: () => void;
  cooldown?: number;
  disabled?: boolean;
  cost?: { label: string; value: number };
  description?: string;
  className?: string;
  sanity?: number; // Added sanity prop
  /**
   * The action this button dispatches. With it, a button whose action the
   * player's level has not unlocked shows as locked, with the level it needs.
   */
  actionId?: string;
  /** Reveal id, when it differs from actionId (one action, many cards). */
  revealId?: string;
}

const playClick = () => {
  playSfx('/sounds/ui_click.mp3', 0.3);
};

// Haunted Label Hook
const useHauntedLabel = (originalLabel: string, sanity: number = 100) => {
  const [glitchLabel, setGlitchLabel] = useState<string | null>(null);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (!isHovered || sanity >= 40) {
      return;
    }

    const interval = setInterval(() => {
      // 30% chance per check while hovering
      if (Math.random() < 0.3) {
        const creepyLabels = [
          'FEED IT',
          'RUN',
          "DON'T",
          'SUBMIT',
          'IT SEES',
          'NO HOPE',
          'DIE',
          'ESCAPE',
        ];
        const randomLabel = creepyLabels[Math.floor(Math.random() * creepyLabels.length)];
        setGlitchLabel(randomLabel);

        // Revert back quickly
        setTimeout(() => setGlitchLabel(null), 150);
      }
    }, 500);

    return () => {
      clearInterval(interval);
      setGlitchLabel(null);
    };
  }, [isHovered, sanity]);

  // Derived state: if high sanity, always show original. Else show glitch if active, or original.
  const displayLabel = sanity >= 40 || !glitchLabel ? originalLabel : glitchLabel;

  return { displayLabel, setIsHovered };
};

// -- Exponential Backoff & Spam Prevention --
interface SpamState {
  tier: number;
  rapidClicks: number;
  lastClickTime: number;
  lockedUntil: number;
}
const spamRegistry: Record<string, SpamState> = {};

const SPAM_THRESHOLD_MS = 2000;
const CLICKS_TO_ESCALATE = 5;
const TIER_DURATIONS = [0, 16000, 32000, 64000];
const MAX_TIER = TIER_DURATIONS.length - 1;
const RESET_IDLE_TIME = 60000;

// Badges drawn from the data-hotkey / data-hotkey-repeat attributes that
// useActionHotkeys writes onto the button (top-left: number, top-right: R).
const HOTKEY_BADGE_CLASSES = [
  'data-[hotkey]:before:content-[attr(data-hotkey)]',
  'data-[hotkey]:before:absolute data-[hotkey]:before:left-1 data-[hotkey]:before:top-1',
  'data-[hotkey]:before:z-10 data-[hotkey]:before:px-1 data-[hotkey]:before:leading-tight',
  'data-[hotkey]:before:text-[9px] data-[hotkey]:before:font-bold data-[hotkey]:before:font-mono',
  'data-[hotkey]:before:text-emerald-300 data-[hotkey]:before:border data-[hotkey]:before:border-emerald-700',
  'data-[hotkey]:before:bg-black/60',
  'data-[hotkey-repeat]:after:content-[attr(data-hotkey-repeat)]',
  'data-[hotkey-repeat]:after:absolute data-[hotkey-repeat]:after:right-1 data-[hotkey-repeat]:after:top-1',
  'data-[hotkey-repeat]:after:z-10 data-[hotkey-repeat]:after:px-1 data-[hotkey-repeat]:after:leading-tight',
  'data-[hotkey-repeat]:after:text-[9px] data-[hotkey-repeat]:after:font-bold data-[hotkey-repeat]:after:font-mono',
  'data-[hotkey-repeat]:after:text-amber-300 data-[hotkey-repeat]:after:border data-[hotkey-repeat]:after:border-amber-700',
  'data-[hotkey-repeat]:after:bg-black/60',
].join(' ');

const ActionButtonComponent: React.FC<ActionButtonProps> = ({
  label,
  onClick,
  onStart,
  cooldown = 0,
  disabled = false,
  cost,
  description,
  className = '',
  sanity = 100, // Default to 100 if not provided
  actionId,
  revealId,
}) => {
  const reveal = useReveal();
  const gateId = revealId ?? actionId;
  const [active, setActive] = useState(false);
  // Bumped when a cooldown completes, to replay the completion flash.
  const [doneCount, setDoneCount] = useState(0);
  const playerLevel = usePlayerLevel();
  const requiredLevel = actionId ? getActionRequiredLevel(actionId) : 0;
  const isLevelLocked = playerLevel < requiredLevel;
  const playerXp = usePlayerXp();
  disabled = disabled || isLevelLocked;
  const focusCostModifier = useFocusCostModifier();
  const { displayLabel, setIsHovered } = useHauntedLabel(label, sanity);
  const [isSpamLocked, setIsSpamLocked] = useState(() => {
    const state = spamRegistry[label];
    return state && state.lockedUntil > Date.now();
  });
  const [spamLockRemaining, setSpamLockRemaining] = useState(() => {
    const state = spamRegistry[label];
    return state && state.lockedUntil > Date.now()
      ? Math.ceil((state.lockedUntil - Date.now()) / 1000)
      : 0;
  });

  // Countdown interval when locked
  useEffect(() => {
    let interval: number;
    if (isSpamLocked) {
      interval = setInterval(() => {
        const state = spamRegistry[label];
        if (state && state.lockedUntil > Date.now()) {
          setSpamLockRemaining(Math.ceil((state.lockedUntil - Date.now()) / 1000));
        } else {
          setIsSpamLocked(false);
          setSpamLockRemaining(0);
          clearInterval(interval);
        }
      }, 500) as unknown as number;
    }
    return () => clearInterval(interval);
  }, [isSpamLocked, label]);

  const handleClick = () => {
    if (disabled || active || isSpamLocked) return;

    if (!import.meta.env.DEV) {
      const now = Date.now();
      const state = spamRegistry[label] || {
        tier: 0,
        rapidClicks: 0,
        lastClickTime: 0,
        lockedUntil: 0,
      };

      if (state.lockedUntil > now) {
        setIsSpamLocked(true);
        setSpamLockRemaining(Math.ceil((state.lockedUntil - Date.now()) / 1000));
        return;
      }

      if (now - Math.max(state.lastClickTime, state.lockedUntil) > RESET_IDLE_TIME) {
        state.tier = 0;
        state.rapidClicks = 0;
      }

      if (now - Math.max(state.lastClickTime, state.lockedUntil) < SPAM_THRESHOLD_MS) {
        state.rapidClicks++;
        if (state.rapidClicks >= CLICKS_TO_ESCALATE) {
          state.tier++;
          if (state.tier > MAX_TIER) {
            window.dispatchEvent(new CustomEvent('action-spam-penalty'));
            state.tier = 0;
            state.rapidClicks = 0;
            state.lockedUntil = 0;

            state.lastClickTime = now;
            spamRegistry[label] = state;
            return;
          } else {
            state.lockedUntil = now + TIER_DURATIONS[state.tier];
            state.rapidClicks = 0;
            setIsSpamLocked(true);
            setSpamLockRemaining(Math.ceil((state.lockedUntil - Date.now()) / 1000));

            state.lastClickTime = now;
            spamRegistry[label] = state;
            return;
          }
        }
      } else {
        state.rapidClicks = 1;
      }

      state.lastClickTime = now;
      spamRegistry[label] = state;
    }

    playClick();

    if (cooldown > 0) {
      if (onStart) onStart();
      setActive(true);

      // Use setTimeout to trigger completion, while CSS handles the visual animation
      setTimeout(() => {
        setActive(false);
        setDoneCount((n) => n + 1);
        onClick();
      }, cooldown);
    } else {
      onClick();
    }
  };

  // Focus costs are surcharged by fatigue and hazards before they are
  // deducted, so the base value is not what the player pays. Other resources
  // (credits, sanity, materials) are charged at face value and are shown as
  // authored.
  const isFocusCost = !!cost && cost.label.toUpperCase().startsWith('FOC');
  const chargedCostValue =
    cost && isFocusCost ? Math.round(cost.value * focusCostModifier) : cost?.value;
  const costDescription = cost ? `[COST: ${chargedCostValue} ${cost.label}] ` : '';
  const unlockHint = isLevelLocked ? formatUnlockHint(playerLevel, playerXp, requiredLevel) : '';
  const fullDescription = description || '';
  const tooltipContent =
    costDescription || fullDescription || unlockHint ? (
      <p className="text-[10px] text-emerald-500 uppercase tracking-tighter">
        {unlockHint && (
          <span className="block text-amber-400 font-bold normal-case tracking-normal mb-1">
            [LOCKED] {unlockHint}
          </span>
        )}
        {cost && <span className="text-amber-500 font-bold">{costDescription}</span>}
        {fullDescription}
      </p>
    ) : null;

  const buttonContent = (
    <div
      className={`group relative mb-4 ${className}${gateId && reveal.fresh(gateId) ? ' ui-reveal' : ''}`}
    >
      <button
        onClick={handleClick}
        disabled={disabled || active || isSpamLocked}
        data-hotkey-target={actionId ? `${actionId}:${label}` : label}
        data-hotkey-disabled={disabled ? 'true' : undefined}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`w-full relative h-12 border border-emerald-900 bg-transparent overflow-hidden ${reveal.has('ui.hotkeys') ? HOTKEY_BADGE_CLASSES : ''}
            ${disabled || isSpamLocked ? 'opacity-30 cursor-not-allowed' : 'hover:border-emerald-400 hover:bg-emerald-950/20 active:translate-y-0.5'}
          `}
      >
        {doneCount > 0 && (
          <span
            key={doneCount}
            aria-hidden="true"
            className="absolute inset-0 ui-done-flash pointer-events-none"
          />
        )}
        <div
          className="absolute left-0 top-0 h-full bg-emerald-900/40"
          style={{
            width: active ? '100%' : '0%',
            transition: active ? `width ${cooldown}ms linear` : 'none',
          }}
        />
        <span
          className={`relative z-10 font-bold uppercase tracking-widest text-sm ${displayLabel !== label || isSpamLocked ? 'text-red-500 flicker' : ''}`}
        >
          {isSpamLocked ? `LOCKED: ${spamLockRemaining}s` : active ? '...' : displayLabel}
        </span>
        {isLevelLocked && (
          <span className="absolute right-2 top-1/2 -translate-y-1/2 z-10 text-[9px] font-bold tracking-widest text-amber-400 border border-amber-700 px-1">
            LVL {requiredLevel}
          </span>
        )}
      </button>
    </div>
  );

  // Not open yet: the player does not get to see it exists.
  if (gateId && !reveal.has(gateId)) return null;

  if (tooltipContent) {
    return (
      <Tooltip content={tooltipContent} className="block w-full">
        {buttonContent}
      </Tooltip>
    );
  }

  return buttonContent;
};

// Memoize to prevent re-render when props haven't meaningfully changed
// Most ActionButtons remain static except for disabled state changes
export default memo(ActionButtonComponent, (prevProps, nextProps) => {
  return (
    prevProps.label === nextProps.label &&
    prevProps.disabled === nextProps.disabled &&
    prevProps.cooldown === nextProps.cooldown &&
    prevProps.cost?.value === nextProps.cost?.value &&
    prevProps.cost?.label === nextProps.cost?.label &&
    prevProps.description === nextProps.description &&
    prevProps.className === nextProps.className &&
    prevProps.sanity === nextProps.sanity &&
    prevProps.actionId === nextProps.actionId &&
    prevProps.revealId === nextProps.revealId
    // Note: onClick and onStart are intentionally not compared
  );
});
