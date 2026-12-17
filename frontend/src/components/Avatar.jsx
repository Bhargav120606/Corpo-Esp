import { useEffect, useRef } from 'react';
import { castSpec } from '../story/pixel/cast.js';
import { toCanvas } from '../story/pixel/grid.js';
import { detailedPortrait, portrait } from '../story/pixel/people.js';

/** Pixel confessional portrait. Uses crisp 72x92 Office-style portrait when `detailed` or large. */
export default function Avatar({ id, mood, size = 72, detailed = false, className = '' }) {
  const ref = useRef(null);
  const useHiRes = detailed || size >= 96;
  const w = useHiRes ? 72 : 32;
  const h = useHiRes ? 92 : 32;
  const cssHeight = useHiRes ? Math.round(size * (92 / 72)) : size;

  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    const grid = useHiRes
      ? detailedPortrait(id, mood, castSpec(id))
      : portrait(id, mood, castSpec(id));
    ctx.drawImage(toCanvas(grid), 0, 0);
  }, [id, mood, useHiRes, w, h]);

  return (
    <canvas
      ref={ref}
      className={`avatar ${className}`.trim()}
      width={w}
      height={h}
      style={{ width: size, height: cssHeight }}
      aria-hidden="true"
    />
  );
}
