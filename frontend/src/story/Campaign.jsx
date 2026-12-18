import { useSyncExternalStore } from 'react';
import { CHAPTERS, getFade, playChapter, subscribeFade } from './campaign.js';
import '../styles/start.css';

/** The button at the end of a checkpoint: fades to black and opens the next one. `from` is this checkpoint's number (1 based). */
export function ContinueButton({ from, className = 'button button-main' }) {
  return (
    <button type="button" className={className} onClick={() => playChapter(from)}>
      Continue &gt;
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
