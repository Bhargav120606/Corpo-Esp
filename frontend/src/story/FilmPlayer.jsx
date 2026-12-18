import { useEffect, useRef, useState } from 'react';
import '../styles/papercut.css';

/** Plays a cutscene film full screen. If the browser blocks sound, a click starts it. Skip, the end and a load error all call onDone. */
export default function FilmPlayer({ src, label, onDone }) {
  const video = useRef(null);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    video.current?.play().catch(() => setBlocked(true));
  }, []);

  return (
    <main className="cut-film">
      <video ref={video} src={src} autoPlay playsInline preload="auto" onEnded={onDone} onError={onDone} aria-label={label} />
      {blocked && (
        <button type="button" className="button button-main cut-film-play" onClick={() => { setBlocked(false); video.current?.play(); }}>
          Play cutscene
        </button>
      )}
      <button type="button" className="button cut-film-skip" onClick={onDone}>Skip &gt;&gt;</button>
    </main>
  );
}
