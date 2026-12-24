import React from 'react';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber.ts';

interface Props {
  value: number;
  format?: (n: number) => string;
  className?: string;
  /** Changes smaller than this snap without counting or flashing. */
  threshold?: number;
}

/** A number that counts to its new value and flashes green up / red down. */
const AnimatedValue: React.FC<Props> = ({
  value,
  format = (n) => String(Math.round(n)),
  className = '',
  threshold = 1,
}) => {
  const { value: shown, trend, pulse } = useAnimatedNumber(value, { threshold });
  const flash = pulse > 0 && trend ? (trend === 'up' ? 'ui-value-up' : 'ui-value-down') : '';
  return (
    <span key={pulse} className={`${className} ${flash} tabular-nums`}>
      {format(shown)}
    </span>
  );
};

export default AnimatedValue;
