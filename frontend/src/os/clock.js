// The desktop clock. The story starts at 09:00 on 4 December 2026 and one real second is one second there.
import { useEffect, useState } from 'react';

export const SIM_START = '2026-12-04T09:00:00';
const START = Date.UTC(2026, 11, 4, 9, 0, 0);

/** Text for the clock after `seconds`, for example "Fri 4 Dec, 09:01". It never depends on the real time zone. */
export function simClock(seconds) {
  const d = new Date(START + seconds * 1000);
  const two = (n) => String(n).padStart(2, '0');
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
  return `${day} ${d.getUTCDate()} Dec, ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

export function useSimClock() {
  const [text, setText] = useState(simClock(0));
  useEffect(() => {
    const started = performance.now();
    const timer = setInterval(() => setText(simClock((performance.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return text;
}
