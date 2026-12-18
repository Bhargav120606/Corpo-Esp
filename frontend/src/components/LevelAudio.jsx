import { useCallback, useEffect, useRef, useState } from 'react';
import { useStory } from '../story/StoryContext.jsx';

const HOME_VIEWS = new Set(['start', 'intro', 'overview', 'helpdesk']);
const CASE_VIEWS = new Set(['replay', 'cases']);

function selectTrack(route, currentCase) {
  const view = route?.view || 'start';
  if (view === 'office') {
    return '/audio/the-office.mp3';
  }
  if (HOME_VIEWS.has(view)) {
    return '/audio/home.mp3';
  }
  if (view === 'os' || view === 'logs' || view === 'pam' || view === 'vault') {
    return '/audio/computer.mp3';
  }
  if (view === 'interview') {
    return '/audio/investigation-room.mp3';
  }

  const explicitCase = route?.id && /^CASE-/i.test(route.id) ? route.id : null;
  const activeCase = explicitCase || (CASE_VIEWS.has(view) ? currentCase : null);

  if (activeCase && (view === 'replay' || explicitCase)) {
    const match = String(activeCase).match(/(\d+)/);
    const num = match ? parseInt(match[1], 10) : 1;
    const trackNum = ((Math.max(1, num) - 1) % 4) + 1;
    return `/audio/${trackNum}.mp3`;
  }

  return '/audio/investigation-room.mp3';
}

export default function LevelAudio({ route }) {
  const { currentCase } = useStory();
  const trackSrc = selectTrack(route, currentCase);

  const audioRef = useRef(null);
  const prevSrcRef = useRef(trackSrc);
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);

  const tryPlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || muted) return;
    audio.volume = 0.7;
    audio.play().catch(() => {});
  }, [muted]);

  useEffect(() => {
    tryPlay();
    const unlock = () => {
      if (audioRef.current && !muted && audioRef.current.paused) {
        tryPlay();
      }
    };
    const events = ['pointerdown', 'mousedown', 'keydown', 'touchstart', 'click'];
    events.forEach((ev) => window.addEventListener(ev, unlock, { passive: true }));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, unlock));
    };
  }, [muted, tryPlay]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = muted;
    if (prevSrcRef.current !== trackSrc) {
      prevSrcRef.current = trackSrc;
      audio.load();
    }
    if (!muted) {
      tryPlay();
    }
  }, [trackSrc, muted, tryPlay]);

  const handleToggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (muted) {
      setMuted(false);
      audio.muted = false;
      audio.volume = 0.7;
      audio.play().catch(() => {});
      return;
    }
    if (audio.paused) {
      audio.volume = 0.7;
      audio.play().catch(() => {});
      return;
    }
    setMuted(true);
    audio.muted = true;
  };

  let buttonText = 'Music: On';
  if (muted) buttonText = 'Music: Muted';
  else if (!playing) buttonText = 'Play Music';

  return (
    <>
      <audio
        ref={audioRef}
        src={trackSrc}
        autoPlay
        loop
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button
        type="button"
        onClick={handleToggle}
        aria-label={buttonText}
        style={{
          position: 'fixed',
          [route?.view === 'office' ? 'left' : 'right']: '14px', // the boss stands on the right in the office
          bottom: '14px',
          zIndex: 9999,
          padding: '7px 14px',
          borderRadius: '999px',
          border: '1px solid rgba(255,255,255,0.28)',
          background: playing && !muted ? 'rgba(20, 83, 45, 0.92)' : 'rgba(18, 22, 32, 0.92)',
          color: '#f8fafc',
          fontSize: '12px',
          fontWeight: 600,
          cursor: 'pointer',
          boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
        }}
      >
        {buttonText}
      </button>
    </>
  );
}
