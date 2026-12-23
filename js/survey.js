// Checks the map against itself before anything is built. Real map data has
// buildings on top of roads, the same building twice, divided roads drawn as
// two lines, and streets cut where map tiles meet. This sorts those out, and
// answers "is there a wall here?" and "is this somebody's lane?" for the rest.
const area = p => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;
const holds = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
export const toSeg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); };
const box = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { if (q[0] < a) a = q[0]; if (q[1] < b) b = q[1]; if (q[0] > c) c = q[0]; if (q[1] > d) d = q[1]; } return [a, b, c, d]; };

const CELL = 32;
class Grid { constructor() { this.m = new Map(); } put(b, v) { for (let x = Math.floor(b[0] / CELL); x <= Math.floor(b[2] / CELL); x++) for (let z = Math.floor(b[1] / CELL); z <= Math.floor(b[3] / CELL); z++) { const k = x * 100003 + z, a = this.m.get(k); a ? a.push(v) : this.m.set(k, [v]); } } at(x, z) { return this.m.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) || []; } }

export class Survey {
  constructor(buildings, roads = []) { this.setBuildings(buildings); this.setRoads(roads); }
  setBuildings(list) { this.b = new Grid(); for (const b of list) { b.box = box(b.p); const m = 14; this.b.put([b.box[0] - m, b.box[1] - m, b.box[2] + m, b.box[3] + m], b); } }
  setRoads(list) { this.r = new Grid(); for (const r of list) for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], m = r.w / 2 + 3, q = box([a, b]); this.r.put([q[0] - m, q[1] - m, q[2] + m, q[3] + m], { a, b, r }); } }
  // The building at this spot and height, if any. pad widens every wall.
  hit(x, z, pad = 0, y = 1.5) { for (const b of this.b.at(x, z)) { if ((b.base || 0) > y + 1.2 || b.h + (b.house ? 3 : 0) < y) continue; const q = b.box; if (x < q[0] - pad || z < q[1] - pad || x > q[2] + pad || z > q[3] + pad) continue; if (holds(b.p, x, z) && !(b.holes || []).some(h => holds(h, x, z))) return b; if (pad > 0) for (let i = 0; i < b.p.length; i++) if (toSeg(x, z, b.p[i], b.p[(i + 1) % b.p.length]) < pad) return b; } return null; }
  // Metres to the nearest wall at street level, up to 14.
  room(x, z) { let d = 14; for (const b of this.b.at(x, z)) { if ((b.base || 0) > 4.4) continue; const q = b.box; if (x < q[0] - d || z < q[1] - d || x > q[2] + d || z > q[3] + d) continue; if (holds(b.p, x, z)) return 0; for (let i = 0; i < b.p.length; i++) d = Math.min(d, toSeg(x, z, b.p[i], b.p[(i + 1) % b.p.length])); } return d; }
  // The tallest thing within r metres.
  tall(x, z, r) { let h = 0; const seen = new Set(); for (let i = -r; i <= r; i += Math.min(r, 30) || 1) for (let j = -r; j <= r; j += Math.min(r, 30) || 1) for (const b of this.b.at(x + i, z + j)) { if (seen.has(b)) continue; seen.add(b); const q = b.box; if (b.h > h && x > q[0] - r && z > q[1] - r && x < q[2] + r && z < q[3] + r) h = b.h; } return h; }
  // The road whose asphalt covers this spot, ignoring `skip`.
  road(x, z, margin = 0, skip = null, lvl = skip?.lvl) { for (const s of this.r.at(x, z)) { if (s.r === skip || (lvl !== undefined && (s.r.lvl || 0) !== lvl)) continue; if (toSeg(x, z, s.a, s.b) < s.r.w / 2 - margin) return s.r; } return null; }
  car(x, z, dx, dz, l = 2.4, w = 0.95, pad = 0.15) { for (const i of [-1, 0, 1]) for (const j of [-1, 1]) if (this.hit(x + dx * l * i - dz * w * j, z + dz * l * i + dx * w * j, pad)) return true; return false; }
}

// Do two parked cars overlap? Each is [x, z, dx, dz]; a and b are half lengths.
export function touch(p, q, a = 2.95, w = 1.08) { for (const [u, v] of [[p[2], p[3]], [-p[3], p[2]], [q[2], q[3]], [-q[3], q[2]]]) { const ext = c => Math.abs(c[2] * u + c[3] * v) * a + Math.abs(-c[3] * u + c[2] * v) * w; if (Math.abs((q[0] - p[0]) * u + (q[1] - p[1]) * v) > ext(p) + ext(q)) return false; } return true; }

// Roundabouts: small one-way loops whose points all sit on a circle.
export function rings(roads) {
  const k = p => Math.round(p[0]) + ',' + Math.round(p[1]), from = new Map(); for (const r of roads) if (r.one) { const L = r.pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - r.pts[i][0], p[1] - r.pts[i][1]), 0); r.len = L; if (L < 230) { const q = k(r.pts[0]); from.has(q) ? from.get(q).push(r) : from.set(q, [r]); } }
  const round = pts => { const c = [0, 0]; pts.forEach(p => { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length; }); const d = pts.map(p => Math.hypot(p[0] - c[0], p[1] - c[1])), m = d.reduce((a, v) => a + v, 0) / d.length; return m > 4 && m < 42 && d.every(v => Math.abs(v - m) < 1.5 + m * 0.2) ? { c, R: m } : null; };
  for (const r of roads) { if (!r.one || r.ring || r.len > 230) continue; const end = k(r.pts[0]), walk = (at, path, L) => { if (at === end && path.length) { const pts = path.flatMap(q => q.pts.slice(0, -1)); return pts.length >= 7 && round(pts) ? path : null; } if (path.length > 12) return null; for (const o of from.get(at) || []) { if (path.includes(o) || L + o.len > 260) continue; const f = walk(k(o.pts[o.pts.length - 1]), [...path, o], L + o.len); if (f) return f; } return null; }; const loop = walk(k(r.pts[r.pts.length - 1]), [r], r.len); if (loop) { const q = round(loop.flatMap(v => v.pts.slice(0, -1))); let s = 0; const p = loop.flatMap(v => v.pts.slice(0, -1)); p.forEach((a, i) => { const b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }); loop.forEach(v => { v.ring = q; v.median = s > 0 ? 1 : -1; v.w = Math.min(v.w, 7.5); v.quiet = 1; v.apart = 99; }); } }
}

// Drop doubled and swallowed buildings; stand taller parts on the roof below
// them instead of letting two walls share one plane.
export function tidy(list) {
  const S = new Survey(list), gone = new Set(), big = list.slice().sort((a, b) => Math.abs(area(b.p)) - Math.abs(area(a.p))), rank = new Map(big.map((b, i) => [b, i]));
  for (const s of big) {
    const cx = s.p.reduce((a, q) => a + q[0], 0) / s.p.length, cz = s.p.reduce((a, q) => a + q[1], 0) / s.p.length, probe = [...s.p.map(q => [q[0] + (cx - q[0]) * 0.06, q[1] + (cz - q[1]) * 0.06])], step = Math.max(1, Math.floor(probe.length / 12));
    for (const l of new Set([...S.b.at(cx, cz), ...S.b.at(...s.p[0])])) {
      if (l === s || gone.has(l) || rank.get(l) > rank.get(s)) continue; let n = 0, k = 0; for (let i = 0; i < probe.length; i += step) { n++; if (holds(l.p, ...probe[i]) && !(l.holes || []).some(h => holds(h, ...probe[i]))) k++; } if (k < n * 0.8) continue;
      if (s.cut && l.cut) { l.h = Math.max(l.h, s.h); gone.add(s); break; }
      if (s.h <= l.h + 0.6 && (s.base || 0) >= (l.base || 0) - 0.5) { gone.add(s); break; }
      if (s.h > l.h && (s.base || 0) < l.h) s.base = l.h - 0.3;
    }
  }
  const out = list.filter(b => !gone.has(b) && b.h - (b.base || 0) > 0.6);
  // Halves of a building on two map tiles get one height and one look.
  const cut = out.filter(b => b.cut); cut.forEach((a, i) => { for (const b of cut.slice(0, i)) if (Math.abs(a.h - b.h) < 40 && a.p.some(q => q[0] > b.box[0] - 1 && q[0] < b.box[2] + 1 && q[1] > b.box[1] - 1 && q[1] < b.box[3] + 1 && (holds(b.p, ...q) || b.p.some((v, k) => toSeg(...q, v, b.p[(k + 1) % b.p.length]) < 0.7)))) { a.look = b.look ??= b.seed; a.h = b.h; a.house = b.house; break; } });
  // Roofs that would sit at exactly the same height flicker, so none do.
  out.forEach((b, i) => { b.h += (i % 11) * 0.013; }); return out;
}

const NARROW = { 22: 12, 20: 11.5, 17: 10.5, 15: 9.5, 13: 8.5, 10: 7, 8: 6 };
const walkAlong = (pts, step, fn) => { let d = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; const n = Math.max(1, Math.round(l / step)); for (let k = i === 1 ? 0 : 1; k <= n; k++) fn(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, d + l * k / n, i, k / n, (b[0] - a[0]) / l, (b[1] - a[1]) / l); d += l; } return d; };

export function mend(roads, S) {
  rings(roads);
  // Slip lanes and the short legs into a roundabout are one lane wide.
  const tips = new Map(), tk = p => Math.round(p[0] / 2) + ',' + Math.round(p[1] / 2), aim = (r, e) => { const n = r.pts.length, a = e ? r.pts[n - 1] : r.pts[0], b = e ? r.pts[n - 2] : r.pts[1], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [(a[0] - b[0]) / l, (a[1] - b[1]) / l]; }; for (const r of roads) for (const e of [0, 1]) { const q = tk(e ? r.pts[r.pts.length - 1] : r.pts[0]); tips.has(q) ? tips.get(q).push([r, e]) : tips.set(q, [[r, e]]); }
  // Does the street carry straight on past either end at the same size?
  const goesOn = r => [0, 1].some(e => { const p = e ? r.pts[r.pts.length - 1] : r.pts[0], d = aim(r, e), X = Math.round(p[0] / 2), Z = Math.round(p[1] / 2); for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) for (const [o, f] of tips.get((X + x) + ',' + (Z + z)) || []) { if (o === r || o.ring) continue; const g = aim(o, f); if (d[0] * g[0] + d[1] * g[1] < -0.86 && o.w >= r.w) return true; } return false; });
  const loop = roads.filter(r => r.ring), feeds = p => loop.some(r => Math.abs(Math.hypot(p[0] - r.ring.c[0], p[1] - r.ring.c[1]) - r.ring.R) < 4); for (const r of roads) if (r.one && !r.ring && ((r.len < 130 && (feeds(r.pts[0]) || feeds(r.pts[r.pts.length - 1]))) || (r.len < 45 && !goesOn(r)))) { r.w = Math.min(r.w, 6.6); r.slip = 1; }
  // 1. Divided roads: two one-way lines side by side share a median.
  const G = new Grid(); for (const r of roads) if (r.one) for (let i = 1; i < r.pts.length; i++) { const q = box([r.pts[i - 1], r.pts[i]]); G.put([q[0] - 34, q[1] - 34, q[2] + 34, q[3] + 34], { a: r.pts[i - 1], b: r.pts[i], r }); }
  for (const r of roads) { if (!r.one || r.ring || r.slip) continue; let L = 0, R = 0, n = 0; walkAlong(r.pts, 12, (x, z, d, i, k, ux, uz) => { n++; let best = 34, sg = 0; for (const s of G.at(x, z)) { if (s.r === r || s.r.lvl !== r.lvl) continue; const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1, dot = ((s.b[0] - s.a[0]) * ux + (s.b[1] - s.a[1]) * uz) / l; if (dot > -0.8) continue; const q = toSeg(x, z, s.a, s.b); if (q < best && q > 2) { best = q; sg = (s.a[0] - x) * -uz + (s.a[1] - z) * ux > 0 ? 1 : -1; r.apart = Math.min(r.apart || 99, q); } } if (sg > 0) R++; else if (sg < 0) L++; }); if (Math.max(L, R) > n * 0.5) r.median = R > L ? 1 : -1; }
  for (const r of roads) if (r.ring) continue; else if (r.median) r.w = Math.max(5.5, Math.min(NARROW[r.w] || r.w, (r.apart || 99) - 1)); else if (r.one && r.quiet) r.w = Math.min(r.w, 9);
  // 2. Roads through buildings: lift the building if it's a deck or a bridge
  //    over a real street, otherwise end the road at the wall.
  const out = []; let lifted = 0, ended = 0;
  for (const r of roads) {
    const bad = []; walkAlong(r.pts, 2, (x, z, d) => { const b = r.lvl ? null : S.hit(x, z, 1.5); bad.push([x, z, d, b]); }); if (!bad.some(q => q[3])) { out.push(r); continue; }
    const seen = new Set(bad.map(q => q[3]).filter(Boolean)), keep = new Set(); for (const b of seen) { const run = bad.filter(q => q[3] === b).length * 2, size = Math.abs(area(b.p)), through = bad.filter(q => q[3] === b && holds(b.p, q[0], q[1])).length; if (b.house || through < 2) { keep.add(b); continue; } if ((r.w >= 13 || (run < 46 && size < 5200)) && b.h > 4) { b.base = Math.max(b.base || 0, 5.4); b.h = Math.max(b.h, 7.6); b.legs = 1; lifted++; } else keep.add(b); }
    const pieces = []; let run = []; for (const q of bad) { if (q[3] && keep.has(q[3])) { if (run.length) pieces.push(run); run = []; } else run.push(q); } if (run.length) pieces.push(run); if (pieces.length !== 1 || pieces[0].length !== bad.length) ended++;
    for (const p of pieces) { if (p[p.length - 1][2] - p[0][2] < 9) continue; const d0 = p[0][2], d1 = p[p.length - 1][2], pts = [[p[0][0], p[0][1]]]; let d = 0; for (let i = 1; i < r.pts.length; i++) { d += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]); if (d > d0 + 0.5 && d < d1 - 0.5) pts.push(r.pts[i]); } pts.push([p[p.length - 1][0], p[p.length - 1][1]]); out.push({ ...r, pts }); }
  }
  // 3. Join street pieces end to end, so cars don't vanish at every seam.
  const open = new Set(out), ends = new Map(), k = p => Math.round(p[0] / 2) + ',' + Math.round(p[1] / 2), put = r => { for (const e of [0, 1]) { const q = k(e ? r.pts[r.pts.length - 1] : r.pts[0]); ends.has(q) ? ends.get(q).push([r, e]) : ends.set(q, [[r, e]]); } }; out.forEach(put);
  const dirOut = (r, e) => { const n = r.pts.length, a = e ? r.pts[n - 1] : r.pts[0], b = e ? r.pts[Math.max(0, n - 2)] : r.pts[Math.min(n - 1, 1)], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [(a[0] - b[0]) / l, (a[1] - b[1]) / l]; };
  const same = (a, b) => !a.ring && !b.ring && a.w === b.w && a.lvl === b.lvl && !!a.one === !!b.one && (a.median || 0) === (b.median || 0) && !!a.quiet === !!b.quiet && (a.name === b.name || !a.name || !b.name);
  for (const first of out) { let r = first; if (!open.has(r)) continue; for (let guard = 0; guard < 400; guard++) { let hit = null; for (const e of [1, 0]) { const p = e ? r.pts[r.pts.length - 1] : r.pts[0], d = dirOut(r, e), X = Math.round(p[0] / 2), Z = Math.round(p[1] / 2); let bs = 0.55; for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) for (const [o, f] of ends.get((X + x) + ',' + (Z + z)) || []) { if (o === r || !open.has(o) || !same(r, o) || (r.one && f === e)) continue; const q = f ? o.pts[o.pts.length - 1] : o.pts[0]; if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 1.8) continue; const g = dirOut(o, f), s = -(d[0] * g[0] + d[1] * g[1]); if (s > bs) { bs = s; hit = [e, o, f]; } } if (hit) break; } if (!hit) break;
      const [e, o, f] = hit, tail = f === (e ? 0 : 1) ? o.pts : o.pts.slice().reverse(), pts = e ? [...r.pts, ...tail.slice(1)] : [...tail.slice(0, -1), ...r.pts], j = { ...r, pts, name: r.name || o.name }; open.delete(r); open.delete(o); open.add(j); put(j); r = j; } }
  const done = [...open]; done.lifted = lifted; done.ended = ended; return done;
}

// Round off gentle bends, leaving crossings exactly where they are.
export function soften(roads) {
  const key = p => Math.round(p[0]) + ',' + Math.round(p[1]), n = new Map(); for (const r of roads) r.pts.forEach((p, i) => { const k = key(p); n.set(k, (n.get(k) || 0) + (i && i < r.pts.length - 1 ? 2 : 1)); });
  return roads.map(r => { const out = [r.pts[0]]; for (let i = 1; i < r.pts.length - 1; i++) { const a = r.pts[i - 1], b = r.pts[i], c = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.hypot(c[0] - b[0], c[1] - b[1]); if (l < 0.6) continue; const dot = ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) / (l * m || 1); if (n.get(key(b)) > 2 || dot > 0.995 || dot < 0.2) { out.push(b); continue; } const t = Math.min(l * 0.42, m * 0.42, 9), p = [b[0] + (a[0] - b[0]) / l * t, b[1] + (a[1] - b[1]) / l * t], q = [b[0] + (c[0] - b[0]) / m * t, b[1] + (c[1] - b[1]) / m * t], N = dot > 0.95 ? 2 : 4; for (let k = 0; k <= N; k++) { const f = k / N, g = 1 - f; out.push([g * g * p[0] + 2 * g * f * b[0] + f * f * q[0], g * g * p[1] + 2 * g * f * b[1] + f * f * q[1]]); } } out.push(r.pts[r.pts.length - 1]); return { ...r, pts: out }; });
}

// How much space each street really has, and what fits in it.
export function measure(roads, S, wide, kind) {
  for (const r of roads) {
    const room = []; walkAlong(r.pts, 4, (x, z, d) => room.push([d, r.lvl ? 14 : S.room(x, z)])); const sorted = room.map(q => q[1]).sort((a, b) => a - b), mid = sorted[Math.floor(sorted.length * 0.35)] ?? 14; if (mid < r.w / 2 + 0.9) r.w = Math.max(5.6, Math.min(r.w, 2 * (mid - 0.9)));
    const spare = (sorted[Math.floor(sorted.length * 0.2)] ?? 14) - r.w / 2, want = r.w > 18 || r.lvl || (r.median && r.w > 11.8) ? 0 : r.quiet ? 1.9 : wide; r.walk = want && spare > 1.1 ? Math.min(want, spare) : 0; r.room = room;
    // Lanes, from the kind of street, its real one-way tag and how wide it is.
    r.park = !r.quiet && !r.median && !r.lvl && (!kind || kind === 'city') && r.w >= 11 && r.w <= 17; const use = r.w - (r.park ? 4.3 : r.quiet ? 0.6 : 0.8); r.lanes = r.quiet || r.w < 7.4 ? 1 : r.one ? Math.max(1, Math.floor(use / 3.1)) : r.w <= 13 ? 1 : Math.max(1, Math.floor(use / 2 / 3.1 + 0.15)); r.lane = Math.min(3.9, use / (r.lanes * (r.one ? 1 : 2)));
  } return roads;
}
export const roomAt = (r, d) => { if (!r.room?.length) return 14; const a = r.room, i = Math.max(0, Math.min(a.length - 1, Math.round(d / (a[a.length - 1][0] || 1) * (a.length - 1)))); return Math.min(a[i][1], a[Math.max(0, i - 1)][1], a[Math.min(a.length - 1, i + 1)][1]); };
