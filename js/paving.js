// Sidewalks with curbs, and the paint on the road. Drawn as real shapes rather
// than a picture, so edges stay sharp right under the camera.
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from './sky.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = a => Math.hypot(a[0], a[1]);
const cross = (p, d, q, e) => { const k = d[0] * e[1] - d[1] * e[0]; if (Math.abs(k) < 0.12) return null; const t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / k; return [p[0] + d[0] * t, p[1] + d[1] * t]; };
const LIFT = 0.15;

export function paving(city, net, U) {
  const F = city.focus, S = { p: [], n: [], u: [] }, M = { p: [], u: [] }, side = city.left ? -1 : 1, near = p => len(sub(p, F)) < 760;
  const walkW = r => (r.w > 20 || r.lvl ? 0 : r.quiet ? 1.9 : city.simplified ? 4.8 : 3.2), grid = new Map(); for (const j of net) { const k = Math.floor(j.p[0] / 20) + ',' + Math.floor(j.p[1] / 20); grid.has(k) ? grid.get(k).push(j) : grid.set(k, [j]); }
  const at = p => { let b = null, d = 13.5; const x = Math.floor(p[0] / 20), z = Math.floor(p[1] / 20); for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) for (const j of grid.get((x + i) + ',' + (z + k)) || []) { const q = len(sub(p, j.p)); if (q < d) { d = q; b = j; } } return b; };
  // Where two curbs meet at a corner. s: which side of the arm, looking outwards.
  const corner = (j, a, s, off) => {
    const ang = d => Math.atan2(d[1], d[0]), me = ang(a.d); let best = null, bd = 9; for (const b of j.arms) { if (b === a) continue; const t = (((ang(b.d) - me) * s) % 6.28318 + 6.28318) % 6.28318; if (t < bd) { bd = t; best = b; } }
    const o = a.w / 2 + off, p = [j.p[0] - a.d[1] * s * o, j.p[1] + a.d[0] * s * o]; if (!best || bd > 2.75) return { pt: p, t: 0 }; const q = best.w / 2 + off, e = best.d, r = [j.p[0] + e[1] * s * q, j.p[1] - e[0] * s * q], x = cross(p, a.d, r, e); if (!x) return { pt: p, t: 0 }; const t = (x[0] - j.p[0]) * a.d[0] + (x[1] - j.p[1]) * a.d[1]; return t > 26 || t < -4 ? { pt: p, t: 0 } : { pt: x, t };
  };
  const quad = (a, b, c, d, n, ua, ub, uc, ud) => { S.p.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) S.n.push(...n); S.u.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud); };
  const paint = (c, f, l, w, tone = 1, hue = 0) => { const r = [-f[1], f[0]], P = (i, k) => [c[0] + f[0] * l * i / 2 + r[0] * w * k / 2, 0.035, c[1] + f[1] * l * i / 2 + r[1] * w * k / 2]; M.p.push(...P(-1, -1), ...P(-1, 1), ...P(1, 1), ...P(-1, -1), ...P(1, 1), ...P(1, -1)); for (let i = 0; i < 6; i++) M.u.push(tone + hue * 2); };

  for (const r of city.roads) {
    const cuts = r.pts.map(at); let from = 0;
    for (let i = 1; i < r.pts.length; i++) {
      if (!cuts[i] && i < r.pts.length - 1) continue; if (cuts[i] && cuts[i] === cuts[from] ) { from = i; continue; }
      const A = cuts[from], B = cuts[i], line = r.pts.slice(from, i + 1).map(p => p.slice()); from = i; if (A) line[0] = A.p.slice(); if (B) line[line.length - 1] = B.p.slice(); if (!line.some(near)) continue;
      const seg = line.slice(1).map((p, k) => { const d = sub(p, line[k]), l = len(d) || 1; return [d[0] / l, d[1] / l, l]; }), L = seg.reduce((a, s) => a + s[2], 0); if (L < 8) continue;
      const arm = (j, d) => j && j.arms.slice().sort((a, b) => (b.d[0] * d[0] + b.d[1] * d[1]) - (a.d[0] * d[0] + a.d[1] * d[1]))[0], a0 = arm(A, seg[0]), z = seg[seg.length - 1], a1 = arm(B, [-z[0], -z[1]]), W = walkW(r);
      const off = (k, s, o) => { const a = seg[Math.max(0, k - 1)], b = seg[Math.min(seg.length - 1, k)], n = [-(a[1] + b[1]), a[0] + b[0]], l = len(n) || 1, c = Math.max(0.5, (n[0] * -b[1] + n[1] * b[0]) / l); return [line[k][0] + n[0] / l * s * o / c, line[k][1] + n[1] / l * s * o / c]; };
      if (W) for (const s of [-1, 1]) {
        const edge = o => line.map((p, k) => (k === 0 && a0 ? corner(A, a0, s, o).pt : k === line.length - 1 && a1 ? corner(B, a1, -s, o).pt : off(k, s, r.w / 2 + o))), I = edge(0), O = edge(W); let u = 0;
        for (let k = 0; k + 1 < line.length; k++) { const f = seg[k]; if ((I[k + 1][0] - I[k][0]) * f[0] + (I[k + 1][1] - I[k][1]) * f[1] < 0.2) continue; const l = f[2], a = [I[k][0], LIFT, I[k][1]], b = [I[k + 1][0], LIFT, I[k + 1][1]], c = [O[k + 1][0], LIFT, O[k + 1][1]], d = [O[k][0], LIFT, O[k][1]], g = [I[k][0], 0, I[k][1]], h = [I[k + 1][0], 0, I[k + 1][1]], t = q => (q[0] - line[k][0]) * f[0] + (q[1] - line[k][1]) * f[1] + u, n = [f[1] * s, 0, -f[0] * s];
          if (s > 0) { quad(a, d, c, b, [0, 1, 0], [t(I[k]), 0], [t(O[k]), W], [t(O[k + 1]), W], [t(I[k + 1]), 0]); quad(g, a, b, h, n, [t(I[k]), -1], [t(I[k]), -1], [t(I[k + 1]), -1], [t(I[k + 1]), -1]); }
          else { quad(a, b, c, d, [0, 1, 0], [t(I[k]), 0], [t(I[k + 1]), 0], [t(O[k + 1]), W], [t(O[k]), W]); quad(g, h, b, a, n, [t(I[k]), -1], [t(I[k + 1]), -1], [t(I[k + 1]), -1], [t(I[k]), -1]); } u += l; }
      }
      // Crosswalk and stop bar at each end that has a light or a stop sign.
      const gap = [0, 0]; [[A, a0, 0], [B, a1, 1]].forEach(([j, a, e]) => {
        if (!j || !a) return; const t = Math.max(corner(j, a, 1, 0).t, corner(j, a, -1, 0).t), d = a.d, rt = [-d[1], d[0]], pt = (o, q) => [j.p[0] + d[0] * o + rt[0] * q, j.p[1] + d[1] * o + rt[1] * q]; gap[e] = t + 2;
        const full = j.kind === 'light' || j.kind === 'stop' || (j.kind === 'side' && a.g); if (!full || L < 34) return; const home = r.live && r.quiet, n = home ? 0 : Math.floor((r.w - 1) / 1.15); for (let q = 0; q < n; q++) paint(pt(t + 2.3, (q - (n - 1) / 2) * 1.15), d, 3, 0.55);
        paint(pt(t + (home ? 2 : 5.1), -side * r.w / 4), rt, r.w / 2 - 0.9, 0.42); gap[e] = t + 6;
      });
      if (r.w < 10 || (r.live && r.quiet)) continue; let done = 0; const lane = r.w >= 13 && !r.lvl ? r.w / 2 - 2.15 : 0;
      for (let k = 0; k < seg.length; k++) { const [x, y, l] = seg[k]; for (let d = 1.5 - (done % 7.5); d < l; d += 7.5) { if (d < 0) continue; const q = done + d; if (q < gap[0] + 1.6 || q > L - gap[1] - 1.6) continue; paint([line[k][0] + x * d, line[k][1] + y * d], [x, y], 3, 0.15); }
        if (lane) { const a = Math.max(0, gap[0] - done), b = Math.min(l, L - gap[1] - done); if (b - a > 1) for (const s of [-1, 1]) paint([line[k][0] + x * (a + b) / 2 - y * lane * s, line[k][1] + y * (a + b) / 2 + x * lane * s], [x, y], b - a, 0.11, 0.75); } done += l; }
    }
  }
  // Taxiways: a yellow line down the middle and along the edges. Runways: white.
  const seen = p => len(sub(p, F)) < 1500; for (const r of city.runways || []) { const big = r.w > 40; r.pts.forEach((b, i) => { if (!i) return; const a = r.pts[i - 1]; if (!seen(a) && !seen(b)) return; const L = len(sub(b, a)); if (L < 0.5) return; const f = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = [-f[1], f[0]];
    if (!big) { paint(m, f, L + 0.4, 0.36, 1, 1); for (const s of [-1, 1]) for (const o of [0, 0.5]) paint([m[0] + n[0] * s * (r.w / 2 - 1 - o), m[1] + n[1] * s * (r.w / 2 - 1 - o)], f, L, 0.16, 0.6, 1); }
    else { for (let d = 18; d < L; d += 60) paint([a[0] + f[0] * d, a[1] + f[1] * d], f, 32, 0.9); for (const s of [-1, 1]) paint([m[0] + n[0] * s * (r.w / 2 - 1), m[1] + n[1] * s * (r.w / 2 - 1)], f, L, 0.9); } });
    if (big && len(sub(r.pts[0], r.pts[r.pts.length - 1])) > 700) for (const [a, b] of [[r.pts[0], r.pts[1]], [r.pts[r.pts.length - 1], r.pts[r.pts.length - 2]]]) { const L = len(sub(b, a)) || 1, f = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; for (let i = -6; i < 6; i++) paint([a[0] + f[0] * 22 - f[1] * (i + 0.5) * 3.2, a[1] + f[1] * 22 + f[0] * (i + 0.5) * 3.2], f, 30, 1.7); } }
  const MIR = `uniform sampler2D tMirror; uniform mat4 uMirror; vec3 shine(vec3 w,float spread){ vec4 m=uMirror*vec4(w.x,0.,w.z,1.); vec2 uv=m.xy/m.w; vec3 s=vec3(0.); for(int i=0;i<5;i++) s+=min(texture2D(tMirror,uv+vec2(0.,(float(i)-1.5)*spread)).rgb,vec3(2.)); return s*.2; }`;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(S.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(S.n, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(S.u, 2));
  const walk = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'attribute vec2 aU; varying vec2 vU; varying vec3 vWorld,vN; void main(){ vU=aU; vWorld=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `precision highp float; varying vec2 vU; varying vec3 vWorld,vN; uniform float uWet,uSnow; ${FOG} ${MIR} float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){ vec2 q=vU/1.55, w=fwidth(q)+1e-4, f=fract(q); float nr=1.-smoothstep(.2,.7,max(w.x,w.y)), top=step(.5,vN.y); float jo=1.-min(smoothstep(.012,.02+w.x,min(f.x,1.-f.x)),smoothstep(.012,.02+w.y,min(f.y,1.-f.y)));
        float curb=1.-smoothstep(.2,.24+w.y*1.5,vU.y); vec3 v=normalize(cameraPosition-vWorld); float fr=pow(max(1.-max(v.y,0.),0.),4.), d=length(cameraPosition-vWorld);
        vec3 base=vec3(.128,.13,.134)*(.86+.28*h1(floor(q))*nr+.1*h1(floor(vWorld.xz*22.))*exp(-d/22.)); base*=1.-.5*jo*nr*(1.-curb)*top; base=mix(base,vec3(.21,.21,.205),curb*top+(1.-top)*.8); base*=mix(1.,.62,uWet);
        vec3 c=base*(uGlow*.55+vec3(1.,.74,.52)*.26); c=mix(c,vec3(.17,.2,.26),uSnow*top*.92); c+=shine(vWorld,.02+.03*uWet)*top*(1.-uSnow)*mix(.05,.34,uWet)*mix(fr,1.,.35); gl_FragColor=vec4(applyFog(c,vWorld),1.); }` }));
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(M.p, 3)); h.setAttribute('aT', new THREE.Float32BufferAttribute(M.u, 1));
  const lines = new THREE.Mesh(h, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, vertexShader: 'attribute float aT; varying float vT; varying vec3 vWorld; void main(){ vT=aT; vWorld=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `precision highp float; varying float vT; varying vec3 vWorld; uniform float uWet,uSnow; ${FOG} ${MIR} float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 v=normalize(cameraPosition-vWorld); float d=length(cameraPosition-vWorld), wear=mix(.93,smoothstep(.12,.5,ns(vWorld.xz*5.)*.6+ns(vWorld.xz*21.)*.4),exp(-d/40.)*.8), fr=pow(max(1.-max(v.y,0.),0.),4.);
        float hue=step(1.9,vT); vec3 c=mix(vec3(.62,.62,.59),vec3(.72,.5,.05),hue)*(uGlow*.42+vec3(1.,.8,.6)*.16)*mix(1.,.8,uWet)+shine(vWorld,.02)*uWet*.4*mix(fr,1.,.3); gl_FragColor=vec4(applyFog(c,vWorld),wear*(vT-2.*hue)*.92*(1.-uSnow*.75)); }` }));
  for (const m of [walk, lines]) m.frustumCulled = false; lines.renderOrder = 1; return [walk, lines];
}
