// The street network: where streets really cross, which crossings get lights
// and which get stop signs, and what colour a light is showing right now.

const key = p => Math.round(p[0]) + ',' + Math.round(p[1]);

// Map roads don't always share a point where they meet. Cut them where they do.
export function node(roads) {
  const cell = 45, grid = new Map(), segs = [], put = (k, s) => { let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(s); };
  roads.forEach((r, ri) => { for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], s = { ri, i, a, b, lvl: r.lvl || 0, cut: [] }; segs.push(s); for (let x = Math.floor(Math.min(a[0], b[0]) / cell - 0.05); x <= Math.floor(Math.max(a[0], b[0]) / cell + 0.05); x++) for (let z = Math.floor(Math.min(a[1], b[1]) / cell - 0.05); z <= Math.floor(Math.max(a[1], b[1]) / cell + 0.05); z++) put(x + ',' + z, s); } });
  for (const s of segs) {
    const ax = s.a[0], az = s.a[1], dx = s.b[0] - ax, dz = s.b[1] - az, seen = new Set();
    for (let x = Math.floor(Math.min(ax, s.b[0]) / cell - 0.05); x <= Math.floor(Math.max(ax, s.b[0]) / cell + 0.05); x++) for (let z = Math.floor(Math.min(az, s.b[1]) / cell - 0.05); z <= Math.floor(Math.max(az, s.b[1]) / cell + 0.05); z++) for (const t of grid.get(x + ',' + z) || []) {
      if (t.ri === s.ri || t.lvl !== s.lvl || seen.has(t)) continue; seen.add(t);
      const ex = t.b[0] - t.a[0], ez = t.b[1] - t.a[1], det = dx * ez - dz * ex; if (Math.abs(det) < 1e-6) continue;
      const k = ((t.a[0] - ax) * ez - (t.a[1] - az) * ex) / det, m = ((t.a[0] - ax) * dz - (t.a[1] - az) * dx) / det, L = Math.hypot(dx, dz), M = Math.hypot(ex, ez), e = 1.5;
      if (k * L > e && k * L < L - e && m * M > -e && m * M < M + e) s.cut.push(k);
    }
  }
  let at = 0; return roads.map(r => {
    const pts = [r.pts[0]]; for (let i = 1; i < r.pts.length; i++) { const s = segs[at++]; let last = -1; for (const k of s.cut.sort((p, q) => p - q)) { if (k - last < 1e-3) continue; last = k; pts.push([s.a[0] + (s.b[0] - s.a[0]) * k, s.a[1] + (s.b[1] - s.a[1]) * k]); } pts.push(r.pts[i]); }
    return { ...r, pts };
  });
}

export function junctions(roads) {
  const near = new Map(), all = []; // points within 14 m count as one crossing
  const find = p => { for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) for (const j of near.get((Math.round(p[0] / 14) + x) + ',' + (Math.round(p[1] / 14) + z)) || []) if (Math.hypot(j.p[0] - p[0], j.p[1] - p[1]) < 13) return j; return null; };
  const count = new Map(); for (const r of roads) r.pts.forEach((p, i) => { const k = key(p); count.set(k, (count.get(k) || 0) + (i && i < r.pts.length - 1 ? 2 : 1)); });
  for (const r of roads) for (const p of r.pts) if (count.get(key(p)) > 2) { let j = find(p); if (!j) { j = { p, arms: [] }; all.push(j); const k = Math.round(p[0] / 14) + ',' + Math.round(p[1] / 14); near.has(k) ? near.get(k).push(j) : near.set(k, [j]); } }
  for (const r of roads) r.pts.forEach((p, i) => {
    if (count.get(key(p)) < 3) return; const j = find(p); if (!j) return;
    for (const s of [-1, 1]) { let q = null, e = null; for (let k = i + s; r.pts[k]; k += s) { const l = Math.hypot(r.pts[k][0] - j.p[0], r.pts[k][1] - j.p[1]); if (l > 16) { q = r.pts[k]; break; } if (l > 5) e = r.pts[k]; } q ||= e; if (!q) continue; const dx = q[0] - j.p[0], dz = q[1] - j.p[1], l = Math.hypot(dx, dz), d = [dx / l, dz / l]; if (!j.arms.some(a => a.d[0] * d[0] + a.d[1] * d[1] > 0.9)) j.arms.push({ d, w: r.w, name: r.name, live: r.live, r, out: r.one && s > 0, walk: r.walk }); }
  });
  const list = all.filter(j => j.arms.length > 2).map((j, i) => {
    // The main street is the widest one that carries straight on.
    const on = a => (j.arms.some(b => b !== a && a.d[0] * b.d[0] + a.d[1] * b.d[1] < -0.85) ? 1 : 0), main = j.arms.slice().sort((a, b) => b.w - a.w || on(b) - on(a))[0]; let cross = 0; for (const a of j.arms) { a.g = Math.abs(a.d[0] * main.d[0] + a.d[1] * main.d[1]) > 0.72 ? 0 : 1; if (a.g) cross = Math.max(cross, a.w); }
    j.main = main.w; j.cross = cross; j.kind = main.w >= 13 && cross >= 11 && main.w < 21 ? 'light' : main.w < 13 && main.w >= 9 ? (main.live && j.arms.length === 3 ? 'side' : 'stop') : main.w >= 13 && cross ? 'side' : ''; j.off = (Math.abs(j.p[0] * 0.031 + j.p[1] * 0.047 + i * 0.13) * 7) % 24; return j;
  });
  for (const j of list) if (j.arms.some(a => a.r.ring)) { j.kind = 'yield'; j.arms.forEach(a => { a.inner = true; }); }
  // Where divided roads meet, four crossings act as one: shared timing, and
  // lights only on the way in, never in the middle.
  const lights = list.filter(j => j.kind === 'light' || j.kind === 'side'), group = new Map(), root = j => { while (group.get(j) !== j) j = group.get(j); return j; }; lights.forEach(j => group.set(j, j));
  for (const j of lights) for (const k of lights) if (j !== k && Math.abs(j.p[0] - k.p[0]) < 34 && Math.abs(j.p[1] - k.p[1]) < 34) { const l = Math.hypot(k.p[0] - j.p[0], k.p[1] - j.p[1]), a = l < 34 && j.arms.find(q => ((k.p[0] - j.p[0]) * q.d[0] + (k.p[1] - j.p[1]) * q.d[1]) / l > 0.93); if (a) { a.inner = true; group.set(root(j), root(k)); } }
  const sets = new Map(); for (const j of lights) { const r = root(j); sets.has(r) ? sets.get(r).push(j) : sets.set(r, [j]); }
  for (const s of sets.values()) { if (s.length < 2) continue; const lit = s.some(j => j.kind === 'light'), best = s.flatMap(j => j.arms).sort((a, b) => b.w - a.w)[0]; for (const j of s) { if (lit) { j.kind = 'light'; j.off = s[0].off; for (const a of j.arms) a.g = Math.abs(a.d[0] * best.d[0] + a.d[1] * best.d[1]) > 0.72 ? 0 : 1; } } }
  return list;
}

// A 24 second cycle: green, yellow, a beat of all red, then the cross street.
export const CYCLE = 24;
export const light = (t, off, g) => { const k = (((t + off + g * 12) % CYCLE) + CYCLE) % CYCLE; return k < 8.6 ? 2 : k < 11 ? 1 : 0; };
