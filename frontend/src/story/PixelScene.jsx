import { useEffect, useRef, useState } from 'react';

const TICK_MS = 80;

/**
 * A moving pixel picture behind a whole page.
 * make(page) measures the page and returns { dot, w, h, draw(ctx, tick) }: w by h dots, each `dot` pixels wide.
 */
export default function PixelScene({ make }) {
  const ref = useRef(null);
  const [scene, setScene] = useState(null);

  useEffect(() => {
    const page = ref.current.parentElement;
    const observer = new ResizeObserver(() => setScene(make(page)));
    observer.observe(page);
    return () => observer.disconnect();
  }, [make]);

  useEffect(() => {
    if (!scene) return undefined;
    const ctx = ref.current.querySelector('canvas').getContext('2d');
    let tick = 0;
    const draw = () => scene.draw(ctx, tick);
    draw();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setInterval(() => { tick += 1; draw(); }, TICK_MS);
    return () => clearInterval(timer);
  }, [scene]);

  return (
    <div className="pixel-scene" ref={ref} aria-hidden="true">
      {scene && <canvas width={scene.w} height={scene.h} style={{ width: scene.w * scene.dot, height: scene.h * scene.dot }} />}
    </div>
  );
}
