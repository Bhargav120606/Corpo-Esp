import { useEffect, useRef } from 'react';
import { castFrame, castSpec } from '../story/pixel/cast.js';
import { toCanvas } from '../story/pixel/grid.js';
import { DETECTIVE, figure } from '../story/pixel/people.js';

/** Standing pixel-art investigator mascot drawn with the DETECTIVE sprite. */
export function Mascot({ size = 54, facing = 'down', className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.clearRect(0, 0, 16, 24);
    ctx.drawImage(toCanvas(figure(DETECTIVE, facing, 0)), 0, 0);
  }, [facing]);
  const width = Math.round(size * (16 / 24));
  return (
    <canvas
      ref={ref}
      className={`pixel-sprite ${className}`.trim()}
      width="16"
      height="24"
      style={{ width, height: size }}
      aria-hidden="true"
    />
  );
}

/** Standing 16x24 pixel-art sprite for any employee ID. */
export function StandingSprite({ id, size = 72, facing = 'down', className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.clearRect(0, 0, 16, 24);
    ctx.drawImage(toCanvas(castFrame(castSpec(id), facing, 0)), 0, 0);
  }, [id, facing]);
  const width = Math.round(size * (16 / 24));
  return (
    <canvas
      ref={ref}
      className={`pixel-sprite ${className}`.trim()}
      width="16"
      height="24"
      style={{ width, height: size }}
      aria-hidden="true"
    />
  );
}
