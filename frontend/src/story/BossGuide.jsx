import { useEffect, useRef } from 'react';
import { boss } from './pixel/bossRoom.js';
import { toCanvas } from './pixel/grid.js';
import { useTypewriter } from './useTypewriter.js';

const LETTER_MS = 26;

/** The boss comes in from the right and says what to do next. children are buttons under his words. */
export default function BossGuide({ text, mood = 'calm', children }) {
  const ref = useRef(null);
  const [shown, done] = useTypewriter(text, { speed: LETTER_MS });

  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    const draw = (mouth, blink) => {
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.drawImage(toCanvas(boss({ mood, mouth, blink })), -5, -10);
    };
    draw(0, false);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let tick = 0;
    let last = '0false';
    const timer = setInterval(() => {
      tick += 1;
      const mouth = !done && tick % 2 ? 1 : 0;
      const blink = tick % 28 === 0;
      if (`${mouth}${blink}` === last) return;
      last = `${mouth}${blink}`;
      draw(mouth, blink);
    }, 140);
    return () => clearInterval(timer);
  }, [mood, done]);

  return (
    <aside className="boss" aria-label="Michael Scott">
      <div className="boss-says">
        <strong>Michael Scott</strong>
        <div className="boss-text" aria-hidden="true"><p className="boss-size">{text}</p><p>{shown}</p></div>
        <p className="sr-only" aria-live="polite">{text}</p>
        {children}
      </div>
      <canvas ref={ref} width="150" height="140" aria-hidden="true" />
    </aside>
  );
}
