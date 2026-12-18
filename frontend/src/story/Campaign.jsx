import { useSyncExternalStore } from 'react';
import { CHAPTERS, currentChapter, getFade, playChapter, subscribeFade } from './campaign.js';
import '../styles/start.css';

/** The button at the end of a checkpoint: fades to black and opens the next one. `from` is this checkpoint's number (1 based). */
export function ContinueButton({ from, className = 'button button-main', children = 'Continue' }) {
  return (
    <button type="button" className={className} onClick={() => playChapter(from)}>
      {children} &gt;
    </button>
  );
}

/**
 * Lets the player give up on this checkpoint and go on to the next one. Whatever they did not finish
 * shows up as missed on the score card at the end. Shown only while a campaign is being played.
 */
export function SkipCheckpoint({ className = 'button' }) {
  const now = currentChapter();
  if (now == null || CHAPTERS[now]?.ending || !CHAPTERS[now + 1]) return null;
  const next = CHAPTERS[now + 1];
  const label = next.ending ? 'Skip to the ending' : `Skip to Checkpoint ${now + 2}`;
  return (
    <button
      type="button"
      className={className}
      title="Move on. What is not done counts as missed on the final score card."
      onClick={() => playChapter(now + 1)}
    >
      {label} &gt;
    </button>
  );
}

/** The black screen between chapters. It sits on top of everything and shows the next chapter's name. */
export function ChapterFade() {
  const fade = useSyncExternalStore(subscribeFade, getFade);
  if (!fade) return null;
  const { phase, index, chapter } = fade;
  return (
    <div className={`chapter-fade chapter-fade-${phase}`} role="status" aria-live="polite">
      {!chapter.ending && (
        <div className="chapter-card">
          <p>Checkpoint {index + 1} of {CHAPTERS.length - 1}</p>
          <strong>{chapter.name}</strong>
        </div>
      )}
    </div>
  );
}
