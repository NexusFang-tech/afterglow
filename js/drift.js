// The camera. It wanders the street network by itself, prefers wide streets,
// turns when it feels like it, and lets you look around with a drag.
import * as THREE from '../vendor/three.module.min.js';

export class Drift {
  constructor(city, camera) {
    this.cam = camera; this.focus = city.focus; this.mode = 'street'; this.yaw = this.pitch = 0; this.hold = false; this.t = 0;
    const key = p => Math.round(p[0] / 3) + ',' + Math.round(p[1] / 3); this.nodes = new Map();
    const node = p => { const k = key(p); if (!this.nodes.has(k)) this.nodes.set(k, { p, to: [] }); return this.nodes.get(k); };
    for (const r of city.roads) for (let i = 1; i < r.pts.length; i++) { const a = node(r.pts[i - 1]), b = node(r.pts[i]); if (a === b) continue; a.to.push({ n: b, w: r.w, name: r.name }); b.to.push({ n: a, w: r.w, name: r.name }); }
    let best = null, d = 1e9;
    for (const n of this.nodes.values()) { const q = Math.hypot(n.p[0] - this.focus[0], n.p[1] - this.focus[1]); if (q < d && n.to.length > 1) { d = q; best = n; } }
    this.at = best || this.nodes.values().next().value; this.prev = null; this.path = [this.at.p.slice()]; this.names = ['']; this.s = 0;
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.extend(); this.first = true;
    this.top = Math.max(30, ...city.buildings.map(b => b.h), ...(city.marks || []).map(l => l.top));
  }
  extend() {
    while (this.path.length < 90) {
      const here = this.at, back = this.prev; let opts = here.to.filter(o => o.n !== back); if (!opts.length) opts = here.to; if (!opts.length) break;
      const score = o => {
        const dx = o.n.p[0] - here.p[0], dz = o.n.p[1] - here.p[1], l = Math.hypot(dx, dz) || 1; let s = o.w / 15 + Math.random() * 0.55;
        if (back) { const bx = here.p[0] - back.p[0], bz = here.p[1] - back.p[1], bl = Math.hypot(bx, bz) || 1; s += (dx * bx + dz * bz) / (l * bl) * 0.55; }
        return s - Math.max(0, Math.hypot(o.n.p[0] - this.focus[0], o.n.p[1] - this.focus[1]) - 260) / 160;
      };
      const pick = opts.map(o => [score(o), o]).sort((a, b) => b[0] - a[0])[0][1], a = here.p, b = pick.n.p, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 9));
      for (let i = 1; i <= n; i++) { this.path.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); this.names.push(pick.name); }
      this.prev = here; this.at = pick.n;
    }
  }
  // Averaging nearby path points rounds the corners.
  sample(s, r = 3) {
    let x = 0, z = 0, w = 0; for (let i = -r; i <= r; i++) { const t = Math.max(0, Math.min(this.path.length - 1.001, s + i)), k = Math.floor(t), f = t - k, a = this.path[k], b = this.path[k + 1] || a, g = r + 1 - Math.abs(i); x += (a[0] + (b[0] - a[0]) * f) * g; z += (a[1] + (b[1] - a[1]) * f) * g; w += g; }
    return [x / w, z / w];
  }
  get street() { return this.names[Math.min(this.names.length - 1, Math.round(this.s) + 1)] || ''; }
  drag(dx, dy) { this.yaw = Math.max(-2.6, Math.min(2.6, this.yaw + dx)); this.pitch = Math.max(-0.7, Math.min(0.9, this.pitch + dy)); }
  update(dt) {
    this.t += dt; const P = new THREE.Vector3(), L = new THREE.Vector3();
    if (this.mode === 'skyline') {
      const a = this.t * 0.028 + 2.5, R = 430; P.set(this.focus[0] + Math.cos(a) * R, 58 + Math.sin(this.t * 0.05) * 12, this.focus[1] + Math.sin(a) * R); L.set(this.focus[0], 58, this.focus[1]);
    } else {
      const above = this.mode === 'above'; this.s += dt * (above ? 1.5 : 0.82);
      while (this.s > 30) { this.path.splice(0, 10); this.names.splice(0, 10); this.s -= 10; this.extend(); }
      const p = this.sample(this.s, above ? 5 : 3), q = this.sample(this.s + (above ? 13 : 7), above ? 5 : 3), y = above ? 54 + Math.sin(this.t * 0.11) * 7 : 3.5 + Math.sin(this.t * 0.17) * 0.6;
      P.set(p[0], y, p[1]); L.set(q[0], above ? 47 : y + 4.6, q[1]);
    }
    if (!this.hold) { const k = Math.exp(-dt * 0.35); this.yaw *= k; this.pitch *= k; }
    const f = this.first ? 1 : 1 - Math.exp(-dt * 1.6); this.first = false; this.pos.lerp(P, f); this.look.lerp(L, f);
    const d = this.look.clone().sub(this.pos), sph = new THREE.Spherical().setFromVector3(d); sph.theta += this.yaw; sph.phi = Math.max(0.12, Math.min(2.5, sph.phi - this.pitch)); d.setFromSpherical(sph);
    this.cam.position.copy(this.pos); this.cam.up.set(0, 1, 0); this.cam.lookAt(this.pos.clone().add(d)); this.cam.rotateZ(Math.sin(this.t * 0.13) * 0.012); this.cam.updateMatrixWorld();
  }
}
