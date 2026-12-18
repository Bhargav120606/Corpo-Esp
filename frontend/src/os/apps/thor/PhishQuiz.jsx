import { useMemo, useState } from 'react';
import { QUIZ } from './quizData.js';
import { addLog, quizBest, saveQuizBest } from './shieldLog.js';

const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);

/** Spot the phish: ten invented messages and sites, with a reason after each answer. */
export default function PhishQuiz() {
  const [round, setRound] = useState(0);
  const items = useMemo(() => shuffle(QUIZ), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const done = i >= items.length;
  const item = items[i];

  const answer = (isPhish) => {
    if (picked !== null) return;
    setPicked(isPhish);
    if (isPhish === item.phish) setScore((n) => n + 1);
  };
  const next = () => {
    const last = i + 1 >= items.length;
    if (last) {
      saveQuizBest(score);
      addLog({ type: 'quiz', target: `Spot the phish: ${score}/${items.length}`, level: score >= 8 ? 'safe' : score >= 5 ? 'suspicious' : 'dangerous', score: 0, action: 'completed' });
    }
    setI(i + 1);
    setPicked(null);
  };
  const again = () => { setRound((r) => r + 1); setI(0); setScore(0); setPicked(null); };

  if (done) {
    const rank = score >= 9 ? 'Phish Hunter' : score >= 7 ? 'Sharp Eyes' : score >= 5 ? 'Getting There' : 'Needs Training';
    return (
      <div className="shield-grid">
        <div className="shield-card" style={{ textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 6px' }}>{rank}</h2>
          <p style={{ fontSize: 28, margin: '0 0 6px' }}><strong>{score}</strong> / {items.length}</p>
          <p style={{ margin: '0 0 14px', color: '#475569' }}>Best score: {Math.max(quizBest(), score)}</p>
          <button type="button" className="button button-main" onClick={again}>Play again</button>
        </div>
      </div>
    );
  }

  const correct = picked !== null && picked === item.phish;
  return (
    <div className="shield-grid">
      <h2 style={{ margin: 0 }}>Spot the Phish</h2>
      <p style={{ margin: 0, color: '#475569' }}>Question {i + 1} of {items.length} · Score {score} · Best {quizBest()}</p>
      <div className="shield-card">
        <p style={{ margin: '0 0 4px', fontSize: 12, fontWeight: 700, color: '#64748b' }}>{item.kind.toUpperCase()}</p>
        <p style={{ margin: '0 0 2px', fontFamily: "'IBM Plex Mono', monospace", fontSize: 13, overflowWrap: 'anywhere' }}>{item.kind === 'Email' ? 'From: ' : 'Address: '}{item.from}</p>
        <h3 style={{ margin: '8px 0 4px' }}>{item.title}</h3>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{item.body}</p>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" className="shield-option" disabled={picked !== null} onClick={() => answer(false)}>✓ Looks legitimate</button>
        <button type="button" className="shield-option" disabled={picked !== null} onClick={() => answer(true)}>⚠ It&apos;s a phish</button>
      </div>
      {picked !== null && (
        <div className="shield-card" style={{ background: correct ? '#dcfce7' : '#fee2e2' }} aria-live="polite">
          <h3 style={{ color: correct ? '#166534' : '#991b1b' }}>{correct ? 'Correct' : 'Not quite'}: this is {item.phish ? 'a phish' : 'legitimate'}.</h3>
          <p style={{ margin: '0 0 10px', fontSize: 14, lineHeight: 1.5 }}>{item.why}</p>
          <button type="button" className="button button-main" onClick={next}>{i + 1 >= items.length ? 'See score' : 'Next'}</button>
        </div>
      )}
    </div>
  );
}
