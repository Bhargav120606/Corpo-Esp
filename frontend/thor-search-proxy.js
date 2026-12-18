// Thor Browser's web search. The browser cannot call a search engine directly (CORS), so the dev/preview server does it.
// It only ever sends the typed query to Bing's search page. It never fetches an address supplied by the page.

const cache = new Map(); // query -> { at, results }
const TTL = 5 * 60 * 1000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const decode = (s) => s
  .replace(/<[^>]*>/g, '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ').trim();

/** Bing wraps links as bing.com/ck/a?...&u=a1<base64url of the real URL>. Returns the real http(s) URL or ''. */
function realUrl(href) {
  try {
    const u = new URL(href.replace(/&amp;/g, '&'));
    let target = u.href;
    if (u.hostname.endsWith('bing.com') && u.pathname.startsWith('/ck/')) {
      const enc = u.searchParams.get('u') ?? '';
      if (!enc.startsWith('a1')) return '';
      target = Buffer.from(enc.slice(2).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    }
    const t = new URL(target);
    if (t.hostname.endsWith('bing.com') || t.hostname.endsWith('microsoft.com')) return '';
    return t.protocol === 'http:' || t.protocol === 'https:' ? t.href : '';
  } catch { return ''; }
}

export function parseResults(html) {
  const out = [];
  for (const block of html.split(/<li class="b_algo"/).slice(1)) {
    const clean = block.replace(/<link[^>]*>/g, '');
    const a = clean.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) continue;
    const url = realUrl(a[1]);
    if (!url) continue;
    const snippet = clean.match(/<p[^>]*class="b_lineclamp[^"]*"[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? clean.match(/<p[^>]*>([\s\S]*?)<\/p>/)?.[1] ?? '';
    out.push({ title: decode(a[2]), url, snippet: decode(snippet) });
  }
  return out.slice(0, 10);
}

export async function searchWeb(q) {
  const key = q.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.results;
  const res = await fetch(`https://www.bing.com/search?${new URLSearchParams({ q, setlang: 'en' })}`, {
    headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9', accept: 'text/html' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`search engine answered ${res.status}`);
  const results = parseResults(await res.text());
  if (results.length) cache.set(key, { at: Date.now(), results });
  return results;
}

async function handler(req, res, next) {
  if (!req.url?.startsWith('/thor-api/search')) return next();
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'no-store');
  const q = (new URL(req.url, 'http://localhost').searchParams.get('q') ?? '').trim().slice(0, 200);
  if (!q) { res.statusCode = 400; res.end(JSON.stringify({ error: 'empty query' })); return; }
  try {
    res.end(JSON.stringify({ results: await searchWeb(q) }));
  } catch (e) {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: 'Web search is unavailable right now.', detail: String(e?.message ?? e) }));
  }
}

export default function thorSearchProxy() {
  return {
    name: 'thor-search-proxy',
    configureServer(server) { server.middlewares.use(handler); },
    configurePreviewServer(server) { server.middlewares.use(handler); },
  };
}
