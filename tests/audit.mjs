// node tests/audit.mjs <folder of tiles> lat lon reach   (or: node tests/audit.mjs raleigh)
import fs from 'node:fs';
const ctx = new Proxy({}, { get: (t, k) => k === 'measureText' ? s => ({ width: s.length * 30 }) : k === 'getImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : t[k] ?? (() => {}), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
const { readTile, assemble } = await import('../js/map.js'), { buildCity } = await import('../js/city.js'), { audit } = await import('../js/audit.js'), { HUES } = await import('../js/kit.js');
const U = {}; for (const n of 'uTime uPx uLit uWet uRain uSnow uWind uCloud uFlash uFog uGlow uZenith uHorizon uCrowd'.split(' ')) U[n] = { value: 0 }; U.uHue = { value: HUES };
const [d, lat, lon, R] = process.argv.slice(2); let c;
if (d === 'raleigh') { c = JSON.parse(fs.readFileSync(new URL('../data/raleigh.json', import.meta.url))); if (lat) c.focus = c.spots.find(s => s.name.startsWith(lat)).at; }
else c = assemble(fs.readdirSync(d).map(f => { const [x, y] = f.replace('.pbf', '').split('-').map(Number), b = fs.readFileSync(`${d}/${f}`); return { x, y, layers: readTile(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }; }), { lat: +lat, lon: +lon, name: 'Test' }, +R);
const t = Date.now(), b = buildCity(c, U, []); console.log(d.split('/').pop(), c.kind || 'bundled', 'built in', Date.now() - t, 'ms', b.mended || '', JSON.stringify(audit(c, b)));
