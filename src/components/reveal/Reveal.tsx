import React from 'react';
import { useReveal } from './RevealContext.ts';

/**
 * Draws its children only once `id` is open (or, with `any`, once at least
 * one of the ids is). Pass `className` to get a wrapper that plays the
 * reveal animation the first time it shows up.
 */
const Reveal: React.FC<{
  id?: string;
  any?: string[];
  className?: string;
  as?: 'div' | 'span' | 'section';
  children: React.ReactNode;
}> = ({ id, any, className, as = 'div', children }) => {
  const r = useReveal();
  const ids = id ? [id] : (any ?? []);
  if (ids.length > 0 && !ids.some((i) => r.has(i))) return null;
  if (className === undefined) return <>{children}</>;
  const Tag = as;
  const fresh = ids.some((i) => r.fresh(i));
  return <Tag className={`${className}${fresh ? ' ui-reveal' : ''}`}>{children}</Tag>;
};

export default Reveal;
