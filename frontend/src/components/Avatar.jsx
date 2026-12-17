import { useEffect, useRef } from 'react';
import { castSpec } from '../story/pixel/cast.js';
import { toCanvas } from '../story/pixel/grid.js';
import { portrait } from '../story/pixel/people.js';

/** A pixel portrait made from the employee ID. The same ID always gives the same face. */
export default function Avatar({ id, mood, size = 72 }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.clearRect(0, 0, 24, 24);
    ctx.drawImage(toCanvas(portrait(id, mood, castSpec(id))), 0, 0);
  }, [id, mood]);
  return <canvas ref={ref} className="avatar" width="24" height="24" style={{ width: size, height: size }} aria-hidden="true" />;
}
