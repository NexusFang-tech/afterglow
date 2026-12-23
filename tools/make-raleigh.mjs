// Lays out a simplified downtown Raleigh for use when no live map is reachable.
// Street names, the 1792 grid, the squares and the tall buildings are real.
// Lot lines and the smaller buildings are made up. Metres, x east, z south,
// with the State Capitol at the origin.
import { writeFileSync } from 'node:fs';

let s = 1792;
const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const range = (a, b) => a + rnd() * (b - a);

const X = { West: -590, Harrington: -465, Dawson: -335, McDowell: -205, Salisbury: -78, Fayetteville: 0, Wilmington: 78, Blount: 208, Person: 335, Bloodworth: 460 };
const Z = { North: -465, Lane: -335, Jones: -205, Edenton: -78, Morgan: 78, Hargett: 205, Martin: 330, Davie: 460, Cabarrus: 590, Lenoir: 720, South: 850 };
const x0 = X.West, x1 = X.Bloodworth, z0 = Z.North, z1 = Z.South;

const roads = [];
const wide = new Set(['Dawson', 'McDowell', 'Fayetteville', 'Wilmington', 'Salisbury', 'Morgan', 'Edenton', 'South']);
const line = (name, a, b, w) => {
  // Break every street at each crossing so the camera can turn there.
  const cuts = a[0] === b[0]
    ? Object.values(Z).concat(0).filter(z => z >= Math.min(a[1], b[1]) && z <= Math.max(a[1], b[1])).sort((p, q) => p - q).map(z => [a[0], z])
    : Object.values(X).filter(x => x >= Math.min(a[0], b[0]) && x <= Math.max(a[0], b[0])).sort((p, q) => p - q).map(x => [x, a[1]]);
  roads.push({ name: name + ' St', w, pts: cuts });
};
for (const [n, x] of Object.entries(X)) line(n, [x, n === 'Fayetteville' ? Z.Morgan : z0], [x, z1], wide.has(n) ? 15 : 11);
for (const [n, z] of Object.entries(Z)) line(n, [x0, z], [x1, z], wide.has(n) ? 15 : 11);
line('Hillsborough', [x0, 0], [X.Salisbury, 0], 13);
line('New Bern', [X.Wilmington, 0], [x1, 0], 13);

// Heights are approximate, in metres.
const towers = [
  { name: 'PNC Plaza', x: 39, z: 395, w: 44, d: 52, h: 164, spire: 1 },
  { name: 'Two Hannover Square', x: -39, z: 525, w: 44, d: 46, h: 131 },
  { name: '150 Fayetteville', x: -39, z: 140, w: 44, d: 48, h: 122 },
  { name: 'Red Hat Tower', x: 143, z: 525, w: 54, d: 40, h: 87 },
  { name: 'FNB Tower', x: 39, z: 655, w: 42, d: 50, h: 92 },
  { name: 'Marriott City Center', x: -39, z: 655, w: 44, d: 60, h: 66 },
  { name: 'SkyHouse', x: 270, z: 395, w: 40, d: 56, h: 77 },
  { name: 'The Dillon', x: -528, z: 268, w: 54, d: 46, h: 73 },
  { name: '400H', x: -400, z: 40, w: 56, d: 40, h: 82 },
  { name: 'Charter Square', x: 39, z: 525, w: 44, d: 56, h: 52 },
  { name: 'Wake County Justice Center', x: -141, z: 268, w: 56, d: 70, h: 62 },
  { name: 'Archdale Building', x: 39, z: -400, w: 50, d: 30, h: 66 },
];

const parks = [
  { name: 'Capitol Square', r: [X.Salisbury, Z.Edenton, X.Wilmington, Z.Morgan] },
  { name: 'Nash Square', r: [X.Dawson, Z.Hargett, X.McDowell, Z.Martin] },
  { name: 'Moore Square', r: [X.Blount, Z.Hargett, X.Person, Z.Martin] },
];

const buildings = [];
const rect = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]].map(p => p.map(v => +v.toFixed(1)));
const add = (x, z, w, d, h, name) => buildings.push({ p: rect(x, z, w, d), h: +h.toFixed(1), ...(name ? { name } : {}) });

for (const t of towers) {
  add(t.x, t.z, t.w, t.d, t.h * 0.12 + 6, undefined);
  add(t.x, t.z, t.w * 0.84, t.d * 0.84, t.h * 0.86, t.name);
  add(t.x, t.z, t.w * 0.62, t.d * 0.62, t.h);
  if (t.spire) add(t.x, t.z, 3, 3, t.h + 24);
}
// The Capitol: a low cross with a dome-sized block on top.
add(0, 0, 28, 48, 17, 'State Capitol'); add(0, 0, 46, 18, 17); add(0, 0, 13, 13, 27);

const hits = (a, b, m) => !(a[2] + m < b[0] || a[0] - m > b[2] || a[3] + m < b[1] || a[1] - m > b[3]);
const taken = towers.map(t => [t.x - t.w / 2, t.z - t.d / 2, t.x + t.w / 2, t.z + t.d / 2]);

const fill = (r) => {
  const [a, b, c, d] = r, w = c - a, l = d - b;
  const max = range(26, 48);
  if (w > max || l > max) {
    const t = range(0.36, 0.64);
    if (w > l) { fill([a, b, a + w * t, d]); fill([a + w * t, b, c, d]); } else { fill([a, b, c, b + l * t]); fill([a, b + l * t, c, d]); }
    return;
  }
  if (w < 9 || l < 9 || rnd() < 0.07) return;
  const me = [a + 0.4, b + 0.4, c - 0.4, d - 0.4];
  if (taken.some(t => hits(me, t, 1))) return;
  const x = (a + c) / 2, z = (b + d) / 2;
  // Tallest along Fayetteville St, falling off to the sides and north.
  const core = Math.exp(-((x / 190) ** 2)) * Math.exp(-(((z - 400) / 330) ** 2));
  let h = 7 + rnd() * 9 + core * range(6, 46);
  if (rnd() < 0.05) h += range(18, 34);
  add(x, z, me[2] - me[0], me[3] - me[1], h);
  if (h > 24 && rnd() < 0.6) add(x, z, (me[2] - me[0]) * range(0.4, 0.75), (me[3] - me[1]) * range(0.4, 0.75), h + range(4, 12));
};

const xs = Object.values(X), zs = Object.values(Z);
for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
  const r = [xs[i], zs[j], xs[i + 1], zs[j + 1]];
  if (parks.some(p => hits(r, p.r, -2))) continue;
  const north = zs[j + 1] <= Z.Morgan;
  if (north && xs[i] === X.Fayetteville) continue; // no Fayetteville St up here
  if (north && xs[i] === X.Salisbury) r[2] = X.Wilmington;
  const m = 13;
  if (zs[j] === Z.Edenton) { // Hillsborough and New Bern split this row
    fill([r[0] + m, r[1] + m, r[2] - m, -m]); fill([r[0] + m, m, r[2] - m, r[3] - m]);
  } else fill([r[0] + m, r[1] + m, r[2] - m, r[3] - m]);
}

const out = { name: 'Raleigh', label: 'Downtown Raleigh', lat: 35.7804, lon: -78.6391, tz: 'America/New_York', focus: [0, 330], simplified: true, roads, parks: parks.map(p => p.r), buildings };
writeFileSync(new URL('../data/raleigh.json', import.meta.url), JSON.stringify(out));
console.log(buildings.length, 'buildings,', roads.length, 'streets');
