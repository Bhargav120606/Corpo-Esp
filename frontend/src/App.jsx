import { lazy, Suspense, useEffect } from 'react';
import Header from './components/Header.jsx';
import LevelAudio from './components/LevelAudio.jsx';
import { Empty, Loading } from './components/States.jsx';
import Window from './components/Window.jsx';
import { ChapterFade } from './story/Campaign.jsx';
import { StoryProvider } from './story/StoryContext.jsx';
import { useRoute } from './useRoute.js';
import Alerts from './views/Alerts.jsx';
import CaseDetail from './views/CaseDetail.jsx';
import Cases from './views/Cases.jsx';
import Overview from './views/Overview.jsx';
import Cutscene from './views/story/Cutscene.jsx';
import Helpdesk from './views/story/Helpdesk.jsx';
import Intro from './views/story/Intro.jsx';
import Logs from './views/story/Logs.jsx';
import Start from './views/story/Start.jsx';

// Add a screen: import its view and give it a route name here.
// The Cases tab shows the list, or one case when the address has an ID.
const CaseRoute = ({ route }) => (route.id ? <CaseDetail key={route.id} id={route.id} /> : <Cases />);

const AlertsRoute = ({ route }) => <Alerts key={route.query} query={route.query} />;

const VIEWS = { overview: Overview, cases: CaseRoute, alerts: AlertsRoute };

// Full-screen story screens. They bring their own frame, so the classic header is not shown.
// Phaser is large, so screens that use it load only when opened.
const STORY_VIEWS = {
  start: Start,
  cutscene: Cutscene,
  intro: Intro,
  logs: Logs,
  helpdesk: Helpdesk,
  interview: lazy(() => import('./views/story/Interview.jsx')),
  character: lazy(() => import('./views/story/CharacterDossier.jsx')),
  office: lazy(() => import('./views/story/Office.jsx')),
  os: lazy(() => import('./os/Desktop.jsx')),
  pam: lazy(() => import('./views/story/PamMission.jsx')),
  vault: lazy(() => import('./views/story/Vault.jsx')),
  finale: lazy(() => import('./views/story/Finale.jsx')),
  admin: lazy(() => import('./views/story/Admin.jsx')),
  replay: lazy(() => import('./views/story/Replay.jsx')),
};
const opening = <div className="story"><main className="story-main"><Loading what="the office" /></main></div>;

export default function App() {
  const route = useRoute();
  const View = VIEWS[route.view];
  const StoryView = STORY_VIEWS[route.view];

  useEffect(() => {
    const name = route.view === 'os' ? 'ShieldOS' : route.id || route.view[0].toUpperCase() + route.view.slice(1);
    document.title = `${name} | Branch Shield Forensics`;
  }, [route]);

  return (
    <StoryProvider>
      <LevelAudio route={route} />
      {StoryView
        ? <Suspense fallback={opening}><StoryView key={route.view === 'os' ? 'os' : `${route.view}:${route.id}`} route={route} /></Suspense>
        : <Classic view={route.view}>{View && <View route={route} />}</Classic>}
      <ChapterFade />
    </StoryProvider>
  );
}

function Classic({ view, children }) {
  return (
    <>
      <Header view={view} />
      <main className="shell main">
        {children || (
          <Window file="not-found.txt" title="Page not found">
            <Empty>There is no page at this address. <a href="#/overview">Go to Overview</a></Empty>
          </Window>
        )}
      </main>
    </>
  );
}
