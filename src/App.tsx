import React, { Suspense, useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { SoundProvider, useSound } from './context/SoundContext.tsx';

import { HelmetProvider } from 'react-helmet-async';
import ActionPanel from './components/ActionPanel.tsx';
import CrtOverlay from './components/CrtOverlay.tsx';
import CursorEffect from './components/CursorEffect.tsx';
import HazardBar from './components/HazardBar.tsx';
import ResourceBar from './components/ResourceBar.tsx';
import RevealProvider from './components/reveal/RevealProvider.tsx';
import { RESOURCE_REVEAL_IDS } from './data/unlocks.ts';
import { isRevealed } from './logic/unlockEngine.ts';
import SEO from './components/SEO.tsx';
import Sidebar from './components/Sidebar.tsx';
import { DevModeProvider } from './context/DevModeContext.tsx';
import { generateNightShiftLogs } from './data/nightShiftLogs.ts';
import { PAGE_TITLE_FEEDS } from './data/flavor.ts';
import { useDevMode } from './hooks/useDevMode.ts';

import { useMobileNotifications } from './hooks/useMobileNotifications.ts';
import { useTabBadges } from './hooks/useTabBadges.ts';
import { useWindowSize } from './hooks/useWindowSize.ts';
import { TabType } from './types.ts';
import { isDead } from './logic/deathConditions.ts';

const AboutModal = React.lazy(() => import('./components/AboutModal.tsx'));
const ArchiveTerminalModal = React.lazy(() => import('./components/ArchiveTerminalModal.tsx'));
const CalibrationMinigame = React.lazy(() => import('./components/CalibrationMinigame.tsx'));
const MinigameHost = React.lazy(() => import('./components/minigames/MinigameHost.tsx'));

const DevModeModal = React.lazy(() => import('./components/DevModeModal.tsx'));
const MaintenanceTerminalModal = React.lazy(
  () => import('./components/MaintenanceTerminalModal.tsx')
);
const PersonalIdCardModal = React.lazy(() => import('./components/PersonalIdCardModal.tsx'));
const BulletinBoardModal = React.lazy(() => import('./components/BulletinBoardModal.tsx'));
const EndingScreen = React.lazy(() => import('./components/EndingScreen.tsx'));
const OnboardingScreen = React.lazy(() => import('./components/OnboardingScreen.tsx'));

import { useAutoSave } from './hooks/useAutoSave.ts';
import { useGameEngine } from './hooks/useGameEngine.ts';
import { hasCompletedOnboarding, isTabUnlocked } from './services/LevelManager.ts';
import { gameReducer } from './state/gameReducer.ts';
import { loadState } from './state/initialState.ts';

import NotificationContainer from './components/common/NotificationContainer.tsx';
import { NotificationProvider } from './context/NotificationContext.tsx';
import { useNotification } from './hooks/useNotification.ts';
import { getEndingEpilogue } from './logic/storyState.ts';

import ReloadPrompt from './components/ReloadPrompt.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import { buildDossier } from './logic/dossier.ts';
import { isMinigameAction } from './data/minigames.ts';
import { getVisualSettings } from './hooks/useVisualSettings.ts';
import { eraseSave, pickLoadableKey, SAVE_KEY, TAB_KEY } from './services/saveService.ts';

const WIP_WARNING_KEY = 'hasSeenWipWarning__build_206';

const LoadingFallback = () => (
  <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/80 ">
    <div className="text-emerald-500 text-xs uppercase tracking-widest border border-emerald-900/50 bg-[var(--bg-raised)] px-6 py-4 ">
      LOADING RESOURCE...
    </div>
  </div>
);

const TabLabel: React.FC<{ tab: TabType; hasNew: boolean }> = ({ tab, hasNew }) => (
  <span className="relative inline-flex items-center">
    {tab.replace(/_/g, ' ')}
    {hasNew && (
      <>
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -right-2.5 h-1.5 w-1.5 rounded-full bg-amber-400 "
        />
        <span className="sr-only"> (new)</span>
      </>
    )}
  </span>
);

const AppContent: React.FC = () => {
  const [state, dispatch] = useReducer(gameReducer, undefined, () =>
    loadState(pickLoadableKey() ?? SAVE_KEY)
  );
  const [panelResets, setPanelResets] = useState(0);

  const [activeTab, setActiveTab] = useState<TabType>(() => {
    const savedTab = localStorage.getItem(TAB_KEY);
    if (savedTab === 'APRON' || savedTab === 'LINE_MAINT') return TabType.APRON_LINE;
    if (savedTab === 'TRAINING_DEPT') return TabType.TRAINING;
    if (savedTab && Object.values(TabType).includes(savedTab as TabType))
      return savedTab as TabType;
    return TabType.APRON_LINE;
  });

  const { play, playUrl } = useSound();
  const [mobileView, setMobileView] = useState<'ACTIONS' | 'LOGS'>('ACTIONS');
  const [isResourceDrawerOpen, setIsResourceDrawerOpen] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const { addNotification, removeNotification } = useNotification();

  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [pendingMinigame, setPendingMinigame] = useState<{
    type: string;
    payload?: Record<string, unknown>;
  } | null>(null);
  const [isIdCardOpen, setIsIdCardOpen] = useState(false);
  const [isBulletinBoardOpen, setIsBulletinBoardOpen] = useState(false);
  const [isArchiveTerminalOpen, setIsArchiveTerminalOpen] = useState(false);
  const [isMaintenanceTerminalOpen, setIsMaintenanceTerminalOpen] = useState(false);
  const isRebootingRef = useRef(false);
  const hasPlayedGameOverSoundRef = useRef(false);
  const { isDevModeActive } = useDevMode();

  // Custom hook for game loop
  useGameEngine(state, dispatch, activeTab);

  // Custom hook for auto-saving
  useAutoSave(
    state,
    activeTab,
    () => setIsSaving(true),
    () => setIsSaving(false),
    isRebootingRef
  );

  // Mobile Notifications Hook
  useMobileNotifications(state.logs, addNotification);

  // Unread dots on the navigation (UI-only, stored in localStorage)
  const { width: viewportWidth } = useWindowSize();
  const isDesktop = viewportWidth >= 768; // Tailwind `md`
  const badges = useTabBadges(state, activeTab, isDesktop || mobileView === 'LOGS');

  // WIP Warning Effect
  useEffect(() => {
    const hasSeenWip = localStorage.getItem(WIP_WARNING_KEY);
    if (!hasSeenWip) {
      addNotification({
        id: 'system-wip-notice', // Fixed ID
        title: 'SYSTEM NOTICE',
        message:
          'Active Development In Progress. Expect frequent updates, visual glitches, and potential instability.',
        variant: 'system',
        duration: 8000, // Auto-hide after 8 seconds
        actions: [
          {
            label: 'Initialize',
            onClick: () => {
              localStorage.setItem(WIP_WARNING_KEY, 'true');
              removeNotification('system-wip-notice');
            },
          },
        ],
      });
    }
  }, [addNotification, removeNotification, play]);

  // Night Shift Logic (Offline Progression)
  useEffect(() => {
    const lastUpdate = state.lastUpdate;
    if (!lastUpdate) return;

    const now = Date.now();
    const timeAway = now - lastUpdate;
    const hoursAway = timeAway / (1000 * 60 * 60);

    if (hoursAway >= 1) {
      // Calculate logs
      const newLogs = generateNightShiftLogs(hoursAway, state.resources.sanity);

      dispatch({ type: 'APPEND_LOGS', payload: newLogs });

      // Notify user
      addNotification({
        id: 'night-shift-report',
        title: 'NIGHT SHIFT REPORT',
        message: `Crew active for ${Math.floor(hoursAway)} hours while you were away. Check logs for details.`,
        variant: 'info',
        duration: 10000,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run once on mount

  // Notification Queue Consumer
  useEffect(() => {
    if (state.notificationQueue.length > 0) {
      state.notificationQueue.forEach((notif) => {
        addNotification({
          id: notif.id,
          title: notif.title,
          message: notif.message,
          variant: notif.variant,
          duration: notif.duration,
          actions: notif.actions,
        });

        // Sound Effects
        if (notif.variant === 'levelup') play('LEVEL_UP');
        if (notif.variant === 'hazard' || notif.variant === 'danger') play('ALARM');
        if (notif.variant === 'system') play('CLICK');
      });

      // Clear queue to prevent reprocessing
      dispatch({ type: 'CLEAR_NOTIFICATIONS' });
    }
  }, [state.notificationQueue, addNotification, dispatch, play]);

  // Effect for Game Over sound
  useEffect(() => {
    if (isDead(state.resources) && !hasPlayedGameOverSoundRef.current) {
      play('SHOCKED');
      hasPlayedGameOverSoundRef.current = true;
    }
  }, [state.resources, play]);

  // Effect for Suspicion reaching 50%
  const hasPlayedSuspicionThemeRef = useRef(false);
  useEffect(() => {
    if (state.resources.suspicion >= 50 && !hasPlayedSuspicionThemeRef.current) {
      playUrl('/sounds/theme_1.mp3', 0.2); // Low volume
      hasPlayedSuspicionThemeRef.current = true;
    }
  }, [state.resources.suspicion, playUrl]);

  // Effect for Health decrease
  const prevHealthRef = useRef(state.resources.health);
  useEffect(() => {
    if (state.resources.health < prevHealthRef.current) {
      play('SHOCKED');
    }
    prevHealthRef.current = state.resources.health;
  }, [state.resources.health, play]);

  // Progressive reveal: what the player has been shown so far.
  const rv = (id: string) => isRevealed(state.progression, id);
  const fresh = (id: string) => {
    const at = state.progression?.unlocked[id];
    return at !== undefined && at > 0 && state.time.totalPlayTime - at < 6000;
  };
  const isTabOpen = (t: TabType) => isTabUnlocked(t, state) && rv(`tab.${t}`);
  const showHeader = rv('ui.header');
  const showTabs = rv('ui.tabs');
  const showLog = rv('ui.log');
  const showResources = RESOURCE_REVEAL_IDS.some(rv);

  // Redirect if active tab is locked
  useEffect(() => {
    const open = (t: TabType) =>
      isTabUnlocked(t, state) && isRevealed(state.progression, `tab.${t}`);
    if (!open(activeTab)) {
      // Find first unlocked tab
      const firstUnlocked = Object.values(TabType).find(open);
      if (firstUnlocked) {
        setActiveTab(firstUnlocked);
      }
    }
  }, [activeTab, state]);

  // ── Browser-tab marquee ticker ─────────────────────────────────────────
  // Scrolls each feed text character-by-character across the tab title,
  // then pauses briefly showing the location before starting the next item.
  const titleFeedIndexRef = useRef(0);
  const titleFeedOrderRef = useRef<number[]>([]);
  const titleTickerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const titlePauseRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Build a shuffled play-order once per session
    if (titleFeedOrderRef.current.length === 0) {
      const order = PAGE_TITLE_FEEDS.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      titleFeedOrderRef.current = order;
    }

    const TAB_WIDTH = 38; // visible chars in a typical browser tab
    const FRAME_MS = 120; // ms per character shift
    const PAUSE_MS = 1800; // ms to show location between items

    const locationTitle = `THE HANGAR // ${activeTab.replace(/_/g, ' ')}`;

    const stopAll = () => {
      if (titleTickerRef.current) clearInterval(titleTickerRef.current);
      if (titlePauseRef.current) clearTimeout(titlePauseRef.current);
    };

    const scrollText = (raw: string) => {
      // Pad the string so it scrolls fully in from the right and out to the left
      const padded = ' '.repeat(TAB_WIDTH) + raw + ' '.repeat(TAB_WIDTH);
      let pos = 0;

      titleTickerRef.current = setInterval(() => {
        document.title = padded.slice(pos, pos + TAB_WIDTH);
        pos += 1;

        if (pos >= padded.length - TAB_WIDTH) {
          // Text has scrolled off — pause, show location, then start next item
          stopAll();
          document.title = locationTitle;
          titlePauseRef.current = setTimeout(() => {
            titleFeedIndexRef.current += 1;
            const order = titleFeedOrderRef.current;
            const idx = order[titleFeedIndexRef.current % order.length];
            scrollText(PAGE_TITLE_FEEDS[idx]);
          }, PAUSE_MS);
        }
      }, FRAME_MS);
    };

    // Kick off immediately with a short pause after mount / tab change
    document.title = locationTitle;
    titlePauseRef.current = setTimeout(() => {
      const order = titleFeedOrderRef.current;
      const idx = order[titleFeedIndexRef.current % order.length];
      scrollText(PAGE_TITLE_FEEDS[idx]);
    }, PAUSE_MS);

    return stopAll;
  }, [activeTab]);

  const [isBlackout, setIsBlackout] = useState(false);
  const prevEventIdRef = useRef<string | null>(null);

  // Effect to play alarm on new event
  useEffect(() => {
    if (state.activeEvent && state.activeEvent.id !== prevEventIdRef.current) {
      play('ALARM');
      prevEventIdRef.current = state.activeEvent.id;
    } else if (!state.activeEvent) {
      prevEventIdRef.current = null;
    }
  }, [state.activeEvent, play]);

  // Memoize onAction callback to prevent unnecessary re-renders
  const onAction = useCallback(
    (type: string, payload?: Record<string, unknown>) => {
      if (type === 'COMPLETE_AOG_DEPLOYMENT') {
        setActiveTab(TabType.APRON_LINE);
        // Fall through to dispatch
      }
      if (type === 'SHOW_ID_CARD') {
        play('CLICK');
        setIsIdCardOpen(true);
        return;
      }
      if (type === 'OPEN_ARCHIVE_TERMINAL') {
        play('CLICK');
        setIsArchiveTerminalOpen(true);
        return;
      }
      if (type === 'OPEN_MAINTENANCE_TERMINAL') {
        play('CLICK');
        setIsMaintenanceTerminalOpen(true);
        return;
      }
      if (type === 'START_NAP_VISUAL') {
        setIsBlackout(true);
        const sleepDuration = (payload?.duration as number) || 4000;
        setTimeout(() => setIsBlackout(false), sleepDuration);
        return;
      }

      // Actions with a minigame open it first; the result comes back through here.
      if (
        isMinigameAction(type) &&
        payload?.minigameResult === undefined &&
        getVisualSettings().minigamesEnabled
      ) {
        play('CLICK');
        setPendingMinigame({ type, payload });
        return;
      }

      // Inject triggerEvent so reducers can trigger side effects
      dispatch({
        type: 'ACTION',
        payload: {
          type,
          payload: {
            ...payload,
            triggerEvent: (t: string, id?: string) =>
              dispatch({ type: 'TRIGGER_EVENT', payload: { type: t, id } }),
          },
        },
      });
    },
    [dispatch, play]
  );

  // Handle action-spam-penalty event globally
  useEffect(() => {
    const handleSpamPenalty = () => {
      onAction('ACTION_SPAM_PENALTY');
    };
    window.addEventListener('action-spam-penalty', handleSpamPenalty);
    return () => window.removeEventListener('action-spam-penalty', handleSpamPenalty);
  }, [onAction]);

  const handleAppReset = () => {
    isRebootingRef.current = true;
    eraseSave();
    window.location.reload();
  };

  // Level 0 Onboarding - one-time NDA/Offer/ID card sequence
  if (!hasCompletedOnboarding(state)) {
    return (
      <Suspense fallback={<div className="bg-black h-screen w-screen" />}>
        <OnboardingScreen gameState={state} dispatch={dispatch} />
      </Suspense>
    );
  }

  if (state.flags.endingTriggered) {
    return (
      <Suspense fallback={<div className="bg-black h-screen w-screen" />}>
        <EndingScreen
          endingType={state.flags.endingTriggered}
          epilogue={getEndingEpilogue(state)}
          dossier={buildDossier(state)}
          onReset={handleAppReset}
        />
      </Suspense>
    );
  }

  if (isDead(state.resources)) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center text-red-500 bg-black">
        <h1 className="text-6xl font-black mb-8 tracking-tighter flicker">SYSTEM FAILURE</h1>
        <p className="text-xs uppercase mb-12 tracking-[0.5em] opacity-50">
          Shift terminated by External Protocol
        </p>
        <button
          onClick={() => {
            // The shift ended: this run is over. eraseSave keeps a copy.
            isRebootingRef.current = true;
            eraseSave();
            window.location.reload();
          }}
          className="px-10 py-5 border-2 border-red-600 font-bold hover:bg-red-600 hover:text-white transition-all focus:outline-none focus:ring-4 focus:ring-red-500"
        >
          REBOOT
        </button>
      </div>
    );
  }

  const rootClasses = `flex flex-col h-dvh select-none bg-black text-emerald-500 overflow-hidden ${state.flags.isHallucinating ? 'hallucination' : ''} ${state.flags.isAfraid ? 'fear-state' : ''} ${state.resources.sanity < 40 ? 'breathing-ui' : ''}`;

  return (
    <RevealProvider progression={state.progression} playTime={state.time.totalPlayTime}>
      <div className={rootClasses}>
        {/* Blackout Overlay */}
        <div
          className={`fixed inset-0 z-[2000] bg-black transition-opacity duration-[1500ms] ${isBlackout ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        />

        <h1 className="sr-only">The Hangar: An Incremental Mystery RPG</h1>

        <SEO
          title={`THE HANGAR // ${activeTab.replace(/_/g, ' ')}`}
          description="Uncover a terrifying conspiracy in this text-based incremental mystery game."
          keywords="incremental game, text rpg, mystery, horror, aviation, mechanic"
        />

        {isAboutModalOpen && (
          <ErrorBoundary scope="panel" onClose={() => setIsAboutModalOpen(false)}>
            <Suspense fallback={<LoadingFallback />}>
              <AboutModal
                state={state}
                onAction={onAction}
                onClose={() => setIsAboutModalOpen(false)}
                onReset={handleAppReset}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {isIdCardOpen && (
          <ErrorBoundary scope="panel" onClose={() => setIsIdCardOpen(false)}>
            <Suspense fallback={<LoadingFallback />}>
              <PersonalIdCardModal state={state} onClose={() => setIsIdCardOpen(false)} />
            </Suspense>
          </ErrorBoundary>
        )}
        {isArchiveTerminalOpen && (
          <ErrorBoundary scope="panel" onClose={() => setIsArchiveTerminalOpen(false)}>
            <Suspense fallback={<LoadingFallback />}>
              <ArchiveTerminalModal
                state={state}
                onAction={onAction}
                onClose={() => setIsArchiveTerminalOpen(false)}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {isMaintenanceTerminalOpen && (
          <ErrorBoundary scope="panel" onClose={() => setIsMaintenanceTerminalOpen(false)}>
            <Suspense fallback={<LoadingFallback />}>
              <MaintenanceTerminalModal
                state={state}
                onAction={onAction}
                onClose={() => setIsMaintenanceTerminalOpen(false)}
              />
            </Suspense>
          </ErrorBoundary>
        )}
        {isBulletinBoardOpen && (
          <ErrorBoundary scope="panel" onClose={() => setIsBulletinBoardOpen(false)}>
            <Suspense fallback={<LoadingFallback />}>
              <BulletinBoardModal state={state} onClose={() => setIsBulletinBoardOpen(false)} />
            </Suspense>
          </ErrorBoundary>
        )}

        {pendingMinigame && (
          <ErrorBoundary scope="panel" onClose={() => setPendingMinigame(null)}>
            <Suspense fallback={<LoadingFallback />}>
              <MinigameHost
                actionType={pendingMinigame.type}
                state={state}
                onCancel={() => setPendingMinigame(null)}
                onComplete={(result) => {
                  const { type, payload } = pendingMinigame;
                  setPendingMinigame(null);
                  onAction(type, { ...payload, minigameResult: result });
                }}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {state.calibrationMinigame.active && (
          <Suspense fallback={<LoadingFallback />}>
            <CalibrationMinigame
              toolLabel={state.calibrationMinigame.toolLabel || ''}
              fatigue={state.hfStats.fatigue}
              onComplete={(result) =>
                onAction('FINISH_CALIBRATION_MINIGAME', {
                  toolId: state.calibrationMinigame.toolId,
                  result,
                })
              }
            />
          </Suspense>
        )}

        {isDevModeActive && (
          <Suspense fallback={null}>
            <DevModeModal gameState={state} dispatch={dispatch} onReset={handleAppReset} />
          </Suspense>
        )}

        {!showHeader && (
          <button
            type="button"
            onClick={() => {
              play('CLICK');
              setIsAboutModalOpen(true);
            }}
            className="fixed top-2 right-3 z-50 px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-widest text-emerald-700 hover:text-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            aria-label="System settings"
          >
            [SYS]
          </button>
        )}
        {showHeader && (
          <header
            className={`border-b border-emerald-900 bg-[var(--bg-raised)] z-50 flex flex-col md:flex-row md:items-stretch md:h-14 shrink-0 transition-all duration-300${fresh('ui.header') ? ' ui-reveal' : ''}`}
          >
            {/* Top Row (Mobile): Logo + Status / Left Side (Desktop): Logo + Tabs */}
            <div className="flex items-center justify-between md:justify-start w-full md:w-auto border-b md:border-b-0 border-emerald-900/50 md:border-r h-12 md:h-auto px-4 md:px-0">
              <button
                onClick={() => {
                  play('CLICK');
                  setIsAboutModalOpen(true);
                }}
                title="Open your personnel file (skills, profile)"
                aria-label={
                  state.proficiency.skillPoints > 0
                    ? `Open your personnel file: ${state.proficiency.skillPoints} skill points to spend`
                    : 'Open your personnel file'
                }
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-sm flex-shrink-0 md:ml-4 md:mr-4 flex items-center text-left"
              >
                <span className="relative">
                  <img
                    src="/images/logo.png"
                    alt="THE HANGAR logo"
                    className="h-6 w-6 md:h-8 md:w-8 transition-all duration-300"
                  />
                  {state.proficiency.skillPoints > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-4 h-4 px-1 rounded-full bg-amber-400 text-black text-[9px] font-black leading-4 text-center ">
                      {state.proficiency.skillPoints}
                    </span>
                  )}
                </span>
                <div className="hidden md:flex flex-col ml-3 justify-center">
                  <span className="text-emerald-500 font-bold uppercase tracking-widest text-xs leading-none">
                    WALKER & MORLEY
                  </span>
                  <span className="text-emerald-600 text-[9px] uppercase tracking-[0.2em] leading-none mt-1">
                    Maintaining the Unseen
                  </span>
                </div>
              </button>

              {/* Mobile Status Display (Hidden on Desktop) */}
              <div className="md:hidden flex items-center space-x-2 text-[10px] uppercase font-bold text-emerald-600">
                {isSaving && (
                  <div className="text-emerald-400 text-[8px] tracking-[0.2em]">SYNC</div>
                )}
                <button
                  onClick={() => {
                    play('CLICK');
                    setIsResourceDrawerOpen(!isResourceDrawerOpen);
                  }}
                  className={`ml-2 px-2 py-1 border ${isResourceDrawerOpen ? 'border-emerald-500 text-emerald-500 bg-emerald-900/20' : 'border-emerald-900/50 text-emerald-500'} rounded transition-colors`}
                >
                  RESOURCES {isResourceDrawerOpen ? '▲' : '▼'}
                </button>
              </div>

              {showTabs && (
                <div
                  className={`hidden md:flex bg-[var(--bg)] border-l border-emerald-900/50 h-full${fresh('ui.tabs') ? ' ui-reveal' : ''}`}
                >
                  {Object.values(TabType)
                    .filter(
                      (t) => (t !== TabType.AOG_DEPLOYMENT || state.aog.active) && isTabOpen(t)
                    )
                    .map((t) => (
                      <button
                        key={t}
                        onClick={() => {
                          play('CLICK');
                          setActiveTab(t);
                        }}
                        className={`px-4 min-w-[120px] h-full border-r border-emerald-900/50 last:border-r-0 text-[10px] uppercase transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-inset whitespace-nowrap
                  ${activeTab === t ? 'bg-emerald-900/20 text-emerald-400 shadow-[inset_0_0_20px_color-mix(in_srgb,var(--ph-500)_10%,transparent)]' : 'text-emerald-600 hover:text-emerald-400 hover:bg-emerald-900/10'}`}
                      >
                        <TabLabel tab={t} hasNew={badges.tabs.has(t)} />
                      </button>
                    ))}
                </div>
              )}
            </div>

            {/* Mobile Tabs Row (Scrollable) */}
            {showTabs && (
              <div className="md:hidden flex overflow-x-auto scrollbar-hide bg-[var(--bg)] border-b border-emerald-900/50 h-10 w-full">
                {Object.values(TabType)
                  .filter((t) => (t !== TabType.AOG_DEPLOYMENT || state.aog.active) && isTabOpen(t))
                  .map((t) => (
                    <button
                      key={t}
                      onClick={() => {
                        // Center the clicked tab if possible - simple smooth scroll to view
                        const btn = document.getElementById(`tab-btn-${t}`);
                        btn?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'nearest',
                          inline: 'center',
                        });
                        play('CLICK');
                        setActiveTab(t);
                      }}
                      id={`tab-btn-${t}`}
                      className={`flex-shrink-0 px-4 h-full border-r border-emerald-900/50 text-[10px] uppercase transition-all duration-200 focus:outline-none whitespace-nowrap flex items-center
                  ${activeTab === t ? 'bg-emerald-900/20 text-emerald-400 shadow-[inset_0_0_20px_color-mix(in_srgb,var(--ph-500)_10%,transparent)]' : 'text-emerald-600 hover:text-emerald-400 hover:bg-emerald-900/10'}`}
                    >
                      <TabLabel tab={t} hasNew={badges.tabs.has(t)} />
                    </button>
                  ))}
              </div>
            )}

            {/* Desktop Status (Hidden on Mobile) */}
            <div className="hidden md:flex items-stretch space-x-6 text-[10px] uppercase font-bold text-emerald-600 ml-auto">
              {isSaving && (
                <div className="text-emerald-400 text-[8px] tracking-[0.2em] self-center">
                  SYNCING...
                </div>
              )}
            </div>
          </header>
        )}
        <HazardBar hazards={state.activeHazards} />

        {/* Resource Bar - Sliding Drawer on Mobile */}
        {showResources && (
          <div
            className={`overflow-hidden transition-all duration-300 ease-in-out ${isResourceDrawerOpen ? 'max-h-[500px] border-b border-emerald-900/50' : 'max-h-0 md:max-h-none'} md:block`}
          >
            <ResourceBar
              resources={state.resources}
              inventory={state.inventory}
              hfStats={state.hfStats}
              flags={state.flags}
            />
          </div>
        )}

        <div className="flex flex-1 overflow-hidden">
          <div
            className={
              showLog
                ? `w-full md:w-1/2 p-4 md:p-6 overflow-y-auto border-r border-emerald-900/20 bg-[#0d0d0d] ${mobileView === 'ACTIONS' ? 'block' : 'hidden md:block'}`
                : 'w-full p-4 md:p-6 overflow-y-auto bg-[#0d0d0d] flex justify-center'
            }
          >
            <ErrorBoundary
              key={`${activeTab}-${panelResets}`}
              scope="panel"
              onClose={() => setPanelResets((n) => n + 1)}
            >
              <div className={showLog ? 'ui-tab-in' : 'ui-tab-in w-full max-w-xl pt-[12vh]'}>
                <ActionPanel
                  activeTab={activeTab}
                  state={state}
                  onAction={onAction}
                  onOpenBulletinBoard={() => setIsBulletinBoardOpen(true)}
                />
              </div>
            </ErrorBoundary>
          </div>
          {showLog && (
            <div
              className={`w-full md:w-1/2 p-4 md:p-6 bg-[var(--bg-raised)] overflow-y-auto ${mobileView === 'LOGS' ? 'block' : 'hidden md:block'}${fresh('ui.log') ? ' ui-reveal' : ''}`}
            >
              <Sidebar logs={state.logs} />
            </div>
          )}
        </div>

        {/* Mobile bottom bar: switch between the active panel and the log */}
        {showLog && (
          <nav
            aria-label="Mobile view"
            className="md:hidden shrink-0 flex border-t border-emerald-900/60 bg-[var(--bg)] pb-[env(safe-area-inset-bottom)]"
          >
            {(
              [
                { id: 'ACTIONS', label: 'Active Panel', sub: activeTab.replace(/_/g, ' ') },
                { id: 'LOGS', label: 'System Logs', sub: `${state.logs.length} entries` },
              ] as const
            ).map(({ id, label, sub }) => {
              const isActive = mobileView === id;
              const showCount = id === 'LOGS' && badges.newLogCount > 0;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    play('CLICK');
                    setMobileView(id);
                  }}
                  className={`relative flex-1 min-h-[52px] flex flex-col items-center justify-center gap-0.5 uppercase tracking-wider focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400 ${isActive ? 'text-emerald-300 bg-emerald-900/20 shadow-[inset_0_2px_0_0_rgb(16,185,129)]' : 'text-emerald-500 hover:bg-emerald-900/10'}`}
                >
                  <span className="text-[11px] font-bold flex items-center gap-1.5">
                    {label}
                    {showCount && (
                      <span className="min-w-4 h-4 px-1 rounded-full bg-amber-400 text-black text-[9px] font-black leading-4 text-center">
                        {badges.newLogCount > 9 ? '9+' : badges.newLogCount}
                        <span className="sr-only"> new</span>
                      </span>
                    )}
                  </span>
                  <span className="text-[9px] text-zinc-400 tracking-widest truncate max-w-[90%]">
                    {sub}
                  </span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </RevealProvider>
  );
};

const App: React.FC = () => {
  return (
    <DevModeProvider>
      <SoundProvider>
        <NotificationProvider>
          <CrtOverlay />
          <CursorEffect />
          <HelmetProvider>
            <AppContent />
            <ReloadPrompt />
            <NotificationContainer />
          </HelmetProvider>
        </NotificationProvider>
      </SoundProvider>
    </DevModeProvider>
  );
};

export default App;
