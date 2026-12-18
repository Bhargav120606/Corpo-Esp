// Thor Shield's own storage. It lives only in Thor (its own localStorage keys), never in the office database.
import { useEffect, useState } from 'react';

const KEY = 'thor.shield.log.v1';
const QUIZ_KEY = 'thor.shield.quizBest.v1';
const EVENT = 'thor-shield-log';

export function readLog() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}
function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 200))); } catch { /* storage full or blocked */ }
  window.dispatchEvent(new Event(EVENT));
}

/** entry: { type: 'link'|'header'|'attachment'|'quiz', target, level, score, action, notes } */
export function addLog(entry) {
  write([{ id: `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), flagged: false, ...entry }, ...readLog()]);
}
export function toggleFlag(id) {
  write(readLog().map((e) => (e.id === id ? { ...e, flagged: !e.flagged } : e)));
}
export function clearLog() { write([]); }

export function useShieldLog() {
  const [log, setLog] = useState(readLog);
  useEffect(() => {
    const on = () => setLog(readLog());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return log;
}

/** Overall threat level from what Thor has seen lately. */
export function threatLevel(log) {
  const recent = log.filter((e) => ['link', 'header', 'attachment', 'qr'].includes(e.type));
  const proceeded = recent.filter((e) => e.action === 'proceeded anyway').length;
  const dangerous = recent.filter((e) => e.level === 'dangerous').length;
  const score = dangerous * 10 + proceeded * 25;
  return {
    label: score >= 50 ? 'HIGH' : score >= 20 ? 'ELEVATED' : 'LOW',
    color: score >= 50 ? '#dc2626' : score >= 20 ? '#ca8a04' : '#16a34a',
    blocked: recent.filter((e) => e.action === 'blocked').length,
    checked: recent.length,
    proceeded,
  };
}

export const quizBest = () => Number(localStorage.getItem(QUIZ_KEY) || 0);
export function saveQuizBest(n) {
  if (n > quizBest()) try { localStorage.setItem(QUIZ_KEY, String(n)); } catch { /* ignore */ }
}

/** A plain-text report of the flagged findings, to copy and hand to the investigator. */
export function reportText(log) {
  const flagged = log.filter((e) => e.flagged);
  if (!flagged.length) return 'No flagged findings.';
  return ['THOR SHIELD FINDINGS', ...flagged.map((e) => `- [${(e.level || 'info').toUpperCase()}] ${e.type}: ${e.target} (${e.action}) at ${e.at}${e.notes ? `\n    ${e.notes}` : ''}`)].join('\n');
}
