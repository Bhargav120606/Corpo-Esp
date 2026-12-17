import { useEffect } from 'react';
import HomeLink from '../components/HomeLink.jsx';
import { useData } from '../DataContext.jsx';
import { useNav } from '../nav.js';
import { useStory } from './StoryContext.jsx';

/** The frame around every story screen: where you are, your score, and the way back to the classic view. ShieldOS windows bring their own frame. */
export default function StoryShell({ caseId, title, children, simple = false }) {
  const { mode, forceDemo, setForceDemo } = useData();
  const { currentCase, setCurrentCase, score, closed } = useStory();
  useEffect(() => {
    if (caseId && mode !== 'checking') setCurrentCase(caseId);
  }, [caseId, mode]);
  const active = caseId || currentCase;
  const { embedded } = useNav();
  if (embedded) return <div className="story embedded"><main className="story-main">{children}</main></div>;

  return (
    <div className="story">
      <header className="hud">
        <a className="hud-home" href="#/office">Detective office</a>
        <h1>{title}</h1>
        {!simple && <dl>
          <div><dt>Case</dt><dd>{active ?? 'none yet'}</dd></div>
          <div><dt>Closed</dt><dd>{closed}</dd></div>
          <div><dt>Score</dt><dd>{score}</dd></div>
        </dl>}
        <div className="hud-right">
          {!simple && mode === 'live' && <span>Live <button type="button" className="link-button" onClick={() => setForceDemo(true)}>Use demo</button></span>}
          {!simple && mode === 'demo' && <span>Demo data{forceDemo && <> <button type="button" className="link-button" onClick={() => setForceDemo(false)}>Use live</button></>}</span>}
          <HomeLink />
        </div>
      </header>
      <main className="story-main">{children}</main>
    </div>
  );
}
