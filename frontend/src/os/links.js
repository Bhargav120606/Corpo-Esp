// Which app shows an address. Old views keep their normal links, and ShieldOS opens them as windows.
export function appForHash(hash) {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const [view, a, b] = path.split('/').map((part) => { try { return decodeURIComponent(part); } catch { return part; } });
  switch (view) {
    case 'overview': return { app: 'security', params: { view: 'overview' } };
    case 'alerts': return { app: 'security', params: { view: 'alerts', query } };
    case 'cases': return { app: 'cases', params: { id: a } };
    case 'office': return { app: 'office' };
    case 'board': return { app: 'board', params: { id: a } };
    case 'replay': return { app: 'replay', params: { id: a } };
    case 'interview': return { app: 'interview', params: { id: a, person: b } };
    case 'os': return a ? { app: a, params: b ? { id: b } : undefined } : null;
    default: return null; // for example the intro, which is a page of its own
  }
}
