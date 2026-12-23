// Cloudflare Worker. Hands the page live aircraft from adsb.lol, which browsers
// can't call directly. Paste into a new Worker, set ALLOW to your site, deploy,
// then put the address in js/config.js.
const ALLOW = ['https://nexusfang-tech.github.io'];
export default {
  async fetch(req) {
    const o = req.headers.get('origin') || '', head = { 'access-control-allow-origin': ALLOW.includes(o) ? o : ALLOW[0], vary: 'origin', 'content-type': 'application/json', 'cache-control': 'public, max-age=8' };
    if (req.method !== 'GET') return new Response('{}', { status: 405, headers: head });
    const [lat, lon] = (new URL(req.url).searchParams.get('at') || '').split(',').map(Number);
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return new Response('{"error":"at=lat,lon"}', { status: 400, headers: head });
    const r = await fetch(`https://api.adsb.lol/v2/point/${lat.toFixed(2)}/${lon.toFixed(2)}/12`, { cf: { cacheTtl: 8, cacheEverything: true } });
    if (!r.ok) return new Response('[]', { status: 502, headers: head });
    const list = ((await r.json()).ac || []).filter(a => a.lat && a.alt_baro !== 'ground').map(a => ({ id: a.hex, call: (a.flight || '').trim(), type: a.t || '', heli: a.category === 'A7', lat: a.lat, lon: a.lon, ft: +a.alt_baro || +a.alt_geom || 0, kt: a.gs || 0, track: a.track || 0 }));
    return new Response(JSON.stringify(list), { headers: head });
  },
};
