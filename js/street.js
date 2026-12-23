// Everything at street level that isn't a building: lamp posts, traffic lights,
// stop signs, street names, trees, people, and the cars that obey them all.
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from './sky.js';
import { light } from './net.js';
import { hash, dots, HUES } from './kit.js';

// Collects boxes into one mesh. Colour's fourth number is how much it glows.
class Metal {
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, c, n, k) { this.p.push(...a, ...b, ...c); this.n.push(...n, ...n, ...n); this.c.push(...k, ...k, ...k); }
  // centre, half length along f, half height, half width across
  box(x, y, z, f, l, h, w, k) {
    const r = [-f[1], f[0]], P = (i, j, q) => [x + f[0] * l * i + r[0] * w * q, y + h * j, z + f[1] * l * i + r[1] * w * q];
    for (const [n, a, b, c, d] of [[[f[0], 0, f[1]], P(1, -1, -1), P(1, -1, 1), P(1, 1, 1), P(1, 1, -1)], [[-f[0], 0, -f[1]], P(-1, -1, 1), P(-1, -1, -1), P(-1, 1, -1), P(-1, 1, 1)], [[r[0], 0, r[1]], P(1, -1, 1), P(-1, -1, 1), P(-1, 1, 1), P(1, 1, 1)], [[-r[0], 0, -r[1]], P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1)], [[0, 1, 0], P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)], [[0, -1, 0], P(-1, -1, 1), P(1, -1, 1), P(1, -1, -1), P(-1, -1, -1)]]) { this.tri(a, b, c, n, k); this.tri(a, c, d, n, k); }
  }
  octagon(x, y, z, f, r, k) { const s = [-f[1], f[0]], P = i => { const a = (i + 0.5) * Math.PI / 4; return [x + s[0] * Math.cos(a) * r, y + Math.sin(a) * r, z + s[1] * Math.cos(a) * r]; }; for (let i = 1; i < 7; i++) this.tri(P(0), P(i), P(i + 1), [f[0], 0, f[1]], k); }
  mesh(U) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.c, 4));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: 'attribute vec4 aCol; varying vec4 vC; varying vec3 vWorld,vN; void main(){ vC=aCol; vWorld=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `precision highp float; varying vec4 vC; varying vec3 vWorld,vN; ${FOG} void main(){ vec3 v=normalize(cameraPosition-vWorld); float f=pow(max(1.-abs(dot(vN,v)),0.),2.); vec3 c=vC.rgb*vC.a+uGlow*(.012+.07*f+.02*max(vN.y,0.)); c+=vec3(1.,.55,.25)*.012*smoothstep(4.5,7.,vWorld.y); gl_FragColor=vec4(applyFog(c,vWorld),1.); }` })); m.frustumCulled = false; return m;
  }
}

const DARK = [0.05, 0.055, 0.065, 0.3];
const dist = (p, f) => Math.hypot(p[0] - f[0], p[1] - f[1]);

function walk(roads, step, start, fn) {
  for (const r of roads) { let left = start; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.1) continue; const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; let d = left; for (; d < L; d += step) fn([a[0] + u[0] * d, a[1] + u[1] * d], u, r); left = d - L; } }
}

export function furniture(city, net, beacons, U, addSign, pool, venues) {
  const M = new Metal(), F = city.focus, lampAt = [], sig = [], S = city.left ? -1 : 1;
  const near = (() => { const g = new Map(); for (const j of net) { const k = Math.round(j.p[0] / 30) + ',' + Math.round(j.p[1] / 30); g.has(k) ? g.get(k).push(j) : g.set(k, [j]); } return (p, r) => { for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) for (const j of g.get((Math.round(p[0] / 30) + x) + ',' + (Math.round(p[1] / 30) + z)) || []) if (dist(p, j.p) < r) return j; return null; }; })();
  let k = 0, spots = [];
  walk(city.roads, 27, 14, (p, u, r) => { const s = k++ % 2 ? 1 : -1; if (dist(p, F) < 760 && !near(p, 11)) spots.push([p, u, r, s, dist(p, F)]); });
  spots = spots.sort((a, b) => a[4] - b[4]).slice(0, 760);
  for (const [p, u, r, s] of spots) {
    const n = [-u[1] * s, u[0] * s], e = r.w / 2 + 1.3, x = p[0] + n[0] * e, z = p[1] + n[1] * e;
    M.box(x, 0.35, z, u, 0.16, 0.35, 0.16, DARK); M.box(x, 3.9, z, u, 0.075, 3.6, 0.075, DARK);
    M.box(x - n[0] * 1.1, 7.45, z - n[1] * 1.1, n, 1.15, 0.05, 0.05, DARK); M.box(x - n[0] * 2.2, 7.42, z - n[1] * 2.2, n, 0.42, 0.07, 0.17, DARK);
    lampAt.push([x - n[0] * 2.2, 7.25, z - n[1] * 2.2]); if (lampAt.length < 420) pool(x - n[0] * 2, z - n[1] * 2, 7.5, hash(lampAt.length - 1) < 0.75 ? [0.2, 0.11, 0.045] : [0.09, 0.13, 0.16]);
  }
  const poles = net.filter(j => dist(j.p, F) < 620).sort((a, b) => dist(a.p, F) - dist(b.p, F)).slice(0, 110);
  for (const j of poles) for (const a of j.arms) {
    const f = [-a.d[0], -a.d[1]], r = [-f[1] * S, f[0] * S], half = a.w / 2, other = Math.max(...j.arms.filter(q => q.g !== a.g).map(q => q.w), 10) / 2;
    if (j.kind === 'light') {
      const px = j.p[0] + f[0] * (other + 2.4) + r[0] * (half + 1.6), pz = j.p[1] + f[1] * (other + 2.4) + r[1] * (half + 1.6), reach = half + 0.6;
      M.box(px, 3.3, pz, r, 0.13, 3.3, 0.13, DARK); M.box(px - r[0] * reach / 2, 6.45, pz - r[1] * reach / 2, r, reach / 2, 0.07, 0.07, DARK);
      for (const at of [reach - 0.5, reach - half * 0.62]) {
        const x = px - r[0] * at, z = pz - r[1] * at; M.box(x, 5.95, z, r, 0.21, 0.62, 0.13, [0.02, 0.02, 0.02, 0.3]); M.box(x + f[0] * 0.15, 5.95, z + f[1] * 0.15, r, 0.33, 0.74, 0.02, [0.02, 0.02, 0.022, 0.3]); M.box(x - f[0] * 0.14, 5.95, z - f[1] * 0.14, r, 0.3, 0.7, 0.005, [0.5, 0.34, 0.02, 0.22]); M.box(x - f[0] * 0.15, 5.95, z - f[1] * 0.15, r, 0.24, 0.64, 0.01, [0.01, 0.01, 0.01, 1]);
        for (let s = 0; s < 3; s++) sig.push([x - f[0] * 0.2, 6.36 - s * 0.41, z - f[1] * 0.2, j.off, a.g, s, -f[0], -f[1]]);
      }
      const cross = j.arms.find(q => q.g !== a.g && q.name); if (cross) addSign({ text: cross.name, x: px - r[0] * 1.9, y: 6.82, z: pz - r[1] * 1.9, face: [-f[0], -f[1]], h: 0.5, max: 3.4, color: [0.45, 1, 0.72], glow: 0.62, plain: true });
    } else if (j.kind === 'stop' || (j.kind === 'side' && a.g)) {
      const x = j.p[0] - f[0] * (other + 2.2) + r[0] * (half + 1.1), z = j.p[1] - f[1] * (other + 2.2) + r[1] * (half + 1.1), b = [-f[0], -f[1]];
      M.box(x, 1.4, z, r, 0.04, 1.4, 0.04, DARK); M.octagon(x + b[0] * 0.06, 2.55, z + b[1] * 0.06, b, 0.47, [0.9, 0.9, 0.9, 0.45]); M.octagon(x + b[0] * 0.08, 2.55, z + b[1] * 0.08, b, 0.42, [1, 0.03, 0.06, 0.6]);
      addSign({ text: 'STOP', x: x + b[0] * 0.11, y: 2.55, z: z + b[1] * 0.11, face: b, h: 0.36, max: 0.72, color: [1, 1, 1], glow: 0.8, plain: true });
    }
  }
  // String lights: over the street between bars, and along each front.
  const bulbs = [], hung = []; for (const v of venues) { const [nx, nz] = v.n, t = [-nz, nx], side = v.bar ? 7 : 4; for (let i = 0; i <= side * 2; i++) { const a = i - side; bulbs.push([v.p[0] + nx * 0.5 + t[0] * a * 0.62, 3.55 - 0.22 * Math.abs(Math.sin(a * 0.9)), v.p[1] + nz * 0.5 + t[1] * a * 0.62]); }
    if (!v.bar || hung.some(h => dist(h, v.p) < 13)) continue; hung.push(v.p); const across = 24; for (let i = 1; i < 26; i++) { const k = i / 26, a = (k - 0.5) * 6; bulbs.push([v.p[0] + nx * across * k + t[0] * a, 8.3 - 1.7 * 4 * k * (1 - k), v.p[1] + nz * across * k + t[1] * a]); } }
  const n = lampAt.length, w = beacons.length / 3, p = dots(n + w + bulbs.length, U); bulbs.forEach((q, i) => { const j = n + w + i; p.a.position.setXYZ(j, ...q); p.a.aCol.setXYZW(j, 1, 0.66, 0.32, 0.85); p.a.aSize.setX(j, 0.62); });
  lampAt.forEach((q, i) => { p.a.position.setXYZ(i, ...q); hash(i) < 0.75 ? p.a.aCol.setXYZW(i, 1, 0.56, 0.22, 0.95) : p.a.aCol.setXYZW(i, 0.6, 0.85, 1, 0.9); p.a.aSize.setX(i, 2.6); });
  for (let i = 0; i < beacons.length / 3; i++) { p.a.position.setXYZ(n + i, beacons[i * 3], beacons[i * 3 + 1], beacons[i * 3 + 2]); p.a.aCol.setXYZW(n + i, 1, 0.08, 0.06, -1); p.a.aSize.setX(n + i, 5); }
  return [M.mesh(U), p, signals(sig, U)];
}

function signals(list, U) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(s => s.slice(0, 3)), 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(list.flatMap(s => s.slice(3, 6)), 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(list.flatMap(s => s.slice(6, 8)), 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    // Same timing as light() in net.js.
    vertexShader: `attribute vec3 aS; attribute vec2 aD; uniform float uTime,uPx,uFog; varying vec3 vC; void main(){ float k=mod(uTime+aS.x+aS.y*12.,24.), on=k<8.6?2.:k<11.?1.:0.; vec3 to=cameraPosition-position; float face=dot(normalize(to.xz),aD), lit=1.-step(.5,abs(on-aS.z));
      vC=(aS.z<.5?vec3(1.,.05,.04):aS.z<1.5?vec3(1.,.55,.05):vec3(.08,1.,.5))*mix(.025,1.,lit)*smoothstep(-.05,.25,face)*exp(-length(to)*uFog*.6); vec4 p=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=clamp(mix(.5,1.5,lit)*uPx/-p.z,1.,uPx*.06); }`,
    fragmentShader: 'precision highp float; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*(smoothstep(.36,.2,r)*2.4+pow(max(0.,1.-r),2.4)*.45),1.); }' })); m.frustumCulled = false; m.renderOrder = 3; return m;
}

// People. Each is a flat cut-out drawn in the shader: walking, waiting outside
// a bar, and under an umbrella when it rains.
export function people(city, venues, U) {
  const A = [], B = [], C = [], T = [], who = [], F = city.focus, put = (x, z, dx, dz, len, v, hue) => { const s = hash(A.length + 3); A.push(x, z, dx, dz); B.push(len, v, hash(A.length * 1.7) * 60, s); C.push(...hue); T.push(s); };
  for (const v of venues) if (A.length < 1200 && dist(v.at, F) < 650) { const n = v.bar ? 11 + Math.floor(hash(v.at[0]) * 8) : 5 + Math.floor(hash(v.at[1]) * 4), t = [-v.n[1], v.n[0]]; for (let i = 0; i < n; i++) { who.push([T.length, v, (i + 0.5) / n]); const a = (hash(i * 3 + v.at[0]) - 0.5) * 13, o = 1 + hash(i * 5 + v.at[1]) * 2.6; put(v.p[0] + t[0] * a + v.n[0] * o, v.p[1] + t[1] * a + v.n[1] * o, 0, 0, 0, 0, v.hue); } }
  const w = []; walk(city.roads, 31, 6, (p, u, r) => { const d = dist(p, F); if (d < 480 && r.w < 21) w.push([p, u, r, d + hash(p[0] + p[1]) * 200]); });
  w.sort((a, b) => a[3] - b[3]).slice(0, 230).forEach(([p, u, r], i) => { const s = i % 2 ? 1 : -1, o = (r.w / 2 + 2.1 + hash(i * 7) * 1.7) * s; put(p[0] - u[1] * o, p[1] + u[0] * o, u[0], u[1], 26, (hash(i * 9) < 0.5 ? -1 : 1) * (0.9 + hash(i * 4) * 0.7), HUES[i % 5]); });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(C), 3)); g.instanceCount = A.length / 4; const iT = new THREE.InstancedBufferAttribute(new Float32Array(T), 1); g.setAttribute('iT', iT);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 iA,iB; attribute vec3 iC; attribute float iT; uniform float uTime,uCrowd; varying vec2 vQ; varying vec3 vWorld,vC; varying vec3 vS; void main(){ float s=iB.w, k=iB.y*uTime+iB.z, L=max(iB.x,.01), t=abs(mod(k,2.*L)-L); vec2 c=iA.xy+iA.zw*t*step(.1,iB.x); vec2 to=normalize(cameraPosition.xz-c), r=vec2(-to.y,to.x);
      float on=step(iT,uCrowd); vQ=vec2(position.x*1.05,position.y*2.55); vC=iC; vS=vec3(s,abs(iB.y),iB.z); vec3 w=vec3(c.x+r.x*vQ.x,vQ.y*on,c.y+r.y*vQ.x); vWorld=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `precision highp float; varying vec2 vQ; varying vec3 vWorld,vC; varying vec3 vS; uniform float uTime,uRain,uSnow; ${FOG}
      float cap(vec2 p,vec2 a,vec2 b,float r){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r; }
      void main(){ vec2 p=vQ; float s=vS.x*37., go=step(.1,vS.y), w=sin(uTime*(5.+vS.y)+vS.z*7.)*go, h=.93+.14*fract(s); p/=h; p.x+=sin(uTime*.7+s)*.02*(1.-go); p.y-=abs(w)*.02;
        float d=length((p-vec2(0.,1.62))*vec2(1.12,1.))-.115; d=min(d,cap(p,vec2(0.,1.36),vec2(0.,.98),.17+.03*fract(s*3.))); d=min(d,cap(p,vec2(-.06,.9),vec2(-.07-w*.2,.05),.075)); d=min(d,cap(p,vec2(.06,.9),vec2(.07+w*.2,.05),.075)); d=min(d,cap(p,vec2(-.19,1.38),vec2(-.23+w*.12,.92),.05)); d=min(d,cap(p,vec2(.19,1.38),vec2(.23-w*.12,.92),.05));
        float coat=step(.5,fract(s*1.7)); d=min(d,mix(1.,max(abs(p.x)-.2-(1.1-p.y)*.09,abs(p.y-.92)-.3),coat));
        float um=step(fract(s*2.3),.62)*step(.3,uRain+uSnow*.6); vec2 q=p-vec2(.08,1.78); float dome=max(length(q*vec2(1.,1.35))-.66,-q.y), rib=um*step(dome,0.), stick=um*step(max(abs(p.x-.1)-.012,abs(p.y-1.75)-.5),0.);
        if(d>0.&&rib+stick<.5) discard; float dist=length(cameraPosition-vWorld), cl=fract(s*4.7); vec3 cloth=cl<.4?vec3(.03,.032,.04):cl<.6?vec3(.07,.03,.03):cl<.8?vec3(.03,.045,.06):vec3(.09,.075,.055); cloth=mix(cloth*.7,cloth,step(.95,p.y)); vec3 c=mix(cloth,vec3(.16,.1,.07)*(.4+fract(s*2.9)),step(1.52,p.y)); c*=.6+.7*smoothstep(-.2,.2,p.x*sign(fract(s*1.3)-.5)); c+=vC*.05*smoothstep(2.,0.,p.y);
        float rim=smoothstep(-.045,0.,d)*exp(-dist/45.); c+=vC*rim*.26+uGlow*rim*.1;
        if(rib>.5){ float e=smoothstep(-.09,0.,dome), seg=abs(sin(atan(q.y,q.x)*6.)); c=vC*(.05+.62*e+.06*seg)+vec3(.02); }
        float ph=step(length(p-vec2(-.13,1.22)),.05)*step(.7,fract(s*5.1))*(1.-go); c+=vec3(.6,.85,1.)*ph*.9;
        gl_FragColor=vec4(applyFog(c,vWorld),1.); }` })); m.frustumCulled = false;
  // Show as many people outside each door as it's busy right now.
  m.fill = level => { for (const [i, v, rank] of who) iT.array[i] = rank < level(v) ? -1 : 9; iT.needsUpdate = true; }; return m;
}

// Parked cars on both sides, with gaps.
export function parked(city, net, U) {
  const at = [], F = city.focus, M = new THREE.Matrix4(); let k = 0;
  walk(city.roads, 6.4, 3, (p, u, r) => { for (const s of [-1, 1]) { k++; if (r.w < 10 || r.w > 17 || at.length > 520 || hash(k * 3) > (r.quiet ? 0.34 : 0.52) || dist(p, F) > 400 || net.some(j => Math.abs(j.p[0] - p[0]) < 17 && Math.abs(j.p[1] - p[1]) < 17)) continue; const o = (r.w / 2 - 0.85) * s, d = s * (city.left ? -1 : 1); at.push([p[0] - u[1] * o, p[1] + u[0] * o, u[0] * d, u[1] * d]); } });
  if (!at.length) return null; const m = new THREE.InstancedMesh(carShape(), carSkin(U, false), at.length); at.forEach(([x, z, dx, dz], i) => { M.set(dx, 0, -dz, x, 0, 1, 0, 0.5, dz, 0, dx, z, 0, 0, 0, 1); m.setMatrixAt(i, M); }); m.frustumCulled = false; return m;
}

// Trees for the squares and quiet streets, with a few string lights left up.
export function trees(city, blocked, U) {
  const at = [], F = city.focus; const put = (x, z, s) => { if (at.length < 420 && dist([x, z], F) < 620 && !blocked([x, z])) at.push([x, z, s]); };
  for (const p of city.parks) { const xs = p.map(q => q[0]), zs = p.map(q => q[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), d = Math.max(...zs), n = Math.min(70, (b - a) * (d - c) / 210); for (let i = 0; i < n; i++) { const q = [a + hash(i * 3 + a) * (b - a), c + hash(i * 5 + c) * (d - c)]; if (within(q, p)) put(...q, 0.8 + hash(i * 7) * 0.7); } }
  let k = 0; walk(city.roads.filter(r => r.quiet), 17, 9, (p, u, r) => { const s = k++ % 2 ? 1 : -1, o = r.w / 2 + 4.2 + hash(k) * 2; if (hash(k * 3) < 0.7) put(p[0] - u[1] * o * s, p[1] + u[0] * o * s, 0.65 + hash(k * 5) * 0.6); });
  if (!at.length) return null; const P = [], N = [], K = [], add = (g, dx, dy, dz, k) => { const q = g.index ? g.toNonIndexed() : g, v = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < v.count; i++) { P.push(v.getX(i) + dx, v.getY(i) + dy, v.getZ(i) + dz); N.push(n.getX(i), n.getY(i), n.getZ(i)); K.push(k); } };
  add(new THREE.CylinderGeometry(0.16, 0.3, 4.6, 5), 0, 2.3, 0, 0); for (const [x, y, z, r] of [[0, 6.6, 0, 2.6], [1.7, 5.4, 0.6, 1.9], [-1.5, 5.6, 1, 2], [0.2, 5.3, -1.8, 1.9]]) add(new THREE.IcosahedronGeometry(r, 1), x, y, z, 1);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(at.flat()), 3)); g.instanceCount = at.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: `attribute float aK; attribute vec3 iA; uniform float uTime,uWind; varying vec3 vWorld,vN,vL; varying float vK,vS; void main(){ float s=fract(iA.x*.137+iA.y*.071), a=s*6.283; mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a)); vec3 p=position*iA.z; p.xz=R*p.xz; p.xz+=sin(uTime*1.3+s*20.+p.y*.4)*.02*uWind*aK; vN=normal; vN.xz=R*vN.xz; vL=position; vK=aK; vS=s; vWorld=p+vec3(iA.x,0.,iA.y); gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.); }`,
    fragmentShader: `precision highp float; varying vec3 vWorld,vN,vL; varying float vK,vS; uniform float uTime,uSnow; ${FOG} float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){ vec3 v=normalize(cameraPosition-vWorld), q=vL*2.6; float leaf=h3(floor(vL*5.)); if(vK>.5&&leaf<.2) discard; float f=pow(max(1.-abs(dot(vN,v)),0.),2.); vec3 c=mix(vec3(.02,.014,.01),mix(vec3(.008,.022,.016),vec3(.02,.03,.014),leaf),vK)*(.5+leaf); c+=uGlow*(.05*f+.03*max(vN.y,0.))*(.4+leaf)+vec3(1.,.6,.3)*.035*smoothstep(3.,-2.,vWorld.y-5.)*leaf; c=mix(c,vec3(.2,.23,.29),uSnow*.7*max(vN.y,0.)*vK);
        vec3 id=floor(q), o=fract(q)-.5; float b=step(.86,h3(id+3.))*step(vS,.4)*vK; c+=mix(vec3(1.,.66,.3),vec3(.3,.9,1.),step(.75,h3(id+8.)))*b*smoothstep(.3,.05,length(o))*(.6+.6*sin(uTime*1.6+h3(id)*20.)); gl_FragColor=vec4(applyFog(c,vWorld),1.); }` })); m.frustumCulled = false; return m;
}
const within = (q, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > q[1]) !== (p[j][1] > q[1]) && q[0] < (p[j][0] - p[i][0]) * (q[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

// A small sedan: shaped sides, a narrower cabin, four wheels. +x is forward.
function carShape() {
  const P = [], N = [], K = [], tri = (a, b, c, k) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; for (const v of [a, b, c]) { P.push(...v); N.push(...n.map(q => q / l)); K.push(k); } };
  const loft = (prof, z0, z1, k) => { for (let i = 0; i < prof.length; i++) { const [x, y, q] = prof[i], [X, Y, Q] = prof[(i + 1) % prof.length], w = q ? z1 : z0, W = Q ? z1 : z0; tri([x, y, -w], [x, y, w], [X, Y, W], k); tri([x, y, -w], [X, Y, W], [X, Y, -W], k); if (i > 1) { const [a, b, c] = prof[0], [d, e, f] = prof[i - 1], A = c ? z1 : z0, D = f ? z1 : z0; tri([a, b, A], [d, e, D], [x, y, w], k); tri([a, b, -A], [x, y, -w], [d, e, -D], k); } } };
  loft([[-2.15, -0.22], [2.15, -0.22], [2.2, 0.08], [2.05, 0.3], [0.95, 0.42], [-1.55, 0.44], [-2.18, 0.36], [-2.2, 0.05]], 0.9, 0.9, 0); loft([[1.0, 0.42, 0], [0.25, 0.9, 1], [-1.0, 0.92, 1], [-1.75, 0.44, 0]], 0.86, 0.66, 1); loft([[0.22, 0.91, 1], [0.1, 0.95, 1], [-0.9, 0.96, 1], [-1.02, 0.92, 1]], 0.86, 0.66, 0);
  for (const x of [-1.35, 1.35]) for (const z of [-0.8, 0.8]) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI / 4, o = z > 0 ? 0.13 : -0.13, p = [x + Math.cos(a) * 0.32, -0.16 + Math.sin(a) * 0.32], q = [x + Math.cos(b) * 0.32, -0.16 + Math.sin(b) * 0.32]; tri([x, -0.16, z + o], [...p, z + o], [...q, z + o], 2); tri([...p, z - o], [...q, z - o], [...q, z + o], 2); tri([...p, z - o], [...q, z + o], [...p, z + o], 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); return g;
}

const carSkin = (U, on) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'attribute float aK; varying vec3 vWorld,vL,vN; flat varying float vId; varying float vK; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vWorld=w.xyz; vL=position; vK=aK; vN=mat3(instanceMatrix)*normal; vId=float(gl_InstanceID); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `precision highp float; varying vec3 vWorld,vL,vN; flat varying float vId; varying float vK; ${FOG} void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vWorld); n=dot(n,v)<0.?-n:n; float f=pow(max(1.-dot(n,v),0.),3.), glass=step(.5,vK)*step(vK,1.5), wheel=step(1.5,vK);
        float q=fract(vId*.37); vec3 paint=q<.45?vec3(.012,.014,.018):q<.65?vec3(.05,.052,.056):q<.8?vec3(.06,.008,.012):vec3(.008,.02,.04); vec3 c=paint*(1.-glass)+uGlow*(.016*max(n.y,0.)+.09*f*(1.-wheel)+.03*glass*max(n.y,0.))+vec3(1.,.62,.34)*.008*max(n.y,0.); c*=1.-wheel*.8; float bar=step(.1,vL.y)*step(vL.y,.24)*(1.-wheel), fly=1.-step(.5,mod(vId+1.,7.));
        ${on ? '' : 'bar*=.06; fly=0.;'} c+=vec3(1.4,.06,.05)*bar*step(vL.x,-2.1)*step(.35,abs(vL.z))+vec3(1.3,1.2,1.05)*bar*step(2.05,vL.x)*step(.45,abs(vL.z)); c+=fly*vec3(.1,.8,1.)*step(vL.y,-.1)*(.5+.8*step(.6,abs(vL.z))); gl_FragColor=vec4(applyFog(c,vWorld),1.); }` });

// Cars keep right (or left), queue behind each other, wait at red lights and
// pause at stop signs. One in seven has better things to do and flies.
export class Traffic {
  constructor(city, net, U) {
    this.U = U; this.S = city.left ? -1 : 1; const F = city.focus;
    this.routes = city.roads.map(r => {
      const seg = []; let L = 0;
      for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) continue; seg.push({ a, ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l, l, at: L }); L += l; }
      const mid = r.pts[r.pts.length >> 1]; return { seg, L, w: r.w, stops: [], keep: Math.min(...r.pts.map(p => dist(p, F)), dist(mid, F)) < 700 };
    }).filter(r => r.L > 60 && r.keep);
    for (const r of this.routes) for (const j of net) {
      if (!j.kind) continue; let best = null, bd = 13; for (const s of r.seg) { const t = Math.max(0, Math.min(s.l, (j.p[0] - s.a[0]) * s.ux + (j.p[1] - s.a[1]) * s.uz)), d = Math.hypot(s.a[0] + s.ux * t - j.p[0], s.a[1] + s.uz * t - j.p[1]); if (d < bd) { bd = d; best = { d: s.at + t, u: [s.ux, s.uz] }; } }
      if (!best) continue; const arm = j.arms.slice().sort((a, b) => Math.abs(b.d[0] * best.u[0] + b.d[1] * best.u[1]) - Math.abs(a.d[0] * best.u[0] + a.d[1] * best.u[1]))[0]; if (j.kind === 'side' && !arm.g) continue;
      r.stops.push({ d: best.d, back: Math.max(6, ...j.arms.filter(q => q.g !== arm.g).map(q => q.w / 2)) + 3.6, off: j.off, g: arm.g, lit: j.kind === 'light' });
    }
    for (const r of this.routes) r.stops.sort((a, b) => a.d - b.d);
    const total = this.routes.reduce((s, r) => s + r.L * r.w, 0), len = this.routes.reduce((s, r) => s + r.L, 0); this.cars = []; this.max = this.routes.length ? Math.min(330, Math.round(len / 34)) : 0;
    for (let i = 0; i < this.max; i++) {
      let t = hash(i * 3 + 1) * total, r = this.routes[0]; for (const q of this.routes) { if ((t -= q.L * q.w) <= 0) { r = q; break; } } const fly = i % 7 === 6;
      this.cars.push({ r, s: hash(i * 7) * r.L, dir: hash(i * 11) < 0.5 ? 1 : -1, v: (fly ? 22 : 9) * (0.7 + hash(i * 13) * 0.6), now: 6, y: fly ? 46 + Math.floor(hash(i * 19) * 3) * 13 + hash(i * 23) * 7 : 0.5, lane: hash(i * 29) * 4, fly, wait: 0, past: null });
    }
    this.lanes = new Map(); for (const c of this.cars) if (!c.fly) { const k = this.routes.indexOf(c.r) + (c.dir > 0 ? '+' : '-'); this.lanes.has(k) ? this.lanes.get(k).push(c) : this.lanes.set(k, [c]); }
    this.dots = dots(this.max * 2, U); this.on = new Set();
    this.body = new THREE.InstancedMesh(carShape(), carSkin(U, true), Math.max(1, this.max)); this.body.frustumCulled = false; this.m = new THREE.Matrix4();
  }
  drive(dt, n) {
    const T = this.U.uTime.value;
    for (const lane of this.lanes.values()) {
      const L = lane[0].r.L, go = lane.filter(c => c.i < n).sort((a, b) => a.s - b.s);
      go.forEach((c, i) => {
        let want = c.v; if (go.length > 1) { const a = go[(i + 1) % go.length], gap = (i + 1 < go.length ? a.s : a.s + L) - c.s - 6.6; want = Math.min(want, Math.max(0, gap)); }
        for (const q of c.r.stops) { const at = (c.dir > 0 ? q.d : L - q.d) - q.back, D = at - c.s; if (D < -1 || D > 34) continue;
          if (q.lit) { const k = light(T, q.off, q.g); if (k === 0 || (k === 1 && D > 9)) want = Math.min(want, Math.max(0, D - 0.4) * 0.75); } else if (c.past !== q) { want = Math.min(want, Math.max(0.35, D * 0.7)); if (D < 1.2) { want = 0; if ((c.wait += dt) > 1.2) { c.past = q; c.wait = 0; } } } }
        c.now += Math.max(-14 * dt, Math.min(4 * dt, want - c.now)); c.s += Math.max(0, c.now) * dt; if (c.s > L) { c.s -= L; c.past = null; }
      });
    }
  }
  update(dt, level) {
    const n = Math.round(this.max * level), { position, aDir, aSize, aCol } = this.dots.a; if (!this.cars.length) return; if (this.cars[0].i === undefined) this.cars.forEach((c, i) => { c.i = i; });
    this.drive(dt, n);
    this.cars.forEach((c, i) => {
      if (c.fly) { c.s += c.v * dt; if (c.s > c.r.L) c.s -= c.r.L; } const d = c.dir > 0 ? c.s : c.r.L - c.s;
      const s = c.r.seg.find(q => d <= q.at + q.l) || c.r.seg[c.r.seg.length - 1], t = d - s.at, side = (c.fly ? 5.5 + c.lane : c.r.w * 0.24) * this.S, dx = s.ux * c.dir, dz = s.uz * c.dir, x = s.a[0] + s.ux * t - dz * side, z = s.a[1] + s.uz * t + dx * side, on = i < n;
      for (let k = 0; k < 2; k++) { const o = (k ? 1 : -1) * 0.72, j = i * 2 + k; position.setXYZ(j, x - dz * o, on ? c.y + 0.2 : -50, z + dx * o); aDir.setXYZ(j, dx, 0, dz); aSize.setX(j, c.fly ? 1.7 : 1.25); aCol.setXYZW(j, 1, 1, 1, 1); }
      this.m.set(dx, 0, -dz, x, 0, 1, 0, on ? c.y : -50, dz, 0, dx, z, 0, 0, 0, 1); this.body.setMatrixAt(i, this.m);
    });
    position.needsUpdate = aDir.needsUpdate = aSize.needsUpdate = aCol.needsUpdate = this.body.instanceMatrix.needsUpdate = true;
  }
}
