import React, { memo } from 'react';
import { Trend } from '../hooks/useValueHistory.ts';

interface SparklineProps {
  history: number[];
  trend: Trend;
  /** Which direction is good news. Suspicion: 'down'. Credits: 'up'. */
  good?: 'up' | 'down';
  width?: number;
  height?: number;
  label: string;
}

const ARROWS: Record<Trend, string> = { up: '↑', down: '↓', flat: '→' };

const trendColor = (trend: Trend, good: 'up' | 'down'): string => {
  if (trend === 'flat') return 'text-zinc-400';
  return trend === good ? 'text-emerald-400' : 'text-red-400';
};

/** A trend arrow and a tiny line of the recent samples. */
const SparklineComponent: React.FC<SparklineProps> = ({
  history,
  trend,
  good = 'up',
  width = 36,
  height = 10,
  label,
}) => {
  const color = trendColor(trend, good);
  const min = Math.min(...history);
  const max = Math.max(...history);
  const span = max - min || 1;
  const step = history.length > 1 ? width / (history.length - 1) : 0;
  const points = history
    .map((v, i) => {
      const x = history.length > 1 ? i * step : width;
      const y = max === min ? height / 2 : height - ((v - min) / span) * (height - 2) - 1;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <span
      className={`inline-flex items-center gap-1 ${color}`}
      role="img"
      aria-label={`${label} trend: ${trend === 'flat' ? 'steady' : trend}`}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="overflow-visible"
        aria-hidden="true"
      >
        {history.length > 1 && (
          <polyline
            points={points}
            fill="none"
            stroke="currentColor"
            strokeWidth={1}
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity={0.8}
          />
        )}
      </svg>
      <span aria-hidden="true" className="text-[9px] font-bold leading-none">
        {ARROWS[trend]}
      </span>
    </span>
  );
};

export const Sparkline = memo(SparklineComponent);
