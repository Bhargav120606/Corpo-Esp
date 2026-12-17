import { useEffect } from 'react';
import Header from './components/Header.jsx';
import { Empty } from './components/States.jsx';
import Window from './components/Window.jsx';
import { useRoute } from './useRoute.js';
import Cases from './views/Cases.jsx';
import Overview from './views/Overview.jsx';

// Add a screen: import its view and give it a route name here.
const VIEWS = { overview: Overview, cases: Cases };

export default function App() {
  const route = useRoute();
  const View = VIEWS[route.view];

  useEffect(() => {
    const name = route.id || route.view[0].toUpperCase() + route.view.slice(1);
    document.title = `${name} | Branch Shield Forensics`;
  }, [route]);

  return (
    <>
      <Header view={route.view} />
      <main className="shell main">
        {View ? <View route={route} /> : (
          <Window file="not-found.txt" title="Page not found">
            <Empty>There is no page at this address. <a href="#/overview">Go to Overview</a></Empty>
          </Window>
        )}
      </main>
    </>
  );
}
