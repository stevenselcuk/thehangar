import { useEffect, useMemo, useState } from 'react';
import { isTabUnlocked } from '../services/LevelManager.ts';
import { GameState, TabType } from '../types.ts';

/**
 * UI-only "unread" tracking for the navigation. Nothing here touches game state:
 * what the player has looked at is stored in localStorage, per device.
 */
interface SeenRecord {
  visited: string[];
  /** Mail ids the player has been shown (by visiting the Office, where the mail client lives) */
  mail: string[];
  bulletin: number;
  aogStart: number;
  lastLogId: string | null;
}

export const TAB_SEEN_KEY = 'hangar_tab_seen_v1';

const unlockedTabs = (state: GameState) =>
  Object.values(TabType).filter((t) => isTabUnlocked(t, state));

const seed = (state: GameState): SeenRecord => ({
  // A player who already has these tabs has found them; don't light up the whole bar
  visited: unlockedTabs(state),
  // Unread mail stays "new" so an unopened letter still gets its dot
  mail: (state.mail || []).filter((m) => m.read).map((m) => m.id),
  bulletin: state.bulletinBoard?.lastUpdate ?? 0,
  aogStart: state.aog?.active ? state.aog.startTime : 0,
  lastLogId: state.logs[0]?.id ?? null,
});

const load = (state: GameState): SeenRecord => {
  try {
    const raw = localStorage.getItem(TAB_SEEN_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SeenRecord>;
      const s = seed(state);
      return {
        visited: Array.isArray(p.visited) ? p.visited : s.visited,
        mail: Array.isArray(p.mail) ? p.mail : s.mail,
        bulletin: typeof p.bulletin === 'number' ? p.bulletin : s.bulletin,
        aogStart: typeof p.aogStart === 'number' ? p.aogStart : s.aogStart,
        lastLogId: typeof p.lastLogId === 'string' ? p.lastLogId : s.lastLogId,
      };
    }
  } catch {
    // fall through to seed
  }
  return seed(state);
};

const save = (rec: SeenRecord) => {
  try {
    localStorage.setItem(TAB_SEEN_KEY, JSON.stringify(rec));
  } catch {
    // ignore
  }
};

export interface TabBadges {
  /** Tabs with something new since the player last opened them */
  tabs: Set<TabType>;
  /** Log entries that arrived while the log view was hidden (mobile) */
  newLogCount: number;
}

export const useTabBadges = (
  state: GameState,
  activeTab: TabType,
  logsVisible: boolean
): TabBadges => {
  const [seen, setSeen] = useState<SeenRecord>(() => load(state));

  const mailIds = (state.mail || []).map((m) => m.id).join('|');
  const bulletin = state.bulletinBoard?.lastUpdate ?? 0;
  const aogStart = state.aog?.active ? state.aog.startTime : 0;
  const newestLogId = state.logs[0]?.id ?? null;

  // Mark what is on screen as seen, including content that arrives while it is open.
  // Done during render (React's "adjust state when props change" pattern), not in an effect.
  let next: SeenRecord = seen;
  const patch = (p: Partial<SeenRecord>) => {
    next = { ...next, ...p };
  };
  if (!seen.visited.includes(activeTab)) patch({ visited: [...seen.visited, activeTab] });
  if (activeTab === TabType.OFFICE && mailIds) {
    const ids = mailIds.split('|');
    if (ids.some((id) => !seen.mail.includes(id))) patch({ mail: ids });
  }
  if (activeTab === TabType.HANGAR && seen.bulletin !== bulletin) patch({ bulletin });
  if (activeTab === TabType.AOG_DEPLOYMENT && seen.aogStart !== aogStart) patch({ aogStart });
  if (logsVisible && seen.lastLogId !== newestLogId) patch({ lastLogId: newestLogId });
  if (next !== seen) setSeen(next);

  // Persist (localStorage is the external system here)
  useEffect(() => save(seen), [seen]);

  const tabs = useMemo(() => {
    const out = new Set<TabType>();
    for (const t of unlockedTabs(state)) {
      if (t === activeTab) continue;
      if (t === TabType.AOG_DEPLOYMENT && !state.aog.active) continue;
      if (!seen.visited.includes(t)) out.add(t);
    }
    if (activeTab !== TabType.OFFICE) {
      const hasNewMail = (state.mail || []).some((m) => !m.read && !seen.mail.includes(m.id));
      if (hasNewMail) out.add(TabType.OFFICE);
    }
    if (activeTab !== TabType.HANGAR && bulletin > seen.bulletin) out.add(TabType.HANGAR);
    if (activeTab !== TabType.AOG_DEPLOYMENT && aogStart && aogStart !== seen.aogStart) {
      out.add(TabType.AOG_DEPLOYMENT);
    }
    return out;
  }, [seen, activeTab, state, bulletin, aogStart]);

  const newLogCount = useMemo(() => {
    if (logsVisible) return 0;
    const idx = state.logs.findIndex((l) => l.id === seen.lastLogId);
    return idx === -1 ? state.logs.length : idx;
  }, [logsVisible, state.logs, seen.lastLogId]);

  return { tabs, newLogCount };
};
