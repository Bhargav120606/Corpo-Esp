import { useEffect, useState } from 'react';

// Hash routes, so no router library is needed:
// #/start, #/intro, #/overview, #/cases, #/cases/CASE-001, #/alerts?detector=rule, #/interview/CASE-001/E007, #/os/mail/e-00123
const decode = (text) => { try { return decodeURIComponent(text); } catch { return text; } };

function read() {
  const [path, query = ''] = window.location.hash.replace(/^#\/?/, '').split('?');
  const [view = '', id = '', sub = ''] = path.split('/');
  return { view: view || 'start', id: decode(id), sub: decode(sub), query };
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
