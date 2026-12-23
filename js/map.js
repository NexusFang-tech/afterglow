// Where the city comes from. Live: OpenStreetMap through Overpass, for any
// address on Earth. Otherwise: the bundled downtown Raleigh.

const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const RADIUS = 650;

const get = async (url, ms = 9000, init = {}) => {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: c.signal });
    if (!r.ok) throw new Error(`The map service answered ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
};

export const bundled = async () => (await fetch(new URL('../data/raleigh.json', import.meta.url))).json();

export async function findPlace(text) {
  const r = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(text)}`);
  if (!r.length) throw new Error("Couldn't find that place. Try adding the city or country.");
  const p = r[0], a = p.address || {};
  const city = a.city || a.town || a.village || a.suburb || a.county || p.name || text;
  return { lat: +p.lat, lon: +p.lon, name: city, label: [a.road || a.neighbourhood || a.suburb, city].filter((v, i, l) => v && l.indexOf(v) === i).join(', ') };
}

export async function cityAt(place) {
  const box = `(around:${RADIUS},${place.lat},${place.lon})`;
  const q = `[out:json][timeout:25];(way["building"]${box};way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian)$"]${box};way["leisure"="park"]${box};);out geom tags;`;
  let last;
  for (const url of OVERPASS) {
    try {
      return parse(await get(url, 30000, { method: 'POST', body: new URLSearchParams({ data: q }) }), place);
    } catch (e) { last = e; }
  }
  throw last;
}

const WIDTH = { motorway: 22, trunk: 20, primary: 17, secondary: 15, tertiary: 13 };
const metres = v => { const n = parseFloat(v); return Number.isFinite(n) ? (/ft|'/.test(v) ? n * 0.3048 : n) : NaN; };

// Turns an Overpass answer into the same shape as the bundled city.
export function parse(json, place) {
  const kx = 111320 * Math.cos(place.lat * Math.PI / 180), kz = -110574;
  const pt = g => [(g.lon - place.lon) * kx, (g.lat - place.lat) * kz];
  const near = p => Math.hypot(p[0], p[1]) < RADIUS * 1.6;
  const roads = [], buildings = [], parks = [];
  for (const e of json.elements || []) {
    const t = e.tags || {};
    if (!e.geometry || e.geometry.length < 2) continue;
    const pts = e.geometry.filter(Boolean).map(pt);
    if (t.highway) {
      const keep = pts.filter(near);
      if (keep.length > 1) roads.push({ name: t.name || '', w: WIDTH[t.highway] || 10, pts: keep });
    } else if (t.leisure) {
      const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
      parks.push([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]);
    } else if (t.building) {
      const p = pts.slice(0, -1); // closed ring repeats its first point
      if (p.length < 3) continue;
      const seed = Math.abs(Math.sin(e.id * 12.9898) * 43758.5453) % 1;
      let h = metres(t.height);
      if (!(h > 0)) h = parseFloat(t['building:levels']) * 3.4 + 2;
      if (!(h > 0)) h = /house|detached|garage|shed/.test(t.building) ? 6 + seed * 3 : 8 + seed * 12;
      buildings.push({ p, h: Math.min(h, 830), name: t.name });
    }
  }
  if (buildings.length < 12 || roads.length < 2) throw new Error("There isn't enough mapped here to build a city. Try somewhere more built up.");
  return { ...place, focus: [0, 0], roads, parks, buildings };
}

// WMO weather codes, squeezed into the five moods the scene knows.
export function mood(code) {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 51) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  return 'clear';
}

export async function weatherAt({ lat, lon }) {
  const j = await get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,is_day&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto`);
  const c = j.current;
  return { live: true, mood: mood(c.weather_code), temp: Math.round(c.temperature_2m), wind: c.wind_speed_10m, cloud: c.cloud_cover / 100, tz: j.timezone };
}
