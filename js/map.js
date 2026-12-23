// Where the city comes from. Live: OpenStreetMap for any place on Earth, as
// vector tiles from OpenFreeMap (free, no key, made for this). Otherwise: the
// bundled Raleigh. Search is Nominatim, with Photon as the understudy.

const get = async (url, ms = 9000, as = 'json') => {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(`The map service answered ${r.status}. Try again in a minute.`); return await r[as](); } finally { clearTimeout(t); }
};
const LEFT = new Set('gb ie jp au nz in za ke tz ug zm zw bw na mz mw ls sz th my sg id hk mo lk bd np pk bt cy mt jm tt bb bs gy sr fj pg'.split(' '));

export const bundled = async () => (await fetch(new URL('../data/raleigh.json', import.meta.url), { cache: 'no-cache' })).json();

export async function findPlace(text) {
  let hit; const where = a => a.city || a.town || a.village || a.suburb || a.county;
  try { const r = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(text)}`); if (r.length) { const p = r[0], a = p.address || {}; hit = { lat: +p.lat, lon: +p.lon, spot: a.road || a.neighbourhood || a.suburb || p.name, city: where(a) || p.name || text, cc: a.country_code }; } }
  catch { const r = await get(`https://photon.komoot.io/api/?limit=1&q=${encodeURIComponent(text)}`), f = r.features?.[0]; if (f) { const a = f.properties; hit = { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], spot: a.street || a.name, city: a.city || a.county || a.name || text, cc: (a.countrycode || '').toLowerCase() }; } }
  if (!hit) throw new Error("Couldn't find that place. Try adding the city or country."); return named(hit);
}
const named = h => ({ lat: h.lat, lon: h.lon, name: h.city, label: [h.spot, h.city].filter((v, i, l) => v && l.indexOf(v) === i).join(', '), left: LEFT.has(h.cc), us: /^(us|ca|mx|pr)$/.test(h.cc || '') });

export async function placeAt(lat, lon) {
  try { const p = await get(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=${lat}&lon=${lon}`), a = p.address || {}; return named({ lat, lon, spot: a.neighbourhood || a.suburb || a.road, city: a.city || a.town || a.village || a.county || 'Here', cc: a.country_code }); } catch { return { lat, lon, name: 'Here', label: 'Your neighborhood' }; }
}

// ---- Vector tiles. A tile is a protobuf: layers of features drawn on a 4096 grid.
export function readTile(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf), td = new TextDecoder(), out = {};
  const each = (at, end, fn) => { while (at < end) { let v; [v, at] = num(at); const f = v >>> 3, w = v & 7; if (w === 0) { let n; [n, at] = num(at); fn(f, n); } else if (w === 2) { let n; [n, at] = num(at); fn(f, at, at + n); at += n; } else if (w === 5) { fn(f, dv.getFloat32(at, true)); at += 4; } else if (w === 1) { fn(f, dv.getFloat64(at, true)); at += 8; } else throw new Error('Unreadable map tile'); } };
  const num = at => { let r = 0, m = 1, b; do { b = u8[at++]; r += (b & 127) * m; m *= 128; } while (b > 127); return [r, at]; };
  const list = (at, end) => { const a = []; let n; while (at < end) { [n, at] = num(at); a.push(n); } return a; }, zz = n => (n % 2 ? -(n + 1) / 2 : n / 2);
  each(0, u8.length, (f, a, b) => {
    if (f !== 3) return; const L = { name: '', extent: 4096, features: [] }, keys = [], vals = [], raw = [];
    each(a, b, (g, p, q) => {
      if (g === 1) L.name = td.decode(u8.subarray(p, q)); else if (g === 3) keys.push(td.decode(u8.subarray(p, q))); else if (g === 5) L.extent = p; else if (g === 2) raw.push([p, q]);
      else if (g === 4) { let v; each(p, q, (h, x, y) => { v = h === 1 ? td.decode(u8.subarray(x, y)) : h === 6 ? zz(x) : h === 7 ? !!x : x; }); vals.push(v); }
    });
    for (const [p, q] of raw) {
      const F = { type: 0, tags: {}, rings: [] }; each(p, q, (h, x, y) => {
        if (h === 3) F.type = x; else if (h === 2) { const t = list(x, y); for (let i = 0; i < t.length; i += 2) F.tags[keys[t[i]]] = vals[t[i + 1]]; }
        else if (h === 4) { const c = list(x, y); let i = 0, X = 0, Y = 0, ring = null; while (i < c.length) { const cmd = c[i] & 7, n = c[i++] >>> 3; if (cmd === 7) continue; for (let k = 0; k < n; k++) { X += zz(c[i++]); Y += zz(c[i++]); if (cmd === 1) F.rings.push(ring = []); ring.push([X, Y]); } } }
      }); L.features.push(F);
    }
    out[L.name] = L;
  }); return out;
}

const Z = 14; let source;
// Dense places get 850 m around you. Suburbs and airports need much more room.
export async function cityAt(place, reach) {
  if (reach) return loadCity(place, reach); const c = await loadCity(place, 850); return c.kind === 'city' ? c : loadCity(place, c.kind === 'airport' ? 2200 : 1500);
}
const kept = new Map();
async function loadCity(place, reach) {
  source ||= (await get('https://tiles.openfreemap.org/planet')).tiles[0]; const n = 2 ** Z, kx = 111320 * Math.cos(place.lat * Math.PI / 180), kz = 110574;
  const tx = lon => (lon + 180) / 360 * n, ty = lat => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n, dLat = reach / kz, dLon = reach / kx, want = [];
  for (let x = Math.floor(tx(place.lon - dLon)); x <= Math.floor(tx(place.lon + dLon)); x++) for (let y = Math.floor(ty(place.lat + dLat)); y <= Math.floor(ty(place.lat - dLat)); y++) want.push([((x % n) + n) % n, y]);
  const tiles = await Promise.all(want.map(async ([x, y]) => ({ x, y, layers: await (kept.get(x + ',' + y) || (() => { const p = get(source.replace('{z}', Z).replace('{x}', x).replace('{y}', y), 20000, 'arrayBuffer').then(readTile); if (kept.size > 40) kept.clear(); kept.set(x + ',' + y, p); p.catch(() => kept.delete(x + ',' + y)); return p; })()) })));
  return assemble(tiles, place, reach);
}

const ROAD = { motorway: 22, trunk: 20, primary: 17, secondary: 15, tertiary: 13, minor: 10, busway: 9 };
const area = p => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;

// Tiles overlap a little at their edges. Cut each line exactly at the seam, so
// the next tile's piece starts where this one stops.
const inTile = (p, E) => {
  const out = []; let run = null; for (let i = 1; i < p.length; i++) { const [x, y] = p[i - 1], [X, Y] = p[i], dx = X - x, dy = Y - y; let a = 0, b = 1; for (const [d, o] of [[-dx, x], [dx, E - x], [-dy, y], [dy, E - y]]) { if (d === 0) { if (o < 0) a = 2; } else { const t = o / d; if (d < 0) a = Math.max(a, t); else b = Math.min(b, t); } } if (a >= b) { if (run) out.push(run); run = null; continue; } const s = [x + dx * a, y + dy * a], e = [x + dx * b, y + dy * b]; if (!run || a > 0) { if (run) out.push(run); run = [s]; } run.push(e); if (b < 1) { out.push(run); run = null; } } if (run) out.push(run); return out.filter(r => r.length > 1);
};
// The stretches of a line that are inside the loaded area.
const inReach = (p, near) => { const out = []; let run = []; for (const q of p) { if (near(q)) run.push(q); else { if (run.length > 1) out.push(run); run = []; } } if (run.length > 1) out.push(run); return out; };

// Turns map tiles into the same shape as the bundled city.
export function assemble(tiles, place, reach) {
  const n = 2 ** Z, kx = 111320 * Math.cos(place.lat * Math.PI / 180), kz = -110574, roads = [], buildings = [], parks = [], venues = [], runways = [], names = [], water = [], woods = [], aprons = [], cover = new Map(); let id = 0, iata = '', built = 0;
  for (const t of tiles) {
    const pt = E => ([x, y]) => { const X = (t.x + x / E) / n * 360 - 180, Y = Math.atan(Math.sinh(Math.PI * (1 - 2 * (t.y + y / E) / n))) * 180 / Math.PI; return [(X - place.lon) * kx, (Y - place.lat) * kz]; };
    const go = (name, fn) => { const L = t.layers[name]; if (L) for (const f of L.features) fn(f, f.rings.map(r => r.map(pt(L.extent))), L.extent); }, near = p => Math.hypot(p[0], p[1]) < reach;
    go('building', (f, rings, E) => {
      if (f.type !== 3 || f.tags.hide_3d) return; let last = null;
      rings.forEach((p, i) => { const A = area(f.rings[i]); if (p.length < 3) return; if (A <= 0) { if (last && -A > 6) (last.holes ||= []).push(p); return; } last = null; const c = p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]); if (!near(c)) return; const raw = f.rings[i], m = raw.reduce((a, q) => [a[0] + q[0] / raw.length, a[1] + q[1] / raw.length], [0, 0]); if (m[0] < 0 || m[1] < 0 || m[0] >= E || m[1] >= E) return;
        const size = Math.abs(area(p)); if (size < 14) return; const seed = Math.abs(Math.sin((c[0] + ++id) * 12.9898) * 43758.5453) % 1; let h = +f.tags.render_height || 0; const base = +f.tags.render_min_height || 0;
        const k = Math.floor(c[0] / 80) + ',' + Math.floor(c[1] / 80); if (!base) { cover.set(k, (cover.get(k) || 0) + size); if (Math.hypot(...c) < 600) built += size; }
        last = { p, h: Math.min(h, 830), base, k, size, seed, ...(raw.some(q => q[0] <= 0 || q[1] <= 0 || q[0] >= E || q[1] >= E) ? { cut: 1 } : {}) }; buildings.push(last); });
    });
    go('transportation', (f, _, E) => { const rings = f.rings.flatMap(r => inTile(r, E)).map(r => r.map(pt(E))), way = +f.tags.oneway || 0; if (f.type !== 2) return; const c = f.tags.class, w = ROAD[c]; if (!w || f.tags.brunnel === 'tunnel') return; for (const p of rings) for (const q of inReach(p, near)) roads.push({ name: '', w: f.tags.ramp ? 8 : w, pts: way < 0 ? q.slice().reverse() : q, ...(way || f.tags.ramp ? { one: 1 } : {}), ...(f.tags.ramp ? { ramp: 1 } : {}), lvl: f.tags.brunnel === 'bridge' ? (+f.tags.layer || 1) : 0, ...(c === 'minor' ? { quiet: 1 } : {}), live: 1 }); });
    go('transportation_name', (f, rings) => { const nm = f.tags['name:latin'] || f.tags.name; if (nm && f.type === 2) for (const p of rings) names.push([nm, p]); });
    go('water', (f, rings) => { if (f.type === 3) for (const p of rings) if (p.some(q => Math.hypot(...q) < reach * 1.6)) water.push(p); });
    go('park', (f, rings) => { if (f.type === 3) for (const p of rings) if (p.some(near)) parks.push(p); });
    go('landcover', (f, rings) => { if (f.type === 3 && /grass|wood/.test(f.tags.class)) for (const p of rings) if (p.some(near)) (f.tags.class === 'wood' ? woods : parks).push(p); });
    go('aerodrome_label', f => { iata ||= f.tags.iata || ''; });
    go('poi', (f, rings) => { const c = f.tags.class, s = f.tags.subclass, nm = f.tags['name:latin'] || f.tags.name; if (!nm || !rings[0]) return; const bar = /^(bar|beer|pub)$/.test(c) || /bar|pub|nightclub|biergarten|music_venue/.test(s || ''); if (bar || /^(restaurant|cafe|fast_food|music|theatre|cinema|ice_cream)$/.test(c)) { const at = rings[0][0]; if (near(at) && !venues.some(v => v.name === nm)) venues.push({ name: nm, at, bar }); } });
    go('aeroway', (f, all, E) => { const rings = f.type === 2 ? f.rings.flatMap(r => inTile(r, E)).map(r => r.map(pt(E))) : all; if (f.type === 3 && f.tags.class === 'apron') aprons.push(...rings); if (f.type === 2 && /runway|taxiway/.test(f.tags.class)) for (const p of rings) for (const q of inReach(p, near)) runways.push({ name: f.tags.class === 'runway' ? 'Runway' + (f.tags.ref ? ' ' + f.tags.ref : '') : 'Taxiway' + (f.tags.ref ? ' ' + f.tags.ref : ''), w: f.tags.class === 'runway' ? 45 : 22, pts: q }); });
  }
  // About 5 m is the map's way of saying nobody measured it. Guess from the size
  // and how tightly the block is packed: detached houses, or city buildings.
  for (const b of buildings) { const dense = (cover.get(b.k) || 0) / 6400 > 0.34; if (b.h <= 5 && !b.base) b.h = dense ? 9 + b.seed * 10 : b.size < 330 ? 4.8 + b.seed * 2.6 : b.size < 900 ? 6 + b.seed * 5 : 7 + b.seed * 8; if (!dense && b.size < 460 && b.h < 11 && !b.base) b.house = 1; }
  const share = built / (Math.PI * 600 * 600), strip = runways.some(r => r.w > 40 && r.pts.some(p => Math.hypot(...p) < 1300)), homes = buildings.filter(b => b.house).length / (buildings.length || 1), loose = share < 0.2 || (share < 0.3 && homes > 0.6), kind = loose ? (strip ? 'airport' : 'suburb') : 'city';
  if (kind === 'airport') for (const b of buildings) if (b.size > 2500) b.hall = 1;
  // Tiles keep street names apart from the streets. Match them up by position.
  for (const r of roads) { const m = r.pts[r.pts.length >> 1], q = r.pts[(r.pts.length >> 1) - 1] || m, c = [(m[0] + q[0]) / 2, (m[1] + q[1]) / 2]; let best = 9; for (const [nm, p] of names) for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(a[0] + dx * t - c[0], a[1] + dz * t - c[1]); if (d < best) { best = d; r.name = nm; } } }
  if (buildings.length < 6 || roads.length < 2) throw new Error("There isn't enough mapped here to build a city. Try somewhere more built up.");
  return { ...place, focus: [0, 0], reach, kind, woods, aprons, iata, roads, parks, water, buildings: buildings.filter(b => b.h > b.base), venues, runways };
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
