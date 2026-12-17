import { useEffect, useState } from 'react';

// Hash routes, so no router library is needed:
// #/overview, #/cases, #/cases/CASE-001, #/alerts?detector=rule
function read() {
  const [path, query = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
  const [view = '', id = ''] = path.split('/');
  let decoded = id;
  try { decoded = decodeURIComponent(id); } catch { /* keep the raw text */ }
  return { view: view || 'overview', id: decoded, query };
}

export function useRoute() {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
