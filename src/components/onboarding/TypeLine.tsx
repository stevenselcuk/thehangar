import React, { useEffect, useState } from 'react';
import { useReducedMotion } from './useReducedMotion.ts';

interface TypeLineProps {
  text: string;
  /** ms before typing starts */
  delay?: number;
  /** ms per character */
  speed?: number;
  className?: string;
  /** show a blinking caret after the text once finished */
  caret?: boolean;
  onDone?: () => void;
}

/**
 * Terminal typewriter line. Screen readers get the full text at once;
 * the animated copy is aria-hidden. Reduced motion shows it instantly.
 */
const TypeLine: React.FC<TypeLineProps> = ({
  text,
  delay = 0,
  speed = 18,
  className = '',
  caret = false,
  onDone,
}) => {
  const reduced = useReducedMotion();
  const [count, setCount] = useState(0);
  const shown = reduced ? text.length : count;
  const done = shown >= text.length;

  useEffect(() => {
    if (reduced) return;
    let interval: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      interval = setInterval(() => {
        setCount((c) => {
          if (c + 1 >= text.length && interval) clearInterval(interval);
          return Math.min(c + 1, text.length);
        });
      }, speed);
    }, delay);
    return () => {
      clearTimeout(start);
      if (interval) clearInterval(interval);
    };
  }, [text, delay, speed, reduced]);

  useEffect(() => {
    if (done) onDone?.();
    // onDone intentionally excluded: fire once per completion, not per render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  return (
    <p className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.slice(0, shown)}
        {(!done || caret) && <span className="ob-caret">▌</span>}
      </span>
    </p>
  );
};

export default TypeLine;
