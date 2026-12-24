import React, { memo, useMemo, useState } from 'react';
import { LogMessage } from '../types';
import { getLogStyles } from '../utils/logUtils';

interface Props {
  logs: LogMessage[];
}

type LogFilter = 'ALL' | 'STORY' | 'OPS' | 'WARN';
type LogCategory = Exclude<LogFilter, 'ALL'>;

const LOG_FILTER_KEY = 'hangar_log_filter';

/** Story = narrative, the uncanny and flavour text; Ops = routine work; Warn = anything going wrong. */
const getLogCategory = (type: LogMessage['type']): LogCategory => {
  switch (type) {
    case 'story':
    case 'vibration':
    case 'flavor':
      return 'STORY';
    case 'warning':
    case 'error':
      return 'WARN';
    default:
      return 'OPS';
  }
};

const FILTERS: { id: LogFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'STORY', label: 'Story' },
  { id: 'OPS', label: 'Ops' },
  { id: 'WARN', label: 'Warnings' },
];

// Chip colours per category (text kept at -300/-400 for AA contrast on near-black)
const CHIP_STYLES: Record<LogFilter, { active: string; idle: string; dot: string }> = {
  ALL: {
    active: 'border-emerald-400 bg-emerald-500/15 text-emerald-300',
    idle: 'border-zinc-700 text-zinc-400 hover:text-emerald-300 hover:border-emerald-700',
    dot: 'bg-emerald-400',
  },
  STORY: {
    active: 'border-violet-400 bg-violet-500/15 text-violet-200',
    idle: 'border-zinc-700 text-zinc-400 hover:text-violet-200 hover:border-violet-700',
    dot: 'bg-violet-400',
  },
  OPS: {
    active: 'border-sky-400 bg-sky-500/15 text-sky-200',
    idle: 'border-zinc-700 text-zinc-400 hover:text-sky-200 hover:border-sky-700',
    dot: 'bg-sky-400',
  },
  WARN: {
    active: 'border-amber-400 bg-amber-500/15 text-amber-200',
    idle: 'border-zinc-700 text-zinc-400 hover:text-amber-200 hover:border-amber-700',
    dot: 'bg-amber-400',
  },
};

// Thin category rail on each entry, on top of the per-type styling from logUtils
const CATEGORY_RAIL: Record<LogCategory, string> = {
  STORY: 'shadow-[inset_3px_0_0_0_rgba(167,139,250,0.55)]',
  OPS: 'shadow-[inset_3px_0_0_0_rgba(56,189,248,0.35)]',
  WARN: 'shadow-[inset_3px_0_0_0_rgba(251,191,36,0.6)]',
};

const readFilter = (): LogFilter => {
  try {
    const v = localStorage.getItem(LOG_FILTER_KEY);
    if (v === 'ALL' || v === 'STORY' || v === 'OPS' || v === 'WARN') return v;
  } catch {
    // ignore
  }
  return 'ALL';
};

const entryStyles = (type: LogMessage['type']) => {
  // logUtils has no case for flavour text; give it a muted, italic look of its own
  if (type === 'flavor') {
    return {
      container: 'border-violet-800 text-zinc-300 italic',
      prefix: '[ ... ]',
      animation: '',
    };
  }
  return getLogStyles(type);
};

const SidebarComponent: React.FC<Props> = ({ logs }) => {
  const [filter, setFilter] = useState<LogFilter>(readFilter);

  const counts = useMemo(() => {
    const c: Record<LogFilter, number> = { ALL: logs.length, STORY: 0, OPS: 0, WARN: 0 };
    for (const log of logs) c[getLogCategory(log.type)] += 1;
    return c;
  }, [logs]);

  const visible = useMemo(
    () => (filter === 'ALL' ? logs : logs.filter((l) => getLogCategory(l.type) === filter)),
    [logs, filter]
  );

  const choose = (f: LogFilter) => {
    setFilter(f);
    try {
      localStorage.setItem(LOG_FILTER_KEY, f);
    } catch {
      // ignore
    }
  };

  return (
    <div className="h-full flex flex-col font-light text-sm">
      <div
        role="toolbar"
        aria-label="Filter log entries"
        className="sticky top-0 z-10 -mx-1 px-1 pb-3 mb-1 flex flex-wrap gap-2 bg-[#0a0a0a]/95 backdrop-blur-sm border-b border-emerald-900/40"
      >
        {FILTERS.map(({ id, label }) => {
          const s = CHIP_STYLES[id];
          const isActive = filter === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={isActive}
              onClick={() => choose(id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 border rounded-sm text-[10px] uppercase tracking-widest font-mono transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${isActive ? s.active : s.idle}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
              {label}
              <span className="opacity-80 tabular-nums">{counts[id]}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 flex flex-col space-y-3 overflow-y-auto pr-2" aria-live="polite">
        {visible.length === 0 && (
          <div className="text-[11px] uppercase tracking-widest text-zinc-400 font-mono py-6 text-center">
            -- no entries in this channel --
          </div>
        )}
        {visible.map((log, idx) => {
          const styles = entryStyles(log.type);
          const rail = CATEGORY_RAIL[getLogCategory(log.type)];
          // Calculate fade for older messages (only if there are many)
          const opacity = idx > 15 ? Math.max(0.1, 1 - idx * 0.05) : 1;

          return (
            <div
              key={log.id}
              className={`log-entry relative border-l-2 pl-3 py-2 rounded-r-sm transition-all duration-300 ${styles.container} ${styles.animation} ${rail}`}
              style={{ opacity }}
            >
              <div className="flex justify-between items-start mb-1">
                <span className="text-[9px] font-bold tracking-tighter opacity-80">
                  {styles.prefix}
                </span>
                <span className="opacity-60 text-[9px] font-mono">
                  {new Date(log.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
              <div className="leading-relaxed tracking-tight break-words">{log.text}</div>
              {log.type === 'vibration' && (
                <div className="absolute inset-0 bg-purple-500/5 pointer-events-none mix-blend-overlay" />
              )}
            </div>
          );
        })}
        <div className="h-24 shrink-0 pointer-events-none" />
        {/* Spacer at bottom for better scrolling */}
      </div>
    </div>
  );
};

// Memoize to prevent re-render when logs haven't changed
// Compare by length and first/last log IDs for quick shallow check
export default memo(SidebarComponent, (prevProps, nextProps) => {
  // If lengths differ, definitely changed
  if (prevProps.logs.length !== nextProps.logs.length) return false;

  // If empty, no change
  if (prevProps.logs.length === 0) return true;

  // Check first and last log IDs for quick comparison
  const prevFirst = prevProps.logs[0]?.id;
  const nextFirst = nextProps.logs[0]?.id;
  const prevLast = prevProps.logs[prevProps.logs.length - 1]?.id;
  const nextLast = nextProps.logs[nextProps.logs.length - 1]?.id;

  // Return true to skip re-render if IDs match
  return prevFirst === nextFirst && prevLast === nextLast;
});
