// Everything at street level that isn't a building: lamp posts, traffic lights,
// stop signs, street names, trees, people, and the cars that obey them all.
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from './sky.js';
import { light } from './net.js';
import { roomAt, touch } from './survey.js';
import { hash, dots, HUES } from './kit.js';

// Collects boxes into one mesh. Colour's fourth number is how much it glows.
export class Metal {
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

export function furniture(city, net, beacons, U, addSign, pool, venues, sv) {
  const posts = [], M = new Metal(), F = city.focus, lampAt = [], sig = [], S = city.left ? -1 : 1;
  const near = (() => { const g = new Map(); for (const j of net) { const k = Math.round(j.p[0] / 30) + ',' + Math.round(j.p[1] / 30); g.has(k) ? g.get(k).push(j) : g.set(k, [j]); } return (p, r) => { for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) for (const j of g.get((Math.round(p[0] / 30) + x) + ',' + (Math.round(p[1] / 30) + z)) || []) if (dist(p, j.p) < r) return j; return null; }; })();
  let k = 0, spots = [];
  walk(city.roads, 27, 14, (p, u, r) => { const s = k++ % 2 ? 1 : -1; if (dist(p, F) < 760 && !near(p, 11)) spots.push([p, u, r, s, dist(p, F)]); });
  spots = spots.sort((a, b) => a[4] - b[4]).slice(0, 760);
  for (const [p, u, r, s] of spots) {
    const n = [-u[1] * s, u[0] * s], e = r.w / 2 + (r.median === -s || r.median === s ? 0.9 : 1.3), x = p[0] + n[0] * e, z = p[1] + n[1] * e; if (r.median === s || r.lvl || sv.hit(x, z, 0.4) || sv.road(x, z, 0)) continue;
    posts.push([x, z]); M.box(x, 0.35, z, u, 0.16, 0.35, 0.16, DARK); M.box(x, 3.9, z, u, 0.075, 3.6, 0.075, DARK);
    M.box(x - n[0] * 1.1, 7.45, z - n[1] * 1.1, n, 1.15, 0.05, 0.05, DARK); M.box(x - n[0] * 2.2, 7.42, z - n[1] * 2.2, n, 0.42, 0.07, 0.17, DARK);
    lampAt.push([x - n[0] * 2.2, 7.25, z - n[1] * 2.2]); if (lampAt.length < 420) pool(x - n[0] * 2, z - n[1] * 2, 7.5, hash(lampAt.length - 1) < 0.75 ? [0.075, 0.043, 0.018] : [0.035, 0.05, 0.062]);
  }
  const poles = net.filter(j => dist(j.p, F) < 620).sort((a, b) => dist(a.p, F) - dist(b.p, F)).slice(0, 110);
  for (const j of poles) for (const a of j.arms) {
    if (a.out || a.inner) continue;
    const f = [-a.d[0], -a.d[1]], r = [-f[1] * S, f[0] * S], half = a.w / 2, other = Math.max(...j.arms.filter(q => q.g !== a.g).map(q => q.w), 10) / 2;
    if (j.kind === 'light') {
      const px = j.p[0] + f[0] * (other + 2.4) + r[0] * (half + 1.6), pz = j.p[1] + f[1] * (other + 2.4) + r[1] * (half + 1.6), reach = half + 0.6; if (sv.hit(px, pz, 0.3) || sv.road(px, pz, 0.2)) continue;
      posts.push([px, pz]); M.box(px, 3.3, pz, r, 0.13, 3.3, 0.13, DARK); M.box(px - r[0] * reach / 2, 6.45, pz - r[1] * reach / 2, r, reach / 2, 0.07, 0.07, DARK);
      for (const at of [reach - 0.5, reach - half * 0.62]) {
        const x = px - r[0] * at, z = pz - r[1] * at; for (let s = 0; s < 3; s++) { const y = 6.36 - s * 0.41; M.box(x + f[0] * 0.06, y, z + f[1] * 0.06, r, 0.18, 0.19, 0.15, [0.3, 0.2, 0.02, 0.1]); M.box(x - f[0] * 0.27, y + 0.16, z - f[1] * 0.27, r, 0.16, 0.012, 0.13, [0.02, 0.02, 0.02, 0.3]); } M.box(x - f[0] * 0.14, 5.95, z - f[1] * 0.14, r, 0.27, 0.68, 0.005, [0.5, 0.34, 0.02, 0.22]); M.box(x - f[0] * 0.15, 5.95, z - f[1] * 0.15, r, 0.23, 0.64, 0.01, [0.01, 0.01, 0.01, 1]);
        for (let s = 0; s < 3; s++) sig.push([x - f[0] * 0.2, 6.36 - s * 0.41, z - f[1] * 0.2, j.off, a.g, s, -f[0], -f[1]]);
      }
      const cross = j.arms.find(q => q.g !== a.g && q.name); if (cross) addSign({ text: cross.name, x: px - r[0] * 1.9, y: 6.82, z: pz - r[1] * 1.9, face: [-f[0], -f[1]], h: 0.5, max: 3.4, color: [0.45, 1, 0.72], glow: 0.62, plain: true });
    } else if (j.kind === 'stop' || (j.kind === 'side' && a.g)) {
      const x = j.p[0] - f[0] * (other + 2.2) + r[0] * (half + 1.1), z = j.p[1] - f[1] * (other + 2.2) + r[1] * (half + 1.1), b = [-f[0], -f[1]]; if (sv.hit(x, z, 0.3) || sv.road(x, z, 0.2)) continue;
      posts.push([x, z]); M.box(x, 1.4, z, r, 0.04, 1.4, 0.04, DARK); M.octagon(x + b[0] * 0.06, 2.55, z + b[1] * 0.06, b, 0.47, [0.9, 0.9, 0.9, 0.45]); M.octagon(x + b[0] * 0.08, 2.55, z + b[1] * 0.08, b, 0.42, [1, 0.03, 0.06, 0.6]);
      addSign({ text: 'STOP', x: x + b[0] * 0.11, y: 2.55, z: z + b[1] * 0.11, face: b, h: 0.36, max: 0.72, color: [1, 1, 1], glow: 0.8, plain: true });
    }
  }
  // String lights: over the street between bars, and along each front.
  const bulbs = [], hung = []; for (const v of venues) { const [nx, nz] = v.n, t = [-nz, nx], side = v.bar ? 7 : 4; for (let i = 0; i <= side * 2; i++) { const a = i - side; bulbs.push([v.p[0] + nx * 0.5 + t[0] * a * 0.62, 3.55 - 0.22 * Math.abs(Math.sin(a * 0.9)), v.p[1] + nz * 0.5 + t[1] * a * 0.62]); }
    if (!v.bar || hung.some(h => dist(h, v.p) < 13)) continue; hung.push(v.p); const across = 24; for (let i = 1; i < 26; i++) { const k = i / 26, a = (k - 0.5) * 6; bulbs.push([v.p[0] + nx * across * k + t[0] * a, 8.3 - 1.7 * 4 * k * (1 - k), v.p[1] + nz * across * k + t[1] * a]); } }
  const n = lampAt.length, w = beacons.length / 3, p = dots(n + w + bulbs.length, U); bulbs.forEach((q, i) => { const j = n + w + i; p.a.position.setXYZ(j, ...q); p.a.aCol.setXYZW(j, 1, 0.66, 0.32, 0.85); p.a.aSize.setX(j, 0.62); });
  lampAt.forEach((q, i) => { p.a.position.setXYZ(i, ...q); hash(i) < 0.75 ? p.a.aCol.setXYZW(i, 1, 0.56, 0.22, 0.95) : p.a.aCol.setXYZW(i, 0.6, 0.85, 1, 0.9); p.a.aSize.setX(i, 2.6); });
  for (let i = 0; i < beacons.length / 3; i++) { p.a.position.setXYZ(n + i, beacons[i * 3], beacons[i * 3 + 1], beacons[i * 3 + 2]); p.a.aCol.setXYZW(n + i, 1, 0.08, 0.06, -1); p.a.aSize.setX(n + i, 5); }
  const all = [M.mesh(U), p, signals(sig, U)]; all.posts = posts; return all;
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
export function people(city, venues, U, sv) {
  const A = [], B = [], C = [], T = [], who = [], F = city.focus, put = (x, z, dx, dz, len, v, hue) => { const s = hash(A.length + 3); A.push(x, z, dx, dz); B.push(len, v, hash(A.length * 1.7) * 60, s); C.push(...hue); T.push(s); };
  for (const v of venues) if (A.length < 1200 && dist(v.at, F) < 650) { const n = v.bar ? 11 + Math.floor(hash(v.at[0]) * 8) : 5 + Math.floor(hash(v.at[1]) * 4), t = [-v.n[1], v.n[0]]; for (let i = 0; i < n; i++) { who.push([T.length, v, (i + 0.5) / n]); const a = (hash(i * 3 + v.at[0]) - 0.5) * 13, o = 1 + hash(i * 5 + v.at[1]) * 2.6; put(v.p[0] + t[0] * a + v.n[0] * o, v.p[1] + t[1] * a + v.n[1] * o, 0, 0, 0, 0, v.hue); } }
  const w = []; walk(city.roads, 31, 6, (p, u, r) => { const d = dist(p, F); if (d < 480 && r.w < 21) w.push([p, u, r, d + hash(p[0] + p[1]) * 200]); });
  w.sort((a, b) => a[3] - b[3]).slice(0, 230).forEach(([p, u, r], i) => { const s = i % 2 ? 1 : -1, o = (r.w / 2 + (r.quiet ? 0.6 : city.simplified ? 2 : 1.2) + hash(i * 7) * (r.quiet ? 0.8 : 1.6)) * s, q = [p[0] - u[1] * o, p[1] + u[0] * o]; if (r.median === s || r.lvl || [0, 9, 18, 26].some(d => sv.hit(q[0] + u[0] * d, q[1] + u[1] * d, 0.3) || sv.road(q[0] + u[0] * d, q[1] + u[1] * d, 0.2))) return; put(q[0], q[1], u[0], u[1], 26, (hash(i * 9) < 0.5 ? -1 : 1) * (0.9 + hash(i * 4) * 0.7), HUES[i % 5]); });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(C), 3)); g.instanceCount = A.length / 4; const iT = new THREE.InstancedBufferAttribute(new Float32Array(T), 1); g.setAttribute('iT', iT);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 iA,iB; attribute vec3 iC; attribute float iT; uniform float uTime,uCrowd; varying vec2 vQ; varying vec3 vWorld,vC; varying vec3 vS; void main(){ float s=iB.w, k=iB.y*uTime+iB.z, L=max(iB.x,.01), t=abs(mod(k,2.*L)-L); vec2 c=iA.xy+iA.zw*t*step(.1,iB.x); vec2 to=normalize(cameraPosition.xz-c), r=vec2(-to.y,to.x);
      float on=step(iT,uCrowd); vQ=vec2(position.x*1.05,position.y*2.55); vC=iC; vS=vec3(s,abs(iB.y),iB.z); vec3 w=vec3(c.x+r.x*vQ.x,.14+vQ.y*on,c.y+r.y*vQ.x); vWorld=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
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
export function parked(city, net, U, look, sv) {
  const at = [], F = city.focus, M = new THREE.Matrix4(); let k = 0;
  const fits = (x, z, dx, dz, r) => !sv.car(x, z, dx, dz, 2.9, 1.05, 0.2) && ![-2.9, 0, 2.9].some(l => sv.road(x + dx * l, z + dz * l, -1, r)) && !at.some(a => Math.abs(a[0] - x) < 6.6 && Math.abs(a[1] - z) < 6.6 && touch([x, z, dx, dz], a));
  walk(city.roads, 7.1, 3, (p, u, r) => { for (const s of [-1, 1]) { k++; if ((!r.quiet && !r.park) || r.ring || r.w < 8 || r.median || r.lvl || at.length > 400 || hash(k * 3) > (r.quiet ? 0.34 : 0.52) || dist(p, F) > 340 || net.some(j => Math.hypot(j.p[0] - p[0], j.p[1] - p[1]) < 21)) continue; const o = (r.w / 2 - 0.85) * s, d = r.one ? 1 : s * (city.left ? -1 : 1), q = [p[0] - u[1] * o, p[1] + u[0] * o]; if (fits(q[0], q[1], u[0], u[1], r)) at.push([...q, u[0] * d, u[1] * d]); } });
  // Cars in driveways, and rows of them outside the shops.
  for (const [e, c, u, w, d] of city.drives || []) { const k = hash(e[0] * 3 + c[1]); if (at.length > 560 || k > 0.62 || d < w / 2 + 9 || dist(e, F) > 420) continue; const o = w / 2 + 5.2; if (!fits(e[0] + u[0] * o, e[1] + u[1] * o, u[0], u[1], null)) continue; at.push([e[0] + u[0] * o, e[1] + u[1] * o, u[0] * (k < 0.4 ? 1 : -1), u[1] * (k < 0.4 ? 1 : -1)]); }
  if (city.kind === 'suburb' || city.kind === 'airport') for (const b of city.buildings) { if (b.house || b.far || at.length > 720 || dist(b.p[0], F) > 520) continue; b.p.forEach((a, i) => { const c = b.p[(i + 1) % b.p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 24) return; const u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L]; for (const s of [-1, 1]) for (const row of [12, 24]) for (let t = 2; t < L - 2; t += 2.9) { const p = [a[0] + u[0] * t - u[1] * s * row, a[1] + u[1] * t + u[0] * s * row]; if (at.length > 720 || hash(p[0] * 3 + p[1]) > 0.4 || look(p) !== 'lot' || !fits(p[0], p[1], -u[1], u[0], null)) continue; const f = hash(p[0] + p[1] * 5) < 0.5 ? 1 : -1; at.push([p[0], p[1], -u[1] * f, u[0] * f]); } }); }
  if (!at.length) return null; const f = fleet(at.map((_, i) => style(i + 900)), U, false); at.forEach(([x, z, dx, dz], i) => { M.set(dx, 0, -dz, x, 0, 1, 0, 0.5, dz, 0, dx, z, 0, 0, 0, 1); f.put(i, M); }); f.done(); return f.mesh;
}

// Trees for the squares and quiet streets, with a few string lights left up.
export function trees(city, blocked, U) {
  const at = [], F = city.focus; const put = (x, z, s) => { if (at.length < 420 && dist([x, z], F) < 620 && !blocked([x, z])) at.push([x, z, s]); };
  for (const p of city.kind && city.kind !== 'city' ? [] : city.parks) { const xs = p.map(q => q[0]), zs = p.map(q => q[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), d = Math.max(...zs), n = Math.min(70, (b - a) * (d - c) / 210); for (let i = 0; i < n; i++) { const q = [a + hash(i * 3 + a) * (b - a), c + hash(i * 5 + c) * (d - c)]; if (within(q, p)) put(...q, 0.8 + hash(i * 7) * 0.7); } }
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

// Three solid cars: sedan, SUV and pickup. +x is forward, metres, and the
// origin sits half a metre off the road. Each is a skin stretched over
// cross-sections, so every panel exists and faces outwards.
const BODIES = [
  { // x, half width, sill, shoulder   |   x, base, roof, half width at base, at roof
    skin: [[-2.3, 0.72, -0.12, 0.2], [-2.24, 0.84, -0.24, 0.36], [-2.0, 0.89, -0.29, 0.42], [-1.2, 0.91, -0.31, 0.42], [0, 0.91, -0.31, 0.4], [1.1, 0.91, -0.31, 0.37], [1.8, 0.88, -0.3, 0.28], [2.18, 0.82, -0.26, 0.18], [2.32, 0.66, -0.16, 0.06]],
    cab: [[-1.85, 0.42, 0.43, 0.76, 0.7], [-1.15, 0.41, 0.84, 0.8, 0.62], [-0.7, 0.4, 0.94, 0.81, 0.62], [0.05, 0.39, 0.95, 0.81, 0.62], [0.35, 0.38, 0.88, 0.81, 0.62], [1.2, 0.36, 0.37, 0.76, 0.7]], pillars: [-0.28, -1.02], wheel: 0.33, axle: 1.38 },
  { skin: [[-2.3, 0.76, -0.08, 0.4], [-2.24, 0.88, -0.2, 0.52], [-1.9, 0.94, -0.25, 0.56], [-1.0, 0.95, -0.27, 0.56], [0.2, 0.95, -0.27, 0.55], [1.2, 0.95, -0.27, 0.52], [1.9, 0.92, -0.25, 0.45], [2.22, 0.86, -0.2, 0.34], [2.34, 0.7, -0.1, 0.18]],
    cab: [[-2.2, 0.53, 0.56, 0.82, 0.76], [-1.95, 0.55, 1.12, 0.85, 0.7], [-1.5, 0.55, 1.23, 0.86, 0.7], [-0.1, 0.54, 1.25, 0.86, 0.7], [0.3, 0.53, 1.17, 0.86, 0.7], [1.05, 0.51, 0.53, 0.82, 0.76]], pillars: [-0.25, -1.2], wheel: 0.38, axle: 1.4 },
  { skin: [[-2.85, 0.84, -0.06, 0.46], [-2.8, 0.96, -0.14, 0.5], [-2.2, 0.99, -0.18, 0.5], [-0.9, 0.99, -0.2, 0.5], [0.4, 0.99, -0.2, 0.52], [1.5, 0.99, -0.2, 0.56], [2.3, 0.97, -0.18, 0.54], [2.68, 0.93, -0.14, 0.46], [2.8, 0.8, -0.06, 0.26]],
    cab: [[-0.95, 0.48, 0.5, 0.88, 0.84], [-0.86, 0.49, 1.24, 0.9, 0.74], [-0.6, 0.5, 1.32, 0.9, 0.74], [0.7, 0.51, 1.33, 0.9, 0.74], [1.0, 0.52, 1.24, 0.9, 0.74], [1.65, 0.54, 0.56, 0.86, 0.8]], pillars: [0.1, -0.7], wheel: 0.42, axle: 1.75, bed: [-2.68, -1.06] },
];
function carShape(kind = 0) {
  const B = BODIES[kind], P = [], N = [], K = [];
  const tri = (a, b, c, k, n) => { P.push(...a, ...b, ...c); N.push(...(n || [null, null, null]).flatMap((q, i) => q || flatN(a, b, c))); K.push(k, k, k); };
  const flatN = (a, b, c) => { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return n.map(v => v / l); };
  // Rings run clockwise seen from the front; that makes outside the front face.
  const loft = (rings, k) => {
    const n = rings[0].length, at = (i, j) => rings[i][((j % n) + n) % n], norm = (i, j) => { const a = at(Math.max(0, i - 1), j), b = at(Math.min(rings.length - 1, i + 1), j), c = at(i, j - 1), d = at(i, j + 1); return flatN([0, 0, 0], d.map((v, q) => v - c[q]), b.map((v, q) => v - a[q])); };
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), na = norm(i, j), nb = norm(i + 1, j), nc = norm(i + 1, j + 1), nd = norm(i, j + 1); tri(a, c, b, k, [na, nc, nb]); tri(a, d, c, k, [na, nd, nc]); }
    for (const [r, s] of [[rings[0], 1], [rings[rings.length - 1], -1]]) for (let j = 1; j + 1 < n; j++) s > 0 ? tri(r[0], r[j + 1], r[j], k) : tri(r[0], r[j], r[j + 1], k);
  };
  const ring = (x, h) => [...h.map(([z, y]) => [x, y, z]), ...h.slice().reverse().map(([z, y]) => [x, y, -z])];
  loft(B.skin.map(([x, w, lo, hi]) => ring(x, [[w * 0.55, hi + 0.03], [w * 0.9, hi], [w * 0.985, hi - 0.07], [w, (lo + hi) / 2 + 0.05], [w * 0.97, lo + 0.08], [w * 0.88, lo]])), 0);
  loft(B.cab.map(([x, lo, hi, a, b]) => ring(x, [[b * 0.6, hi + 0.02], [b * 0.93, hi], [b, hi - Math.min(0.06, (hi - lo) / 2)], [a, lo], [a, lo - 0.08]])), 1);
  if (B.bed) { const [a, b] = B.bed, y = 0.545; tri([a, y, -0.84], [a, y, 0.84], [b, y, 0.84], 3); tri([a, y, -0.84], [b, y, 0.84], [b, y, -0.84], 3); }
  const R = B.wheel, S = 11; for (const x of [-B.axle, B.axle]) for (const s of [-1, 1]) { const w = B.skin[4][1], z0 = s * (w - 0.24), z1 = s * (w + 0.035), y = R - 0.5; for (let i = 0; i < S; i++) { const a = i / S * Math.PI * 2, b = (i + 1) / S * Math.PI * 2, p = (t, r, z) => [x + Math.cos(t) * r, y + Math.sin(t) * r, z], face = (q, r, t, k) => (s > 0 ? tri(q, r, t, k) : tri(q, t, r, k)); face([x, y, z1 - s * 0.03], p(a, R * 0.62, z1), p(b, R * 0.62, z1), 4); face(p(a, R * 0.62, z1), p(a, R, z1), p(b, R, z1), 2); face(p(a, R * 0.62, z1), p(b, R, z1), p(b, R * 0.62, z1), 2); face(p(a, R, z1), p(a, R, z0), p(b, R, z0), 2); face(p(a, R, z1), p(b, R, z0), p(b, R, z1), 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1)); return g;
}

const CAR_V = 'attribute float aK,iId; varying vec3 vWorld,vL,vN,vA; flat varying float vId; varying float vK; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vWorld=w.xyz; vL=position; vK=aK; vN=mat3(instanceMatrix)*normal; vA=normal; vId=iId; gl_Position=projectionMatrix*viewMatrix*w; }';
function carSkin(U, on, kind) {
  const B = BODIES[kind], f = n => `(${n.toFixed(3)})`, nose = B.skin[8][0], tail = B.skin[0][0], C = B.cab, lit = B.skin[7], back = B.skin[1];
  return new THREE.ShaderMaterial({ uniforms: U, vertexShader: CAR_V, fragmentShader: `precision highp float; varying vec3 vWorld,vL,vN,vA; flat varying float vId; varying float vK; uniform float uWet; ${FOG}
    void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vWorld), a=normalize(vA); float k=floor(vK+.5), q=fract(vId*.377+.13), az=abs(vL.z);
      vec3 paint=q<.24?vec3(.016,.018,.022):q<.42?vec3(.16,.165,.17):q<.58?vec3(.07,.075,.08):q<.7?vec3(.14,.012,.016):q<.84?vec3(.012,.035,.085):q<.93?vec3(.02,.06,.05):vec3(.13,.07,.02);
      float fr=pow(max(1.-max(dot(n,v),0.),0.),4.), gloss=.05+.8*fr, glass=0.;
      if(k==1.){ // windows: the sides between the pillars, and both screens
        float side=step(.55,abs(a.z)), y0=${f(C[2][1] + 0.05)}, y1=${f(C[3][2] - 0.09)}, post=min(abs(vL.x-${f(B.pillars[0])}),abs(vL.x-${f(B.pillars[1])}));
        float s=side*smoothstep(y0,y0+.02,vL.y)*smoothstep(y1+.02,y1,vL.y)*smoothstep(.035,.05,post)*step(${f(C[0][0] + 0.32)},vL.x)*step(vL.x,${f(C[5][0] - 0.3)});
        float e=(1.-side)*step(.32,abs(a.x))*smoothstep(${f(C[2][4])},${f(C[2][4] - 0.05)},az)*step(${f(C[0][1] + 0.04)},vL.y); glass=clamp(s+e,0.,1.);
      }
      vec3 c=paint; if(k==0.){ // seams, dark sills, arches, grille
        float seam=min(min(abs(vL.x-${f(B.pillars[0])}),abs(vL.x-${f(C[5][0] - 0.25)})),abs(vL.x-${f(C[0][0] + 0.55)})); c*=1.-.75*smoothstep(.014,.004,seam)*step(.6,abs(a.z));
        float arch=min(length(vL.xy-vec2(${f(B.axle)},${f(B.wheel - 0.5)})),length(vL.xy-vec2(${f(-B.axle)},${f(B.wheel - 0.5)}))); c*=mix(.08,1.,smoothstep(${f(B.wheel + 0.04)},${f(B.wheel + 0.07)},arch)); c*=mix(.25,1.,smoothstep(${f(B.skin[4][2] + 0.07)},${f(B.skin[4][2] + 0.11)},vL.y));
        float gr=step(${f(nose - 0.2)},vL.x)*step(az,.42)*step(vL.y,${f((lit[2] + lit[3]) / 2 + 0.08)}); c=mix(c,vec3(.008)+.02*step(.5,fract(vL.y*18.)),gr); }
      c=mix(c,vec3(.004,.006,.009),glass); gloss=mix(gloss,.12+.88*fr,glass);
      if(k==2.){ c=vec3(.009); gloss=.02; } if(k==3.){ c=vec3(.006); gloss=.0; } if(k==4.){ float sp=abs(sin(atan(vL.y-${f(B.wheel - 0.5)},abs(vL.x)-${f(B.axle)})*2.5)); c=mix(vec3(.012),vec3(.12,.125,.13),smoothstep(.25,.6,sp)); gloss=.1; }
      // What a wet car reflects at night: haze above, a line of lamps, neon at the kerb.
      vec3 r=reflect(-v,n); float sky=smoothstep(-.05,.7,r.y); vec3 env=uGlow*(.1+.5*sky)+vec3(1.,.62,.32)*(smoothstep(.06,.0,abs(r.y-.32))*.8+exp(-abs(r.y-.02)*22.)*.45);
      vec3 col=c*(uGlow*(.1+.32*max(n.y,0.))+vec3(1.,.66,.4)*(.1+.36*max(n.y,0.)))+env*gloss*(.55+.45*uWet)*.5;
      float yf=${f((lit[2] + lit[3]) / 2 + 0.13)}, yr=${f((back[2] + back[3]) / 2 + 0.16)}, hl=step(${f(nose - 0.34)},vL.x)*step(abs(vL.y-yf),.055)*step(.46,az)*(1.-step(.5,k)), tl=step(vL.x,${f(tail + 0.16)})*step(abs(vL.y-yr),.05)*step(.42,az)*(1.-step(.5,k)), pl=step(vL.x,${f(tail + 0.1)})*step(az,.17)*step(abs(vL.y-yr+.18),.05)*(1.-step(.5,k));
      col=mix(col,${on ? 'vec3(1.7,1.6,1.4)' : 'vec3(.1,.11,.12)+env*.12'},hl); col=mix(col,${on ? 'vec3(1.6,.05,.04)' : 'vec3(.09,.004,.006)+env*.04'},tl); col=mix(col,vec3(.1),pl);
      ${on ? 'float fly=1.-step(.5,mod(vId+1.,7.)); col=mix(col,vec3(.05,.7,1.)*1.1,fly*step(.75,k)*step(k,2.5)*step(1.5,k)+fly*step(vL.y,-.24)*step(k,.5));' : ''}
      gl_FragColor=vec4(applyFog(col,vWorld),1.); }` });
}
// One mesh per body style. Every car keeps the style it was given.
function fleet(kinds, U, on) {
  const by = [[], [], []], slot = kinds.map((k, i) => { by[k].push(i); return [k, by[k].length - 1]; }), mesh = by.map((ids, k) => { const g = carShape(k); g.setAttribute('iId', new THREE.InstancedBufferAttribute(new Float32Array(ids.length ? ids : [0]), 1)); const m = new THREE.InstancedMesh(g, carSkin(U, on, k), Math.max(1, ids.length)); m.frustumCulled = false; m.visible = ids.length > 0; return m; });
  return { mesh, put: (i, m) => mesh[slot[i][0]].setMatrixAt(slot[i][1], m), done: () => mesh.forEach(m => { m.instanceMatrix.needsUpdate = true; }) };
}
const style = i => { const r = hash(i * 31 + 5); return r < 0.42 ? 0 : r < 0.78 ? 1 : 2; };

// The way a car points: swings gradually through each bend.
const turnAt = (seg, s, t) => { const i = seg.indexOf(s), near = 4.5, a = seg[i - 1], b = seg[i + 1]; let x = s.ux, z = s.uz; if (a && t < near) { const k = 0.5 - t / near / 2; x += (a.ux - x) * k; z += (a.uz - z) * k; } if (b && s.l - t < near) { const k = 0.5 - (s.l - t) / near / 2; x += (b.ux - x) * k; z += (b.uz - z) * k; } const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };

// Cars keep right (or left), queue behind each other, wait at red lights and
// pause at stop signs. One in seven has better things to do and flies.
export class Traffic {
  constructor(city, net, U, sv) {
    this.U = U; this.S = city.left ? -1 : 1; const F = city.focus;
    this.routes = city.roads.map(r => {
      const seg = []; let L = 0;
      for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) continue; seg.push({ a, ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l, l, at: L }); L += l; }
      const mid = r.pts[r.pts.length >> 1]; return { seg, L, w: r.w, r, one: r.one, stops: [], keep: Math.min(...r.pts.map(p => dist(p, F)), dist(mid, F)) < 700 };
    }).filter(r => r.L > 60 && r.keep);
    for (const r of this.routes) for (const j of net) {
      if (!j.kind) continue; let best = null, bd = 13; for (const s of r.seg) { const t = Math.max(0, Math.min(s.l, (j.p[0] - s.a[0]) * s.ux + (j.p[1] - s.a[1]) * s.uz)), d = Math.hypot(s.a[0] + s.ux * t - j.p[0], s.a[1] + s.uz * t - j.p[1]); if (d < bd) { bd = d; best = { d: s.at + t, u: [s.ux, s.uz] }; } }
      if (!best) continue; const arm = j.arms.slice().sort((a, b) => Math.abs(b.d[0] * best.u[0] + b.d[1] * best.u[1]) - Math.abs(a.d[0] * best.u[0] + a.d[1] * best.u[1]))[0]; if ((j.kind === 'side' && !arm.g) || j.arms.every(q => q.inner || q.out || Math.abs(q.d[0] * best.u[0] + q.d[1] * best.u[1]) < 0.8)) continue;
      r.stops.push({ d: best.d, back: Math.max(5, ...j.arms.filter(q => q.g !== arm.g).map(q => q.w / 2)) + 8.6, off: j.off, g: arm.g, lit: j.kind === 'light' });
    }
    for (const r of this.routes) r.stops.sort((a, b) => a.d - b.d);
    const total = this.routes.reduce((s, r) => s + r.L * r.w, 0), len = this.routes.reduce((s, r) => s + r.L, 0); this.cars = []; this.max = this.routes.length ? Math.min(330, Math.round(len / 34)) : 0;
    for (let i = 0; i < this.max; i++) {
      let t = hash(i * 3 + 1) * total, r = this.routes[0]; for (const q of this.routes) { if ((t -= q.L * q.w) <= 0) { r = q; break; } } const fly = i % 7 === 6;
      this.cars.push({ r, s: hash(i * 7) * r.L, dir: r.one || hash(i * 11) < 0.5 ? 1 : -1, v: (fly ? 22 : r.w > 20 ? 25 : r.w >= 17 ? 15 : 9) * (0.7 + hash(i * 13) * 0.6), now: 6, y: fly ? 46 + Math.floor(hash(i * 19) * 3) * 13 + hash(i * 23) * 7 : 0.5, lane: hash(i * 29) * 4, fly, wait: 0, past: null });
    }
    this.lanes = new Map(); for (const c of this.cars) if (!c.fly) { const k = this.routes.indexOf(c.r) + (c.dir > 0 ? '+' : '-') + Math.floor(c.lane / 4.001 * (c.r.r.lanes || 1)); this.lanes.has(k) ? this.lanes.get(k).push(c) : this.lanes.set(k, [c]); }
    // Start them a car's length apart, and drop any that don't fit the street.
    for (const lane of this.lanes.values()) { const L = lane[0].r.L, fit = Math.floor(L / 11); lane.sort((a, b) => a.s - b.s); lane.forEach((c, i) => { if (i >= fit) { c.spare = true; return; } c.s = Math.min(Math.max(c.s, i ? lane[i - 1].s + 9.5 : 0), L - (Math.min(fit, lane.length) - i) * 9.5); }); }
    this.dots = dots(this.max * 2, U);
    this.fleet = fleet(this.cars.map((c, i) => (c.fly ? 0 : style(i))), U, true); this.body = this.fleet.mesh; this.m = new THREE.Matrix4();
  }
  drive(dt, n) {
    const T = this.U.uTime.value;
    for (const lane of this.lanes.values()) {
      const L = lane[0].r.L, go = lane.filter(c => c.i < n && !c.spare).sort((a, b) => a.s - b.s);
      go.forEach((c, i) => {
        let want = c.v; if (go.length > 1) { const a = go[(i + 1) % go.length], gap = (i + 1 < go.length ? a.s : a.s + L) - c.s - 7.4; want = Math.min(want, Math.max(0, gap)); }
        for (const q of c.r.stops) { const at = (c.dir > 0 ? q.d : L - q.d) - q.back, D = at - c.s; if (D < -1 || D > 38) continue;
          if (q.lit) { const k = light(T, q.off, q.g); if (k === 0 || (k === 1 && D > 9)) want = Math.min(want, Math.max(0, D - 0.4) * 0.75); } else if (c.past !== q) { want = Math.min(want, Math.max(0.35, D * 0.7)); if (D < 1.2) { want = 0; if ((c.wait += dt) > 1.2) { c.past = q; c.wait = 0; } } } }
        c.now += Math.max(-14 * dt, Math.min(4 * dt, want - c.now)); c.s += Math.max(0, c.now) * dt; if (c.s > L) { c.s -= L; c.past = null; }
      });
    }
  }
  update(dt, level, eye) {
    const n = Math.round(this.max * level), { position, aDir, aSize, aCol } = this.dots.a; if (!this.cars.length) return; if (this.cars[0].i === undefined) this.cars.forEach((c, i) => { c.i = i; });
    this.drive(dt, n);
    this.cars.forEach((c, i) => {
      if (c.fly) { c.s += c.v * dt; if (c.s > c.r.L) c.s -= c.r.L; } const d = c.dir > 0 ? c.s : c.r.L - c.s;
      const s = c.r.seg.find(q => d <= q.at + q.l) || c.r.seg[c.r.seg.length - 1], t = d - s.at, e = Math.min(d, c.r.L - d), room = roomAt(c.r.r, d), R = c.r.r, pickLane = Math.floor(c.lane / 4.001 * (R.lanes || 1)), half = R.one ? (pickLane + 0.5 - R.lanes / 2) * R.lane : R.lane ? (pickLane + 0.5) * R.lane : R.w * 0.24, want =  (c.fly ? Math.max(0, Math.min(5.5 + c.lane, room - 1.8)) : Math.sign(half) * Math.min(Math.abs(half), Math.max(0, room - 1.35))) * this.S, side = c.side = c.side === undefined ? want : c.side + (want - c.side) * Math.min(1, dt * 2.5), g = turnAt(c.r.seg, s, t), dx = g[0] * c.dir, dz = g[1] * c.dir, x = s.a[0] + s.ux * t - dz * side, z = s.a[1] + s.uz * t + dx * side, z0 = c.fly ? 1 : Math.max(0.02, Math.min(1, e / 5)), on = i < n && !c.spare && (c.fly || room > 1.5), end = (eye.x - x) * dx + (eye.z - z) * dz > 0 ? 2.42 : -2.42;
      for (let k = 0; k < 2; k++) { const o = (k ? 1 : -1) * 0.72, j = i * 2 + k; position.setXYZ(j, x - dz * o + dx * end, on ? c.y + 0.16 : -50, z + dx * o + dz * end); aDir.setXYZ(j, dx, 0, dz); aSize.setX(j, c.fly ? 1.7 : 1.25); aCol.setXYZW(j, 1, 1, 1, 1); }
      this.m.set(dx * z0, 0, -dz * z0, x, 0, z0, 0, on ? c.y : -50, dz * z0, 0, dx * z0, z, 0, 0, 0, 1); this.fleet.put(i, this.m);
    });
    position.needsUpdate = aDir.needsUpdate = aSize.needsUpdate = aCol.needsUpdate = true; this.fleet.done();
  }
}
