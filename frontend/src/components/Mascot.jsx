import { useEffect, useRef } from 'react';
import { castFrame, castSpec, FRAME, outlined } from '../story/pixel/cast.js';
import { toCanvas } from '../story/pixel/grid.js';
import { DETECTIVE, figure } from '../story/pixel/people.js';

/** Standing outlined pixel-art investigator mascot drawn with the DETECTIVE sprite. */
export function Mascot({ size = 54, facing = 'down', className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.clearRect(0, 0, FRAME.w, FRAME.h);
    ctx.drawImage(toCanvas(outlined(figure(DETECTIVE, facing, 0))), 0, 0);
  }, [facing]);
  const width = Math.round(size * (FRAME.w / FRAME.h));
  return (
    <canvas
      ref={ref}
      className={`pixel-sprite ${className}`.trim()}
      width={FRAME.w}
      height={FRAME.h}
      style={{ width, height: size }}
      aria-hidden="true"
    />
  );
}

/** Standing outlined 18x26 pixel-art sprite for any employee ID. */
export function StandingSprite({ id, size = 72, facing = 'down', className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.clearRect(0, 0, FRAME.w, FRAME.h);
    ctx.drawImage(toCanvas(castFrame(castSpec(id), facing, 0)), 0, 0);
  }, [id, facing]);
  const width = Math.round(size * (FRAME.w / FRAME.h));
  return (
    <canvas
      ref={ref}
      className={`pixel-sprite ${className}`.trim()}
      width={FRAME.w}
      height={FRAME.h}
      style={{ width, height: size }}
      aria-hidden="true"
    />
  );
}
