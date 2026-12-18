import { useEffect } from 'react';
import '../styles/credits.css';

// The team, shown at the very end of the campaign. Change a name or add one here.
export const TEAM = ['Advaith Biju', 'Alton Joe', 'Bhargav Shree Raj. G', 'Suryachalam V M'];

const ROLL_MS = 22000; // how long the names take to roll by

/** The credits after Case Closed: the names roll up on black. A click, Space, Enter or Skip ends them. */
export default function Credits({ onDone }) {
  useEffect(() => {
    const timer = setTimeout(onDone, ROLL_MS);
    const onKey = (e) => {
      if (e.repeat || ![' ', 'Enter', 'Escape'].includes(e.key)) return;
      e.preventDefault();
      onDone();
    };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(timer); window.removeEventListener('keydown', onKey); };
  }, [onDone]);

  return (
    <main className="credits" onClick={onDone} aria-label="Credits">
      <div className="credits-roll" style={{ animationDuration: `${ROLL_MS}ms` }}>
        <p className="credits-kicker">Operation</p>
        <h1>Employee Espionage</h1>
        <p className="credits-sub">Branch Shield Forensics</p>

        <h2>Made by</h2>
        <ul>{TEAM.map((name) => <li key={name}>{name}</li>)}</ul>

        <h2>Thank you for playing</h2>
        <p className="credits-note">All people, companies and data in this game are made up.</p>
        <p className="credits-end">CASE CLOSED</p>
      </div>
      <button type="button" className="button credits-skip" onClick={(e) => { e.stopPropagation(); onDone(); }}>Skip &gt;&gt;</button>
    </main>
  );
}
