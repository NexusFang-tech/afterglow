// Real aircraft shapes, so nobody mistakes a flying car for flight 1417.
// Planes: high, straight, three lights and a row of cabin windows.
// Helicopters: lower, circling, a spinning disc and a searchlight.
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from './sky.js';
import { dots } from './kit.js';
import { beamMesh } from './amp.js';
import { FLIGHTS } from './config.js';
import { longestRunway } from './airport.js';

const NP = 4, NH = 2;
function merge(list, keep) { const P = [], N = [], K = []; for (const [g, k] of list) { const q = g.index ? g.toNonIndexed() : g; if (!(keep && q.attributes.aK)) q.computeVertexNormals(); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) K.push(keep && q.attributes.aK ? q.attributes.aK.getX(i) : k); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); return g; }
const slab = (pts, y0, y1) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, y1, 0); return g; };
// Both point along +x.
function plane() {
  const tube = new THREE.CylinderGeometry(2, 2, 27, 16, 1).rotateZ(-Math.PI / 2), nose = new THREE.SphereGeometry(2, 16, 10).scale(2.1, 1, 1).translate(13.4, 0, 0), tail = new THREE.CylinderGeometry(0.4, 2, 9, 16, 1).rotateZ(Math.PI / 2).translate(-17.9, 0.5, 0), fin = slab([[-15, 0], [-21.5, 0], [-23.5, 7], [-20.8, 7]], -0.2, 0.2).rotateX(-Math.PI / 2).translate(0, 1.4, 0);
  const wing = s => slab([[4.5, 0], [-3.5, 0], [-8.6, s * 17.5], [-6.4, s * 17.5]], -0.9, -0.5), stab = s => slab([[-17, 0], [-21, 0], [-23.4, s * 6.4], [-21.7, s * 6.4]], 0.9, 1.15), eng = s => new THREE.CylinderGeometry(1.05, 0.85, 4, 12).rotateZ(-Math.PI / 2).translate(1.2, -2, s * 5.6);
  return merge([[tube, 1], [nose, 0], [tail, 0], [fin, 3], [wing(1), 0], [wing(-1), 0], [stab(1), 0], [stab(-1), 0], [eng(1), 0], [eng(-1), 0]]);
}
function chopper() {
  const body = new THREE.SphereGeometry(1.7, 16, 12).scale(1.75, 1, 1), boom = new THREE.CylinderGeometry(0.22, 0.6, 7, 8).rotateZ(Math.PI / 2).translate(-5.6, 0.5, 0), fin = slab([[-8.6, 0], [-9.4, 0], [-10, 2.4], [-9.2, 2.4]], -0.08, 0.08).rotateX(-Math.PI / 2).translate(0, 0.4, 0), mast = new THREE.CylinderGeometry(0.2, 0.3, 1, 8).translate(0, 2, 0);
  const skid = s => new THREE.CylinderGeometry(0.09, 0.09, 5.2, 6).rotateZ(Math.PI / 2).translate(0, -2.3, s * 1.3), leg = (x, s) => new THREE.CylinderGeometry(0.07, 0.07, 1.2, 5).translate(x, -1.8, s * 1.2);
  const rotor = new THREE.CircleGeometry(6.2, 40).rotateX(-Math.PI / 2).translate(0, 2.5, 0), tr = new THREE.CircleGeometry(1.1, 20).translate(-9.5, 1.6, 0.35);
  return [merge([[body, 2], [boom, 0], [fin, 3], [mast, 0], [skid(1), 0], [skid(-1), 0], [leg(1, 1), 0], [leg(1, -1), 0], [leg(-1, 1), 0], [leg(-1, -1), 0]]), merge([[rotor, 0], [tr, 1]])];
}
export const planeMesh = (U, n) => { const gear = [[10, 0], [-2.5, 2.6], [-2.5, -2.6]].map(([x, z]) => new THREE.CylinderGeometry(0.28, 0.5, 2.6, 6).translate(x, -3.1, z)); const g = merge([[plane(), 0], ...gear.map(q => [q, 0])], true); return inst(g, n, U, '', `${BODY} c+=vec3(1.,.93,.8)*.045*max(vN.y+.5,0.); gl_FragColor=vec4(applyFog(c,vWorld),1.);`); };
const inst = (g, n, U, v, f, extra = {}) => { const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: `attribute float aK; varying vec3 vWorld,vL,vN; varying float vK; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vWorld=w.xyz; vL=position; vN=normalize(mat3(instanceMatrix)*normal); vK=aK; ${v} gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `precision highp float; varying vec3 vWorld,vL,vN; varying float vK; uniform float uTime; ${FOG} void main(){ ${f} }`, side: THREE.DoubleSide, ...extra }), n); m.frustumCulled = false; return m; };
const BODY = `vec3 v=normalize(cameraPosition-vWorld), n=dot(vN,v)<0.?-vN:vN; float fr=pow(max(1.-dot(n,v),0.),2.2); vec3 c=vec3(.028,.032,.042)+vec3(1.,.62,.4)*.07*max(-n.y,0.)+uGlow*(.16*fr+.04);
  if(vK>.5&&vK<1.5&&abs(vN.y)<.55){ float w=step(abs(vL.y-.45),.24)*step(.45,fract(vL.x*.95)); c+=vec3(1.,.82,.55)*w*1.5; } if(vK>1.5&&vK<2.5){ c=mix(c,vec3(.02,.06,.08)+uGlow*fr*.7+vec3(.1,.5,.6)*.12,step(.6,vL.x)*step(-.3,vL.y)); } if(vK>2.5) c+=vec3(.1,.75,1.)*.2;`;

export class Air {
  constructor(U) {
    this.U = U; const [body, rotor] = chopper(); this.m = new THREE.Matrix4(); this.gone = new THREE.Matrix4().makeTranslation(0, -999, 0);
    this.planes = inst(plane(), NP, U, '', `${BODY} float l=length(cameraPosition-vWorld); gl_FragColor=vec4(mix(c,applyFog(c,vWorld),.7),1.);`);
    this.heli = inst(body, NH, U, '', `${BODY} gl_FragColor=vec4(mix(c,applyFog(c,vWorld),.75),1.);`);
    this.rotor = inst(rotor, NH, U, '', `vec2 p=vK>.5?vec2(vL.x+9.5,vL.y-1.6)/1.1:vL.xz/6.2; float r=length(p), a=atan(p.y,p.x)-uTime*(vK>.5?31.:19.); float b=pow(abs(cos(a*(vK>.5?1.:1.5))),14.); gl_FragColor=vec4((uGlow*.5+vec3(.1,.12,.14))*(.1+b*.55+smoothstep(.93,.99,r)*.5)*step(r,1.),1.);`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); this.rotor.renderOrder = 3;
    this.dots = dots(NP * 5 + NH * 3, U); this.beams = beamMesh(U, Array.from({ length: NP * 2 + NH }, () => ({ from: [0, -999, 0], to: [0, -998, 0], hue: 1, r: 1 })));
    this.parts = [this.planes, this.heli, this.rotor, this.dots, this.beams]; this.reset({ focus: [0, 0] });
  }
  reset(city) { this.city = city; this.strip = city.kind === 'airport' ? longestRunway(city) : null; this.arrive = true; this.list = []; this.nextP = 3; this.nextH = 14; this.live = false; this.count = 0; }
  // Real positions are squeezed: the right direction from you, but close and low
  // enough to see. An airliner at 34,000 feet would be a dot.
  async poll() {
    if (!FLIGHTS || !this.city.lat) return; try {
      const j = await (await fetch(`${FLIGHTS}?at=${this.city.lat.toFixed(3)},${this.city.lon.toFixed(3)}`)).json(), kx = 111320 * Math.cos(this.city.lat * Math.PI / 180); this.live = true;
      for (const a of j.sort((p, q) => p.ft - q.ft)) { const x = (a.lon - this.city.lon) * kx, z = (this.city.lat - a.lat) * 110574, t = (a.track - 90) * Math.PI / 180, k = 0.09, o = this.list.find(q => q.id === a.id), at = { x: this.city.focus[0] + x * k, z: this.city.focus[1] + z * k, a: t, v: a.kt * 0.5144 * k * (a.heli ? 1.6 : 1), y: a.heli ? 130 + Math.min(80, a.ft * 0.03) : 230 + Math.min(260, a.ft * 0.008) };
        if (o) Object.assign(o, { tx: at.x, tz: at.z, a: at.a, v: at.v, seen: 0 }); else if (this.list.filter(q => q.heli === a.heli).length < (a.heli ? NH : NP)) { this.list.push({ id: a.id, heli: a.heli, real: true, name: a.call, type: a.type, d: 0, seen: 0, tx: at.x, tz: at.z, ...at }); this.said?.(a.heli, x > 0 ? 0.7 : -0.7); } }
    } catch { this.live = false; }
  }
  update(dt, cam, day) {
    const T = this.U.uTime.value, F = this.city.focus;
    if (this.strip && (this.nextR = (this.nextR ?? 4) - dt) < 0) { // landings and take-offs, by turns
      this.nextR = 30 + Math.random() * 14; const { a, b, L } = this.strip; if (this.list.filter(p => !p.heli).length < NP - 1) { const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; this.list.push({ heli: false, run: this.arrive ? 'in' : 'out', a: Math.atan2(u[1], u[0]), u, o: a, L, s: this.arrive ? -1300 : 40, v: this.arrive ? 66 : 0, y: 0, d: 0, x: a[0] - u[0] * 1300, z: a[1] - u[1] * 1300 }); this.said?.(false, this.arrive ? -0.7 : 0.7); this.arrive = !this.arrive; }
    }
    if (!this.live) {
      if (!this.strip && (this.nextP -= dt) < 0) { this.nextP = 24 + Math.random() * 34; if (this.list.filter(p => !p.heli).length < 3) { const a = Math.random() * 6.283, off = (Math.random() - 0.5) * 420; this.list.push({ heli: false, a, v: 62, y: 215 + Math.random() * 120, d: 0, x: cam.x - Math.cos(a) * 900 - Math.sin(a) * off, z: cam.z - Math.sin(a) * 900 + Math.cos(a) * off }); this.said?.(false, Math.random() < 0.5 ? -0.8 : 0.8); } }
      if ((this.nextH -= dt) < 0) { this.nextH = 95 + Math.random() * 90; if (!this.list.some(p => p.heli)) { this.list.push({ heli: true, orbit: Math.random() * 6.283, way: Math.random() < 0.5 ? 1 : -1, y: 118 + Math.random() * 20, d: 0, x: 0, z: 0, a: 0, v: 24, cx: F[0], cz: F[1] }); this.said?.(true, 0); } }
    }
    for (let i = this.list.length - 1; i >= 0; i--) { const p = this.list[i]; p.d += dt;
      if (p.real) { p.seen += dt; const k = 1 - Math.exp(-dt * 0.5); p.tx += Math.cos(p.a) * p.v * dt; p.tz += Math.sin(p.a) * p.v * dt; p.x += (p.tx - p.x) * k; p.z += (p.tz - p.z) * k; if (p.seen > 40 || Math.hypot(p.x - F[0], p.z - F[1]) > 1900) this.list.splice(i, 1); }
      else if (p.heli) { p.cx += (cam.x - p.cx) * dt * 0.06; p.cz += (cam.z - p.cz) * dt * 0.06; const far = Math.max(0, 1 - p.d / 14) * 700 + Math.max(0, p.d - 62) * 40, R = 125 + far; p.orbit += p.way * dt * 24 / R; p.x = p.cx + Math.cos(p.orbit) * R; p.z = p.cz + Math.sin(p.orbit) * R; p.a = p.orbit + p.way * Math.PI / 2; if (p.d > 82) this.list.splice(i, 1); }
      else if (p.run) {
        if (p.run === 'in') { const td = 280; if (p.s > td) p.v = Math.max(9, p.v - 3.1 * dt); p.s += p.v * dt; p.y = 4.4 + Math.max(0, td - p.s) * 0.052; p.tip = p.s < td ? 0.05 : Math.max(0, 0.05 - (p.s - td) * 0.0004); if (p.v < 9.5 || p.s > p.L - 60) this.list.splice(i, 1); }
        else { p.v = Math.min(82, p.v + 3.3 * dt); p.s += p.v * dt; const up = Math.max(0, p.s - Math.min(p.L * 0.62, 1050)); p.y = 4.4 + up * up * 0.00028; p.tip = Math.min(0.2, up * 0.0012); if (p.y > 420 || p.s > p.L + 2600) this.list.splice(i, 1); }
        p.x = p.o[0] + p.u[0] * p.s; p.z = p.o[1] + p.u[1] * p.s; }
      else { p.x += Math.cos(p.a) * p.v * dt; p.z += Math.sin(p.a) * p.v * dt; if (p.d > 30) this.list.splice(i, 1); }
    }
    const A = this.dots.a, set = (j, x, y, z, c, s) => { A.position.setXYZ(j, x, y, z); A.aCol.setXYZW(j, ...c); A.aSize.setX(j, s); }, off = j => set(j, 0, -999, 0, [0, 0, 0, 0], 1); let ip = 0, ih = 0;
    for (const p of this.list) { if (!p.run && this.city.sv) { const roof = this.city.sv.tall(p.x, p.z, p.heli ? 60 : 30) + (p.heli ? 26 : 60); p.up = (p.up || 0) + (Math.max(0, roof - p.y) - (p.up || 0)) * (p.d < 0.2 ? 1 : 1 - Math.exp(-dt * 0.9)); } const Y = p.y + (p.up || 0), c = Math.cos(p.a), s = Math.sin(p.a), at = (x, y, z) => [p.x + c * x - s * z, Y + y, p.z + s * x + c * z];
      if (p.heli) { if (ih >= NH) continue; const tilt = -0.12, B = 1.35; this.m.makeRotationZ(tilt).premultiply(new THREE.Matrix4().makeRotationY(-p.a)).scale(new THREE.Vector3(B, B, B)).setPosition(p.x, Y, p.z); this.heli.setMatrixAt(ih, this.m); this.rotor.setMatrixAt(ih, this.m); const j = NP * 5 + ih * 3; set(j, ...at(0, -2, 0), [1, 0.1, 0.08, Math.sin(T * 7) > 0.75 ? 1.8 : 0.1], 5); set(j + 1, ...at(0, 0, 2.6), [0.1, 1, 0.4, 0.8], 3); set(j + 2, ...at(0, 0, -2.6), [1, 0.1, 0.1, 0.8], 3); const sw = [cam.x + Math.sin(T * 0.43) * 46, 0, cam.z + Math.cos(T * 0.31) * 52]; this.beams.put(NP * 2 + ih, at(2.6, -1.6, 0), sw, 0.95, 8, 1.7, 0); ih++; }
      else { if (ip >= NP) continue; this.m.makeRotationZ(p.tip || 0).premultiply(new THREE.Matrix4().makeRotationY(-p.a)).setPosition(p.x, Y, p.z); this.planes.setMatrixAt(ip, this.m); const j = ip * 5, bl = Math.sin(T * 5.2 + ip) > 0.82 ? 2 : 0.05; set(j, ...at(-7.6, -0.6, 17.6), [0.1, 1, 0.4, 0.9], 4); set(j + 1, ...at(-7.6, -0.6, -17.6), [1, 0.1, 0.1, 0.9], 4); set(j + 2, ...at(0, -2.4, 0), [1, 0.08, 0.06, bl], 7); set(j + 3, ...at(-23, 1.5, 0), [1, 1, 1, bl], 5); set(j + 4, ...at(9, -1.6, 0), [1, 0.96, 0.88, 0.5], 7); for (const k of [0, 1]) this.beams.put(ip * 2 + k, at(3, -1.2, k ? 2 : -2), at(150, -32, k ? 14 : -14), 0.95, 13, 0.55, 0); ip++; } }
    for (let i = ip; i < NP; i++) { this.planes.setMatrixAt(i, this.gone); for (let k = 0; k < 5; k++) off(i * 5 + k); for (const k of [0, 1]) this.beams.put(i * 2 + k, [0, -999, 0], [0, -998, 0], 1, 0.01, 0, 0); }
    for (let i = ih; i < NH; i++) { this.heli.setMatrixAt(i, this.gone); this.rotor.setMatrixAt(i, this.gone); for (let k = 0; k < 3; k++) off(NP * 5 + i * 3 + k); this.beams.put(NP * 2 + i, [0, -999, 0], [0, -998, 0], 1, 0.01, 0, 0); }
    this.planes.instanceMatrix.needsUpdate = this.heli.instanceMatrix.needsUpdate = this.rotor.instanceMatrix.needsUpdate = A.position.needsUpdate = A.aCol.needsUpdate = A.aSize.needsUpdate = true;
  }
  // The nearest thing overhead, in words.
  get label() { let b = null, d = 700; for (const p of this.list) { const q = Math.hypot(p.x - this.city.focus[0], p.z - this.city.focus[1]); if (q < d) { d = q; b = p; } } return b && (b.real ? `${b.name || (b.heli ? 'Helicopter' : 'Aircraft')}${b.type ? ' (' + b.type + ')' : ''} overhead` : ''); }
  // How loud the nearest helicopter is, and on which side.
  chop(cam) { const h = this.list.find(p => p.heli); if (!h) return 0; return Math.max(0, 1 - Math.hypot(h.x - cam.x, h.z - cam.z, h.y) / 460); }
}
