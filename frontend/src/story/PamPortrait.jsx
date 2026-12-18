import { useEffect, useRef } from 'react';
import { boss } from './pixel/bossRoom.js';
import { toCanvas } from './pixel/grid.js';
import { pam } from './pixel/pamSprite.js';

/**
 * Pam or Michael, in the same pixel style and the same 150 by 140 frame as the boss guide.
 * talking moves the mouth and the eyes blink now and then, like Michael's guide does.
 */
export default function PamPortrait({ who = 'pam', mood = 'calm', talking = false, className = '', label }) {
  const ref = useRef(null);

  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    const draw = (mouth, blink) => {
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      const grid = who === 'michael' ? boss({ mood: mood === 'calm' ? 'worried' : mood === 'annoyed' ? 'worried' : mood, mouth, blink }) : pam({ mood, mouth, blink });
      ctx.drawImage(toCanvas(grid), -5, -10);
    };
    draw(0, false);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let tick = 0;
    let last = '0false';
    const timer = setInterval(() => {
      tick += 1;
      const mouth = talking && tick % 2 ? 1 : 0;
      const blink = tick % 28 === 0;
      if (`${mouth}${blink}` === last) return;
      last = `${mouth}${blink}`;
      draw(mouth, blink);
    }, 140);
    return () => clearInterval(timer);
  }, [who, mood, talking]);

  return <canvas ref={ref} className={`pam-portrait ${className}`} width="150" height="140" role="img" aria-label={label ?? (who === 'michael' ? 'Michael Scott' : 'Pam Beesly')} />;
}
