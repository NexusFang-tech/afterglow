// What makes an airport an airport: airliners at the gates, jet bridges, tall
// lights over the apron, lit runways and the airport's code on the roof.
import * as THREE from '../vendor/three.module.min.js';
import { dots, hash } from './kit.js';
import { planeMesh } from './air.js';

const area = p => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;
const seg = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]); };
const line = (p, r) => { let d = 1e9; for (let i = 1; i < r.pts.length; i++) d = Math.min(d, seg(p, r.pts[i - 1], r.pts[i])); return d; };

const holds = (q, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > q[1]) !== (p[j][1] > q[1]) && q[0] < (p[j][0] - p[i][0]) * (q[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

export function longestRunway(city) { let best = null; for (const r of (city.runways || []).filter(r => r.w > 40)) { const a = r.pts[0], b = r.pts[r.pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); const d = line(city.focus, r); if (!best || L - d > best.v) best = { a, b, L, v: L - d }; } return best && best.L > 500 ? best : null; }

export function airport(city, U, S, metal) {
  const F = city.focus, taxi = city.runways, solid = (p, pad) => city.buildings.some(b => Math.abs(b.p[0][0] - p[0]) < 420 && Math.abs(b.p[0][1] - p[1]) < 420 && b.p.some((a, i) => seg(p, a, b.p[(i + 1) % b.p.length]) < pad)), spots = [];
  const halls = city.buildings.filter(b => Math.abs(area(b.p)) > 2500 && Math.hypot(b.p[0][0] - F[0], b.p[0][1] - F[1]) < 1200);
  for (const b of halls) {
    const p = area(b.p) < 0 ? b.p.slice().reverse() : b.p;
    p.forEach((a, i) => { const c = p[(i + 1) % p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 36) return; const u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], n = [u[1], -u[0]], N = Math.max(1, Math.floor(L / 43));
      for (let k = 0; k < N; k++) { const t = (k + 0.5) * L / N, at = [a[0] + u[0] * t + n[0] * 31, a[1] + u[1] * t + n[1] * 31]; if (spots.length > 38 || (city.aprons.length && !city.aprons.some(q => holds(at, q))) || taxi.every(r => line(at, r) > 130) || taxi.some(r => r.w > 40 && line(at, r) < 70) || city.roads.some(r => line(at, r) < 24) || solid(at, 24) || spots.some(s => Math.hypot(s.at[0] - at[0], s.at[1] - at[1]) < 41)) continue; if (hash(at[0] + at[1]) < 0.16) continue; spots.push({ at, n, wall: [a[0] + u[0] * t, a[1] + u[1] * t], u }); } });
  }
  const out = []; if (spots.length) { // the busiest stretch of gates
    const crowd = s => spots.filter(q => Math.hypot(q.at[0] - s.at[0], q.at[1] - s.at[1]) < 260).length - Math.hypot(s.at[0] - F[0], s.at[1] - F[1]) / 160, best = spots.slice().sort((a, b) => crowd(b) - crowd(a))[0]; out.gate = [best.at[0] + best.n[0] * 45, best.at[1] + best.n[1] * 45];
    const m = planeMesh(U, spots.length), M = new THREE.Matrix4(); spots.forEach((s, i) => { M.makeRotationY(Math.atan2(s.n[1], -s.n[0])).setPosition(s.at[0], 4.4, s.at[1]); m.setMatrixAt(i, M); }); out.push(m);
    const glow = dots(spots.length * 2, U); spots.forEach((s, i) => {
      // Jet bridge from the building to the door behind the nose, and a light mast.
      const door = [s.at[0] - s.n[0] * 11 + s.u[0] * 4.2, s.at[1] - s.n[1] * 11 + s.u[1] * 4.2], w = [s.wall[0] + s.u[0] * 9, s.wall[1] + s.u[1] * 9], d = [door[0] - w[0], door[1] - w[1]], L = Math.hypot(...d) || 1, f = [d[0] / L, d[1] / L], mid = [(door[0] + w[0]) / 2, (door[1] + w[1]) / 2];
      metal.box(mid[0], 4.7, mid[1], f, L / 2, 1.5, 1.5, [0.2, 0.21, 0.23, 0.34]); metal.box(mid[0], 4.9, mid[1], f, L / 2 - 0.4, 0.4, 1.54, [1, 0.72, 0.42, 0.75]); metal.box(door[0], 1.7, door[1], f, 0.25, 1.7, 0.25, [0.1, 0.1, 0.11, 0.3]);
      const mast = [s.wall[0] - s.u[0] * 17 + s.n[0] * 3, s.wall[1] - s.u[1] * 17 + s.n[1] * 3]; metal.box(mast[0], 10, mast[1], f, 0.16, 10, 0.16, [0.1, 0.1, 0.11, 0.3]); metal.box(mast[0], 20, mast[1], s.u, 1.5, 0.25, 0.3, [1, 0.93, 0.8, 0.9]);
      glow.a.position.setXYZ(i, mast[0], 20, mast[1]); glow.a.aCol.setXYZW(i, 1, 0.93, 0.8, 0.9); glow.a.aSize.setX(i, 4.5); const j = spots.length + i, t = s.at; glow.a.position.setXYZ(j, t[0] + s.n[0] * 23, 6, t[1] + s.n[1] * 23); glow.a.aCol.setXYZW(j, 1, 0.1, 0.08, -1); glow.a.aSize.setX(j, 2.4); S.pool(mast[0] + s.n[0] * 13, mast[1] + s.n[1] * 13, 30, [0.16, 0.145, 0.12]);
    }); out.push(glow);
  }
  // The code goes on whichever big building has the most gates.
  const near = halls.slice().sort((a, b) => { const n = h => spots.filter(s => h.p.some(q => Math.hypot(q[0] - s.wall[0], q[1] - s.wall[1]) < 240)).length * 1000 + Math.abs(area(h.p)) / 100; return n(b) - n(a); })[0];
  if (near && city.iata) { const p = near.p; let e = null; p.forEach((a, i) => { const c = p[(i + 1) % p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (!e || L > e.L) e = { L, u: [(c[0] - a[0]) / L, (c[1] - a[1]) / L], a }; }); const x = p.reduce((q, v) => q + v[0], 0) / p.length, z = p.reduce((q, v) => q + v[1], 0) / p.length; S.add({ text: city.iata, x, y: near.h + 10, z, face: [e.u[1], -e.u[0]], h: 15, color: [0.1, 0.85, 1], both: true }); for (const k of [-1, 1]) metal.box(x + e.u[0] * k * 9, near.h + 2, z + e.u[1] * k * 9, e.u, 0.3, 3, 0.3, [0.1, 0.1, 0.11, 0.3]); }
  return out;
}
