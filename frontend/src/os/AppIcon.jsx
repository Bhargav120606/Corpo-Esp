import { useEffect, useRef } from 'react';
import { createGrid, toCanvas } from '../story/pixel/grid.js';
import { P } from '../story/pixel/palette.js';

// 24 by 24 icons, painted with the same 12 colours as the pixel office.
const g = () => createGrid(24, 24);
const ICONS = {
  html: () => g().box(1, 3, 22, 18, P.cream, P.ink).rect(2, 4, 20, 3, P.blue).rect(4, 5, 2, 1, P.yellow).rect(7, 5, 2, 1, P.cream).rect(5, 11, 2, 4, P.red).rect(7, 10, 2, 2, P.red).rect(7, 14, 2, 2, P.red).rect(11, 10, 2, 6, P.blue).rect(15, 10, 2, 2, P.red).rect(17, 11, 2, 4, P.red).rect(15, 14, 2, 2, P.red),
  mail: () => g().box(1, 5, 22, 15, P.cream, P.ink).rect(3, 7, 2, 2, P.red).rect(5, 9, 2, 2, P.red).rect(7, 11, 3, 2, P.red).rect(10, 12, 4, 2, P.red).rect(14, 11, 3, 2, P.red).rect(17, 9, 2, 2, P.red).rect(19, 7, 2, 2, P.red),
  'submit-spam': () => g().box(2, 4, 20, 16, P.red, P.ink).box(5, 7, 14, 10, P.cream, P.ink).rect(10, 9, 4, 4, P.red).rect(10, 14, 4, 2, P.red),
  thor: () => g().oval(11, 11, 9, 9, P.blue).oval(11, 11, 6, 6, P.sky).rect(11, 4, 2, 7, P.yellow).rect(9, 10, 5, 2, P.yellow).rect(10, 12, 2, 7, P.yellow),
  guide: () => g().box(3, 2, 18, 20, P.blue, P.ink).rect(5, 3, 2, 18, P.navy).box(9, 6, 9, 5, P.yellow, P.ink).rect(9, 14, 9, 2, P.cream).rect(9, 17, 6, 1, P.cream),
  spam: () => g().box(2, 5, 20, 15, P.cream, P.ink).rect(4, 7, 2, 2, P.red).rect(18, 7, 2, 2, P.red).rect(10, 8, 4, 6, P.red).rect(10, 15, 4, 2, P.red),
  campaigns: () => g().rect(11, 11, 2, 10, P.ink).box(3, 3, 18, 10, P.yellow, P.ink).rect(11, 5, 2, 4, P.red).rect(11, 10, 2, 1, P.red).rect(6, 20, 12, 2, P.ink),
  cases: () => g().box(2, 4, 10, 5, P.yellow, P.ink).box(2, 7, 20, 14, P.yellow, P.ink).rect(5, 11, 12, 1, P.ink).rect(5, 14, 9, 1, P.ink),
  locker: () => g().box(4, 1, 16, 21, P.slate, P.ink).box(6, 3, 12, 5, P.sky, P.ink).box(6, 9, 12, 5, P.sky, P.ink).box(6, 15, 12, 5, P.sky, P.ink).rect(10, 5, 4, 1, P.ink).rect(10, 11, 4, 1, P.ink).rect(10, 17, 4, 1, P.ink),
  replay: () => g().box(1, 3, 22, 16, P.navy, P.ink).rect(3, 5, 18, 12, P.blue).rect(10, 7, 2, 8, P.yellow).rect(12, 8, 2, 6, P.yellow).rect(14, 10, 1, 2, P.yellow).rect(7, 20, 10, 2, P.ink),
  office: () => g().rect(7, 1, 10, 6, P.umber).rect(7, 5, 10, 2, P.yellow).rect(4, 7, 16, 2, P.ink).rect(7, 9, 10, 7, P.tan).rect(9, 11, 2, 2, P.ink).rect(13, 11, 2, 2, P.ink).rect(5, 16, 14, 6, P.wood).rect(11, 16, 2, 4, P.cream),
  interview: () => g().box(1, 5, 16, 14, P.navy, P.ink).rect(6, 8, 6, 5, P.tan).rect(6, 7, 6, 2, P.umber).rect(5, 14, 8, 4, P.green).rect(17, 10, 2, 4, P.ink).rect(19, 8, 4, 8, P.ink),
  security: () => g().box(3, 2, 18, 12, P.blue, P.ink).rect(5, 14, 14, 3, P.ink).rect(7, 17, 10, 2, P.ink).rect(10, 19, 4, 2, P.ink).rect(5, 13, 14, 2, P.blue).rect(7, 15, 10, 2, P.blue).rect(10, 17, 4, 2, P.blue).rect(7, 9, 2, 2, P.yellow).rect(9, 11, 2, 2, P.yellow).rect(11, 9, 2, 2, P.yellow).rect(13, 7, 2, 2, P.yellow).rect(15, 5, 2, 2, P.yellow),
  scanos: () => g().oval(10, 10, 8, 8, P.ink).oval(10, 10, 6, 6, P.sky).rect(8, 8, 2, 2, P.red).rect(11, 11, 2, 2, P.red).rect(10, 5, 4, 1, P.yellow).rect(15, 15, 2, 2, P.ink).rect(17, 17, 2, 2, P.ink).rect(19, 19, 3, 3, P.ink),
  terminal: () => g().box(1, 3, 22, 18, P.ink, P.slate).rect(4, 7, 2, 2, P.yellow).rect(6, 9, 2, 2, P.yellow).rect(4, 11, 2, 2, P.yellow).rect(10, 13, 7, 2, P.cream),
  sendmsg: () => g().box(1, 6, 22, 14, P.cream, P.ink).rect(3, 8, 6, 2, P.blue).rect(15, 8, 6, 2, P.blue).rect(10, 12, 4, 2, P.yellow).rect(3, 12, 5, 2, P.slate).rect(16, 12, 5, 2, P.slate).rect(3, 16, 18, 1, P.ink),
  notepad: () => g().box(3, 2, 18, 20, P.cream, P.ink).rect(4, 3, 16, 3, P.blue).rect(6, 9, 12, 1, P.slate).rect(6, 12, 12, 1, P.slate).rect(6, 15, 8, 1, P.slate).rect(15, 14, 2, 6, P.yellow).rect(15, 20, 2, 1, P.ink),
};

export function AppIcon({ id, size = 48 }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.clearRect(0, 0, 24, 24);
    if (ICONS[id]) ctx.drawImage(toCanvas(ICONS[id]()), 0, 0);
  }, [id]);
  return <canvas ref={ref} className="os-icon-art" width="24" height="24" style={{ width: size, height: size }} aria-hidden="true" />;
}
