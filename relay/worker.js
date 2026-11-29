// Optional: your own recipe-link relay on Cloudflare Workers (free tier is plenty).
// The app on GitHub Pages can't read recipe sites directly (browsers block it),
// so it asks a relay to fetch the page. Public relays work, but can be flaky;
// this one is yours. Deploy it, then paste its URL + "?url=" into
// Recipe Book → Settings & backup → Recipe link helper.
//
// Only lets your GitHub Pages site use it, only fetches http(s) pages, GET only.

const ALLOWED_ORIGIN = 'https://tastaub.github.io';

export default {
  async fetch(request) {
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'GET',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'GET') return new Response('GET only', { status: 405, headers: cors });

    const origin = request.headers.get('Origin');
    if (origin && origin !== ALLOWED_ORIGIN) return new Response('Forbidden', { status: 403 });

    const target = new URL(request.url).searchParams.get('url');
    let url;
    try { url = new URL(target); } catch { return new Response('Missing ?url=', { status: 400, headers: cors }); }
    if (!/^https?:$/.test(url.protocol)) return new Response('http(s) only', { status: 400, headers: cors });

    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (recipe-relay)', 'Accept': 'text/html' },
      redirect: 'follow',
      cf: { cacheTtl: 3600 },
    });
    return new Response(res.body, {
      status: res.status,
      headers: { ...cors, 'Content-Type': res.headers.get('Content-Type') || 'text/html; charset=utf-8' },
    });
  },
};
