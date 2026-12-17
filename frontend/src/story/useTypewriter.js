import { useEffect, useState } from 'react';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Reveals text letter by letter. Returns [visible text, done, skip]. */
export function useTypewriter(text, { speed = 28, active = true } = {}) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    setCount(!active || calm() ? text.length : 0);
    if (!active || calm()) return undefined;
    const timer = setInterval(() => setCount((n) => {
      if (n >= text.length) clearInterval(timer);
      return Math.min(text.length, n + 1);
    }), speed);
    return () => clearInterval(timer);
  }, [text, speed, active]);
  return [text.slice(0, count), count >= text.length, () => setCount(text.length)];
}
