import { useEffect, useRef } from 'react';
import { castSpec } from '../story/pixel/cast.js';
import { toCanvas } from '../story/pixel/grid.js';
import { detailedPortrait, portrait } from '../story/pixel/people.js';

const HEAD = { x: 12, y: 2, w: 48, h: 54 }; // the part of the 72x92 portrait that shows the face

/** Pixel confessional portrait. Uses crisp 72x92 Office-style portrait when `detailed` or large. `head` shows only the face of that portrait, dot for dot. `bare` leaves out the window backdrop. */
export default function Avatar({ id, mood, size = 72, detailed = false, head = false, bare = false, className = '' }) {
  const ref = useRef(null);
  const useHiRes = true;
  const w = head ? HEAD.w : 72;
  const h = head ? HEAD.h : 92;
  const cssWidth = head ? HEAD.w : size;
  const cssHeight = head ? HEAD.h : Math.round(size * (92 / 72));

  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    const grid = detailedPortrait(id, mood, castSpec(id), { backdrop: !bare });
    ctx.drawImage(toCanvas(grid), head ? -HEAD.x : 0, head ? -HEAD.y : 0);
  }, [id, mood, head, bare, useHiRes, w, h]);

  return (
    <canvas
      ref={ref}
      className={`avatar ${className}`.trim()}
      width={w}
      height={h}
      style={{ width: cssWidth, height: cssHeight, imageRendering: 'pixelated' }}
      aria-hidden="true"
    />
  );
}
