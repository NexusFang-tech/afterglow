// The camera. It wanders the streets by itself, stays near where you asked to
// be, turns around at dead ends, and lets you look around with a drag. At an
// airport it follows the taxiways instead.
import * as THREE from '../vendor/three.module.min.js';

const ROAM = { city: 260, suburb: 380, airport: 620 };
export class Drift {
  constructor(city, camera) {
    this.cam = camera; this.focus = city.focus; this.mode = 'street'; this.yaw = this.pitch = 0; this.hold = false; this.t = 0; this.roam = ROAM[city.kind] || ROAM.city; this.air = city.kind === 'airport'; this.sv = city.survey;
    const ways = this.air && city.runways.length ? city.runways.filter(r => r.w < 40) : city.roads.filter(r => r.w < 21 && r.w > 6.7 && !r.ramp);
    this.graph(ways.length ? ways : city.roads); this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.first = true; this.extend();
    this.top = Math.max(30, ...city.buildings.map(b => b.h), ...(city.marks || []).map(l => l.top));
  }
  graph(ways) {
    const cell = new Map(), all = [], k = (x, z) => x + ',' + z; // ends within 2.5 m are the same corner
    const node = p => { const X = Math.floor(p[0] / 4), Z = Math.floor(p[1] / 4); for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) for (const n of cell.get(k(X + x, Z + z)) || []) if (Math.hypot(n.p[0] - p[0], n.p[1] - p[1]) < 2.5) return n; const n = { p, to: [] }, q = k(X, Z); cell.has(q) ? cell.get(q).push(n) : cell.set(q, [n]); all.push(n); return n; };
    for (const r of ways) for (let i = 1; i < r.pts.length; i++) { const a = node(r.pts[i - 1]), b = node(r.pts[i]); if (a === b || (this.sv && [0, 0.25, 0.5, 0.75, 1].some(f => this.sv.hit(a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f, 1, 3.5)))) continue; a.to.push({ n: b, w: r.w, name: r.name }); b.to.push({ n: a, w: r.w, name: r.name, wrong: !!r.one }); }
    // Start on the best connected streets nearby, not on a stray bit of road.
    const far = n => Math.hypot(n.p[0] - this.focus[0], n.p[1] - this.focus[1]); let best = null, score = -1e9; const seen = new Set();
    for (const s of all) { if (seen.has(s)) continue; const group = [s]; seen.add(s); for (let i = 0; i < group.length; i++) for (const o of group[i].to) if (!seen.has(o.n)) { seen.add(o.n); group.push(o.n); } let near = null, d = 1e9, len = 0; for (const n of group) { const q = far(n); if (q < this.roam) len += n.to.reduce((a, o) => a + Math.hypot(o.n.p[0] - n.p[0], o.n.p[1] - n.p[1]), 0) / 2; if (q < d) { d = q; near = n; } } const v = Math.min(len, 1500) - d * 4; if (v > score) { score = v; best = near; } }
    this.at = best; this.prev = null; this.path = [best.p.slice()]; this.names = [best.to[0]?.name || '']; this.s = 0;
  }
  extend() {
    let guard = 0; while (this.path.length < 300 && guard++ < 600) {
      const here = this.at, back = this.prev, out = p => Math.hypot(p[0] - this.focus[0], p[1] - this.focus[1]); if (!here.to.length) break;
      const score = o => {
        const dx = o.n.p[0] - here.p[0], dz = o.n.p[1] - here.p[1], l = Math.hypot(dx, dz) || 1; let s = o.w / 15 + Math.random() * 0.55 - (o.wrong ? 1.6 : 0);
        if (o.n === back) s -= 3.4; else if (back) { const bx = here.p[0] - back.p[0], bz = here.p[1] - back.p[1], bl = Math.hypot(bx, bz) || 1; s += (dx * bx + dz * bz) / (l * bl) * 0.55; }
        return s - Math.max(0, out(o.n.p) - this.roam) / 35;
      };
      const pick = here.to.map(o => [score(o), o]).sort((a, b) => b[0] - a[0])[0][1], a = here.p, b = pick.n.p, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 3));
      if (pick.n === back) { const f = [(a[0] - b[0]) / l, (a[1] - b[1]) / l], r = [-f[1], f[0]]; for (let i = 1; i < 7; i++) { const t = i / 6 * Math.PI, c = 1 - Math.cos(t); this.path.push([a[0] + f[0] * 4 * Math.sin(t) + r[0] * 2 * c, a[1] + f[1] * 4 * Math.sin(t) + r[1] * 2 * c]); this.names.push(pick.name); } }
      for (let i = 1; i <= n; i++) { this.path.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); this.names.push(pick.name); }
      this.prev = here; this.at = pick.n;
    }
  }
  // Averaging nearby path points rounds the corners.
  sample(s, r = 3) {
    let x = 0, z = 0, w = 0; for (let i = -r; i <= r; i++) { const t = Math.max(0, Math.min(this.path.length - 1.001, s + i)), k = Math.floor(t), f = t - k, a = this.path[k], b = this.path[k + 1] || a, g = r + 1 - Math.abs(i); x += (a[0] + (b[0] - a[0]) * f) * g; z += (a[1] + (b[1] - a[1]) * f) * g; w += g; }
    return [x / w, z / w];
  }
  get street() { return this.names[Math.min(this.names.length - 1, Math.round(this.s) + 3)] || ''; }
  drag(dx, dy) { this.yaw = Math.max(-2.6, Math.min(2.6, this.yaw + dx)); this.pitch = Math.max(-0.7, Math.min(0.9, this.pitch + dy)); }
  update(dt) {
    this.t += dt; const P = new THREE.Vector3(), L = new THREE.Vector3();
    if (this.mode === 'skyline') {
      const a = this.t * 0.028 + 2.5, R = this.air ? 520 : 430, at = b => [this.focus[0] + Math.cos(b) * R, this.focus[1] + Math.sin(b) * R], over = this.sv ? Math.max(...[0, 0.07, 0.14, 0.21, 0.28].map(d => this.sv.tall(...at(a + d), 26))) + 16 : 0, y = Math.max(Math.min(90, 34 + this.top * 0.3), over); P.set(this.focus[0] + Math.cos(a) * R, y + Math.sin(this.t * 0.05) * 10, this.focus[1] + Math.sin(a) * R); L.set(this.focus[0], Math.min(58, this.top * 0.6), this.focus[1]);
    } else {
      const above = this.mode === 'above'; this.s += dt * (above ? 4.5 : this.air ? 3.3 : 2.3);
      while (this.s > 90) { this.path.splice(0, 30); this.names.splice(0, 30); this.s -= 30; this.extend(); }
      const p = this.sample(this.s, above ? 6 : 3), q = this.sample(this.s + (above ? 32 : 11), above ? 6 : 4), y = above ? Math.max(50 + Math.sin(this.t * 0.11) * 7, this.sv ? Math.max(this.sv.tall(p[0], p[1], 5), this.sv.tall(...this.sample(this.s + 9, 6), 5)) + 12 : 0) : (this.air ? 5.5 : 3.5) + Math.sin(this.t * 0.17) * 0.6;
      let dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); if (l < 6) { dx = this.look.x - this.pos.x; dz = this.look.z - this.pos.z; l = Math.hypot(dx, dz) || 1; } const D = above ? 100 : 60;
      P.set(p[0], y, p[1]); L.set(p[0] + dx / l * D, above ? 31 : y + (this.air ? 2.5 : 4.4), p[1] + dz / l * D);
    }
    if (!this.hold) { const k = Math.exp(-dt * 0.35); this.yaw *= k; this.pitch *= k; }
    const f = this.first ? 1 : 1 - Math.exp(-dt * 1.6), g = this.first ? 1 : 1 - Math.exp(-dt * (this.mode === 'street' ? 5 : 1.6)), far = Math.hypot(P.x - this.pos.x, P.z - this.pos.z) > 60; this.pos.lerp(P, far ? 1 : g);
    if (this.sv && this.sv.hit(this.pos.x, this.pos.z, 0.8, this.pos.y)) { this.pos.x = P.x; this.pos.z = P.z; if (this.mode !== 'street') this.pos.y = Math.max(this.pos.y, P.y); }
    // Turn like a head, not like a compass needle: smoothly, and never too fast.
    const w = L.clone().sub(this.mode === 'skyline' ? this.pos : P), head = Math.atan2(w.z, w.x), rise = Math.atan2(w.y, Math.hypot(w.x, w.z)), diff = Math.atan2(Math.sin(head - this.head), Math.cos(head - this.head)), most = dt * 0.85;
    if (this.first) { this.head = head; this.rise = rise; } else { this.head += Math.max(-most, Math.min(most, diff * f)); this.rise += (rise - this.rise) * f; } this.first = false;
    this.look.set(this.pos.x + Math.cos(this.head) * 60, this.pos.y + Math.tan(this.rise) * 60, this.pos.z + Math.sin(this.head) * 60);
    const d = this.look.clone().sub(this.pos), sph = new THREE.Spherical().setFromVector3(d); sph.theta += this.yaw; sph.phi = Math.max(0.12, Math.min(2.5, sph.phi - this.pitch)); d.setFromSpherical(sph);
    this.cam.position.copy(this.pos); this.cam.up.set(0, 1, 0); this.cam.lookAt(this.pos.clone().add(d)); this.cam.rotateZ(Math.sin(this.t * 0.13) * 0.012); this.cam.updateMatrixWorld();
  }
}
