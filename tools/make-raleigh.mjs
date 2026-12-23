// Lays out downtown Raleigh and Glenwood South for use when no live map is
// reachable. Streets follow the 1792 survey (127 m blocks, 20 m and 30 m
// streets, turned 2.3 degrees), checked against the surveyed positions of the
// landmark models. Venue names and positions are from OpenStreetMap
// (© OpenStreetMap contributors, ODbL). Lot lines and the everyday buildings
// between the landmarks are made up. Metres, x east, z south, State Capitol at 0,0.
import { writeFileSync } from 'node:fs';

let s = 1792;
const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const range = (a, b) => a + rnd() * (b - a);
const LAT = 35.7804, LON = -78.6391, KX = 111320 * Math.cos(LAT * Math.PI / 180), KZ = 110574;
const A = 2.3 * Math.PI / 180, C = Math.cos(A), S = Math.sin(A);
const out2 = (u, v) => [+(u * C - v * S).toFixed(1), +(u * S + v * C).toFixed(1)]; // street grid to map
const grid = (lat, lon) => { const x = (lon - LON) * KX, z = (LAT - lat) * KZ; return [x * C + z * S, -x * S + z * C]; };

// Street centrelines on the grid: u runs east, v runs south.
const U = { Boylan: -905, Glenwood: -767, West: -616, Harrington: -515, Dawson: -384, McDowell: -237, Salisbury: -89, Fayetteville: 0, Wilmington: 89, Blount: 237, Person: 384, Bloodworth: 531, East: 678, _E1: 825, _E2: 970, _W2: -1050 };
// Names starting with _ are filler streets around the edge, so the city doesn't stop dead.
const V = { Peace: -877, Johnson: -733, Tucker: -612, North: -500, Lane: -383, Jones: -236, Edenton: -89, Hillsborough: 0, Morgan: 89, Hargett: 236, Martin: 383, Davie: 530, Cabarrus: 677, Lenoir: 824, South: 965, _S1: 1110, _S2: 1255, _N1: -1020, _N2: -1165 };
const MAIN = { Glenwood: 14, Dawson: 15, McDowell: 15, Fayetteville: 17, Wilmington: 14, Salisbury: 14, Person: 13, Blount: 13, Peace: 16, Edenton: 14, Hillsborough: 16, Morgan: 15, Lenoir: 13, South: 14 };
// [from, to] along the other axis.
const runsV = { _W2: ['Peace', 'Lenoir'], Boylan: ['_N2', 'Lenoir'], Glenwood: ['_N2', 'Hillsborough'], West: ['Peace', 'Lenoir'], Harrington: ['Johnson', 'Davie'], Dawson: ['Peace', 'South'], McDowell: ['Peace', '_S2'], Salisbury: ['Peace', '_S1'], Fayetteville: ['Morgan', 'South'], Wilmington: ['Peace', '_S2'], Blount: ['_N2', '_S2'], Person: ['_N2', '_S2'], Bloodworth: ['North', '_S2'], East: ['North', '_S2'], _E1: ['North', '_S1'], _E2: ['North', '_S1'] };
const runsU = { _N2: ['Boylan', 'Person'], _N1: ['Boylan', 'Person'], Peace: ['_W2', 'Person'], Johnson: ['_W2', 'Harrington'], Tucker: ['_W2', 'West'], North: ['_W2', '_E2'], Lane: ['Boylan', '_E2'], Jones: ['_W2', '_E2'], Edenton: ['Dawson', '_E2'], Hillsborough: ['_W2', 'Salisbury'], Morgan: ['_W2', '_E2'], Hargett: ['_W2', '_E2'], Martin: ['West', '_E2'], Davie: ['West', '_E2'], Cabarrus: ['_W2', '_E2'], Lenoir: ['_W2', '_E2'], South: ['McDowell', '_E2'], _S1: ['McDowell', '_E2'], _S2: ['McDowell', 'East'] };
const FULL = n => n[0] === '_' ? '' : n + (n === 'Glenwood' || n === 'Boylan' ? ' Ave' : ' St');
const between = (v, a, b) => v >= Math.min(a, b) - 1 && v <= Math.max(a, b) + 1;
const roads = [];
const road = (name, w, pts) => roads.push({ name, w, pts: pts.map(p => out2(...p)) });
// Oakwood sits east of Person, north of Edenton: houses and trees, not blocks.
const homes = (u, v) => (u > U.Person && v < V.Edenton) || u > U.Bloodworth || v > V.South || v < V.Peace || u < U.Boylan || (u < U.West && v > V.Morgan);
for (const [n, [a, b]] of Object.entries(runsV)) road(FULL(n), MAIN[n] || 11, Object.entries(V).filter(([m, v]) => between(v, V[a], V[b]) && (v === V[a] || v === V[b] || (runsU[m] && between(U[n], U[runsU[m][0]], U[runsU[m][1]])))).map(([, v]) => [U[n], v]));
for (const [n, [a, b]] of Object.entries(runsU)) {
  const at = Object.entries(U).filter(([m, u]) => between(u, U[a], U[b]) && (u === U[a] || u === U[b] || between(V[n], V[runsV[m][0]], V[runsV[m][1]]))).map(([, u]) => [u, V[n]]);
  // City Plaza closes Cabarrus between Salisbury and Wilmington.
  if (n === 'Cabarrus') { road(FULL(n), 11, at.filter(p => p[0] <= U.Salisbury)); road(FULL(n), 11, at.filter(p => p[0] >= U.Wilmington)); } else road(FULL(n), MAIN[n] || 11, at);
}
road('New Bern Ave', 14, [[U.Wilmington, 0], [U.Blount, 0], [U.Person, 0], [U.Bloodworth, 0]]);

const quad = (a, b, c, d) => [out2(a, b), out2(c, b), out2(c, d), out2(a, d)];
const sq = { capitol: [U.Salisbury, V.Edenton, U.Wilmington, V.Morgan], nash: [U.Dawson, V.Hargett, U.McDowell, V.Martin], moore: [U.Blount, V.Hargett, U.Person, V.Martin] };
for (const q of roads) if (!q.name || q.name === 'Bloodworth St' || q.name === 'East St') q.quiet = 1;
const parks = Object.values(sq).map(r => quad(r[0] + 10, r[1] + 10, r[2] - 10, r[3] - 10));

const buildings = [];
const house = (u, v, w, d, h, turn) => buildings.push({ p: turn ? quad(u - d / 2, v - w / 2, u + d / 2, v + w / 2) : quad(u - w / 2, v - d / 2, u + w / 2, v + d / 2), h: +h.toFixed(1), house: 1 });
const add = (a, b, c, d, h, name) => buildings.push({ p: quad(a, b, c, d), h: +h.toFixed(1), ...(name ? { name } : {}) });
// Real towers that have no model yet. Position from the street address, size approximate.
const extra = [
  ['Marriott City Center', -58, 742, 46, 62, 66], ['Archdale Building', 48, -432, 50, 26, 66], ['400H', -450, 40, 62, 44, 80], ['One Glenwood', -725, 45, 50, 44, 48],
  ['The Line', -560, -690, 60, 60, 62], ['Smoky Hollow', -480, -800, 70, 70, 50], ['222 Glenwood', -728, -310, 44, 96, 26], ['Hue', -190, 320, 60, 70, 30],
];
const taken = extra.map(([n, u, v, w, d, h]) => { add(u - w / 2, v - d / 2, u + w / 2, v + d / 2, h * 0.3); add(u - w * 0.42, v - d * 0.42, u + w * 0.42, v + d * 0.42, h, n); return [u - w / 2, v - d / 2, u + w / 2, v + d / 2]; });
const hits = (a, b, m) => !(a[2] + m < b[0] || a[0] - m > b[2] || a[3] + m < b[1] || a[1] - m > b[3]);

const glen = (a, c) => Math.max(0, 1 - Math.abs((a + c) / 2 - U.Glenwood) / 75);
const fill = (a, b, c, d) => {
  const w = c - a, l = d - b, u = (a + c) / 2, v = (b + d) / 2, bars = v < V.Hillsborough ? glen(a, c) : 0, max = bars > 0.2 ? range(17, 30) : range(24, 46);
  if (w > max || l > max) { const t = range(0.36, 0.64); if (w > l) { fill(a, b, a + w * t, d); fill(a + w * t, b, c, d); } else { fill(a, b, c, b + l * t); fill(a, b + l * t, c, d); } return; }
  if (w < 8 || l < 8 || rnd() < 0.07) return;
  const me = [a + 0.4, b + 0.4, c - 0.4, d - 0.4]; if (taken.some(t => hits(me, t, 1))) return;
  const core = Math.exp(-((u / 200) ** 2)) * Math.exp(-(((v - 440) / 360) ** 2)), west = Math.exp(-(((u + 560) / 140) ** 2)) * (v > -900 && v < 500 ? 1 : 0);
  let h = 6 + rnd() * 8 + core * range(5, 40) + west * range(0, 16) * (1 - bars); if (bars > 0.2) h = 5 + rnd() * 6.5; else if (rnd() < 0.05) h += range(12, 28);
  add(...me, h); if (h > 24 && rnd() < 0.55) { const i = (me[2] - me[0]) * range(0.1, 0.28), j = (me[3] - me[1]) * range(0.1, 0.28); add(me[0] + i, me[1] + j, me[2] - i, me[3] - j, h + range(4, 12)); }
};
const us = Object.entries(U), vs = Object.entries(V).filter(([n]) => n !== 'Hillsborough');
// Walk the blocks: every gap between two neighbouring streets that both run here.
const cellsU = v => us.filter(([n]) => between(v, V[runsV[n][0]] + 2, V[runsV[n][1]] - 2)).map(([n, u]) => [u, (MAIN[n] || 11) / 2]);
const rows = Object.entries(V).map(([, v]) => v).sort((a, b) => a - b);
for (let j = 0; j < rows.length - 1; j++) {
  const mid = (rows[j] + rows[j + 1]) / 2, cu = cellsU(mid);
  for (let i = 0; i < cu.length - 1; i++) {
    const a = cu[i][0] + cu[i][1] + 5, c = cu[i + 1][0] - cu[i + 1][1] - 5, half = (cu[i][0] + cu[i + 1][0]) / 2;
    const has = v => Object.entries(runsU).some(([n, r]) => V[n] === v && between(half, U[r[0]], U[r[1]])) || (v === 0 && half > U.Wilmington && half < U.Bloodworth);
    if (!has(rows[j])) continue; // merged into the row above
    let k = j + 1; while (k < rows.length - 1 && !has(rows[k])) k++;
    const w = v => { const n = Object.keys(V).find(q => V[q] === v); return (MAIN[n] || 11) / 2 + 5; }, b = rows[j] + w(rows[j]), d = rows[k] - w(rows[k]);
    if (Object.values(sq).some(r => hits([a, b, c, d], [r[0] + 15, r[1] + 15, r[2] - 15, r[3] - 15], 0))) continue;
    // The state government mall has lawns between its big buildings.
    if (Math.abs(half) < 60 && rows[j] < V.Edenton) { fill(a, b, a + 26, d); continue; }
    if (homes(half, mid)) { // Victorians on narrow lots, front doors to the long streets
      for (const [side, turn] of [[a + 9, 1], [c - 9, 1]]) for (let v = b + 9; v < d - 6; v += range(15, 20)) house(side + range(-1.5, 1.5), v, range(8.5, 11), range(11, 15), range(5.6, 8.4), turn);
      for (const v of [b + 9, d - 9]) for (let u = a + 30; u < c - 26; u += range(15, 20)) house(u, v + range(-1.5, 1.5), range(8.5, 11), range(11, 15), range(5.6, 8.4), 0);
      continue;
    }
    // Red Hat Amphitheater's new site, 205 W. Lenoir St. The old one, a block
    // north, closed in October 2026.
    if (half > U.Dawson && half < U.McDowell && rows[j] === V.Lenoir) continue;
    if (half > U.Dawson && half < U.McDowell && rows[j] === V.Cabarrus) { fill(a, d - 34, c, d); continue; }
    fill(a, b, c, d);
  }
}
const amp = { at: out2((U.Dawson + U.McDowell) / 2, V.Lenoir + 74), turn: 2.3 };

// Bars and restaurants on the map, December 2026.
const venues = [
  ['Dogwood Bar & Eatery', 35.7877846, -78.6470511, 1], ['Incendiary Brewing', 35.780178, -78.6483313, 1], ['The Avenue', 35.7809428, -78.6479437, 1], ['Teets', 35.7858423, -78.6476493, 1], ['Alchemy', 35.7876626, -78.6469526, 1],
  ['The Black Flower', 35.788513, -78.646707, 1], ['Clouds Brewing', 35.7826453, -78.6464134, 1], ['Nomad', 35.7845763, -78.6476259, 1], ['Havana Deluxe', 35.7861137, -78.6477009, 1], ['Dram & Draught', 35.780117, -78.647967, 1],
  ['District', 35.7837561, -78.6472559, 1], ['Botanical Lounge', 35.7856609, -78.6475829, 1], ['Tin Roof', 35.7842951, -78.6472431, 1], ['La Mala', 35.7826118, -78.6456657, 1], ['The Brass Tap', 35.7812649, -78.6456816, 1],
  ['Raleigh Beer Garden', 35.7881998, -78.6469825, 1], ['Vino', 35.78793, -78.6495716, 1], ['Bodega', 35.7878021, -78.6474541, 1], ['Lucky B Sports Pub', 35.7859829, -78.6480496, 1], ['Super Rad Retro Lounge', 35.7820663, -78.6473415, 1],
  ['Hibernian', 35.7848041, -78.6475493, 1], ['Split', 35.7853414, -78.6475854, 1], ['Killjoy', 35.7821751, -78.6456302, 1], ['Mosaic', 35.7826714, -78.6471162, 1], ['Sugar House', 35.7874872, -78.6470733, 1], ['Johnson Street Yacht Club', 35.7876443, -78.6495704, 1],
  ['Five Star', 35.7842036, -78.6459028, 0], ['Mellow Mushroom', 35.7883717, -78.6474415, 0], ['Vidrio', 35.7866369, -78.6470943, 0], ['Dirty V', 35.7843429, -78.6476301, 0], ['Smash', 35.7864283, -78.6470869, 0], ['Wonderland Kitchen & Cocktails', 35.78402, -78.6472162, 0],
  ['Ziba’s Kitchen', 35.7836198, -78.6477386, 0], ['42nd Street Oyster Bar', 35.7831205, -78.64624, 0], ["Sullivan's", 35.786009, -78.6471269, 0], ['Sushi O Bistro', 35.7836279, -78.6472448, 0], ['Anise Pho', 35.7834352, -78.6472638, 0], ['La Placita', 35.7875248, -78.6474697, 0],
  ['The Roast Grill', 35.780248, -78.6457571, 0], ['Sushi Blues Cafe', 35.7844382, -78.6476243, 0], ['Burger Village', 35.7869622, -78.6470947, 0], ['Puerro’s', 35.7871021, -78.6470894, 0],
  ['The Raleigh Times', 35.7780412, -78.6386226, 1], ['The Davie', 35.7753896, -78.6368743, 1], ["Slim's", 35.7773952, -78.6381276, 1], ['The Anchor', 35.7779685, -78.6390376, 1], ['Lincoln Theatre', 35.7739927, -78.6374211, 1], ['The Haymaker', 35.7734865, -78.6389169, 1], ['Watts & Ward', 35.77798, -78.6367442, 1], ['Tir Na Nog', 35.7773891, -78.6367708, 1],
].map(([name, lat, lon, bar]) => { const [u, v] = grid(lat, lon); return { name, at: out2(u, v), bar: !!bar }; });

const spots = [
  { name: 'Fayetteville Street', at: out2(0, 300) }, { name: 'State Capitol', at: out2(0, 105) }, { name: 'Glenwood South', at: out2(U.Glenwood, -470) }, { name: 'Moore Square', at: out2(237, 330) }, { name: 'Convention Center', at: out2(-120, 824) }, { name: 'Red Hat Amphitheater', at: out2(-310, V.Lenoir) }, { name: 'Warehouse District', at: out2(U.West, 383) }, { name: 'Oakwood', at: out2(U.Bloodworth, -300) },
];
const city = { name: 'Raleigh', label: 'Downtown Raleigh', lat: LAT, lon: LON, tz: 'America/New_York', focus: spots[0].at, simplified: true, amp, spots, venues, roads, parks, buildings };
writeFileSync(new URL('../data/raleigh.json', import.meta.url), JSON.stringify(city));
console.log(buildings.length, 'buildings,', roads.length, 'streets,', venues.length, 'venues');
