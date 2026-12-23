// Red Hat Amphitheater at its new site, 205 W. Lenoir St. The real one opens in
// June 2027 and no open model exists, so the shape here is a plain stand-in:
// a stage house, a canopy, two towers and a fan of seats.
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from './sky.js';

export function amphitheater({ at, turn }, U, addSign) {
  const P = [], N = [], C = [], a = turn * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), W = (x, y, z) => [at[0] + x * ca - z * sa, y, at[1] + x * sa + z * ca];
  const tri = (p, q, r, k) => { const A = new THREE.Vector3(...p), n = new THREE.Vector3(...q).sub(A).cross(new THREE.Vector3(...r).sub(A)).normalize(); for (const v of [p, q, r]) { P.push(...v); N.push(n.x, n.y, n.z); C.push(...k); } };
  const quad = (p, q, r, s, k) => { tri(p, q, r, k); tri(p, r, s, k); };
  const box = (x0, y0, z0, x1, y1, z1, k) => { const v = (i, j, l) => W(i ? x1 : x0, j ? y1 : y0, l ? z1 : z0); quad(v(0, 0, 0), v(0, 1, 0), v(1, 1, 0), v(1, 0, 0), k); quad(v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1), k); quad(v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0), k); quad(v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1), k); quad(v(0, 1, 0), v(0, 1, 1), v(1, 1, 1), v(1, 1, 0), k); };
  const steel = [0.1, 0.1, 0.12, 0.25], glow = [1, 0.12, 0.2, 0.55];
  // Stage at the south end, looking back at the skyline.
  box(-24, 0, 30, 24, 1.6, 48, [0.2, 0.16, 0.16, 0.6]); box(-27, 0, 46, 27, 15, 52, steel); for (const s of [-1, 1]) { box(s * 27 - 1.6, 0, 28, s * 27 + 1.6, 17, 31, steel); box(s * 27 - 0.25, 1, 27.6, s * 27 + 0.25, 16.6, 27.9, glow); }
  quad(W(-31, 15.5, 25), W(31, 15.5, 25), W(31, 18.5, 53), W(-31, 18.5, 53), steel); quad(W(-31, 15.4, 25), W(-31, 18.4, 53), W(31, 18.4, 53), W(31, 15.4, 25), [0.5, 0.1, 0.16, 0.35]); box(-31, 14.7, 24.6, 31, 15.6, 25, glow);
  // Rows of seats, rising away from the stage.
  for (let r = 0; r < 26; r++) { const R0 = 20 + r * 2.35, y = 0.3 + Math.max(0, r - 7) * 0.24, sp = 1.02; for (let i = 0; i < 18; i++) { const t0 = -sp + i / 18 * 2 * sp, t1 = t0 + 2 * sp / 18 * 0.94; if (i % 6 === 5) continue; const p = (t, R, h) => W(Math.sin(t) * R, h, 34 - Math.cos(t) * R), q = [0.11, 0.022, 0.034, 0.34], low = [0.05, 0.05, 0.058, 0.3]; quad(p(t0, R0, y + 0.5), p(t1, R0, y + 0.5), p(t1, R0 + 0.9, y + 0.55), p(t0, R0 + 0.9, y + 0.55), q); quad(p(t0, R0 + 0.9, y), p(t0, R0 + 0.9, y + 1), p(t1, R0 + 0.9, y + 1), p(t1, R0 + 0.9, y), r === 25 ? low : q); } }
  // Gates on Lenoir Street.
  for (const x of [-30, -10, 10, 30]) box(x - 0.4, 0, -61, x + 0.4, 9, -60.2, steel); box(-31, 8.4, -61.2, 31, 9.2, -60, steel); box(-31, 8.2, -61.3, 31, 8.4, -61.1, glow); for (const s of [-1, 1]) box(s * 38 - 7, 0, -62, s * 38 + 7, 5, -55, [0.12, 0.12, 0.14, 0.3]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(C, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: 'attribute vec4 aCol; varying vec4 vC; varying vec3 vWorld,vN; void main(){ vC=aCol; vWorld=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `precision highp float; varying vec4 vC; varying vec3 vWorld,vN; ${FOG} void main(){ vec3 v=normalize(cameraPosition-vWorld); vec3 c=vC.rgb*vC.a*(.7+.3*abs(vN.y))+uGlow*(.05*max(vN.y,0.)+.1*pow(max(1.-abs(dot(vN,v)),0.),3.)); gl_FragColor=vec4(applyFog(c,vWorld),1.); }` })); m.frustumCulled = false;
  const beams = beamMesh(U, [[-14, 0.6, -0.35], [-5, 0.85, -0.1], [5, 0.25, 0.12], [14, 0.95, 0.4]].map(([x, hue, lean]) => ({ from: W(x, 15, 30), to: W(x + lean * 60, 62, -24), hue, r: 7 })));
  const n = [sa, -ca], q = W(0, 20.6, 25); addSign({ text: 'RED HAT AMPHITHEATER', x: q[0], y: q[1], z: q[2], face: n, h: 4, max: 46, color: [1, 0.1, 0.18] }); const e = W(0, 11.2, -60.8); addSign({ text: 'RED HAT AMPHITHEATER', x: e[0], y: e[1], z: e[2], face: n, h: 3.6, max: 52, color: [1, 0.1, 0.18] }); const b = W(0, 9, 52.4); addSign({ text: 'RED HAT AMPHITHEATER', x: b[0], y: b[1], z: b[2], face: [-n[0], -n[1]], h: 3, max: 34, color: [1, 0.1, 0.18] });
  return [m, beams];
}

// Shafts of light. Also used by helicopters and landing planes.
export function beamMesh(U, list) {
  const g = new THREE.InstancedBufferGeometry(), c = new THREE.CylinderGeometry(1, 0.05, 1, 20, 1, true); c.translate(0, 0.5, 0); g.setAttribute('position', c.attributes.position); g.setIndex(c.index); const n = list.length, mk = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); g.setAttribute(k, a); return a; }, A = mk('iFrom', 3), B = mk('iTo', 3), D = mk('iK', 4);
  g.instanceCount = n; const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 iFrom,iTo; attribute vec4 iK; uniform float uTime; varying float vT,vF,vA; varying vec3 vC; void main(){ vec3 to=iTo; to.xz+=vec2(sin(uTime*.5+iK.x*9.),cos(uTime*.37+iK.x*5.))*26.*iK.w; vec3 d=to-iFrom; float L=length(d); d/=L; vec3 s=normalize(cross(d,abs(d.y)>.95?vec3(1.,0.,0.):vec3(0.,1.,0.))), u=cross(s,d); vec3 q=s*position.x+u*position.z, w=iFrom+d*L*position.y+q*iK.y; vT=position.y; vA=iK.z; vec3 v=normalize(cameraPosition-w); vF=abs(dot(normalize(q+1e-5),v)); vC=iK.x<.3?vec3(.1,.85,1.):iK.x<.7?vec3(1.,.2,.45):iK.x<.9?vec3(1.,.6,.25):vec3(.92,.96,1.); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: 'precision highp float; varying float vT,vF,vA; varying vec3 vC; uniform float uRain,uFog,uCloud; void main(){ gl_FragColor=vec4(vC*vA*vF*vF*pow(max(1.-vT,0.),1.4)*(.05+.05*uRain+10.*uFog),1.); }' })); m.frustumCulled = false; m.renderOrder = 4;
  m.put = (i, f, t, hue, r, a, sway) => { A.setXYZ(i, ...f); B.setXYZ(i, ...t); D.setXYZW(i, hue, r, a, sway); A.needsUpdate = B.needsUpdate = D.needsUpdate = true; }; list.forEach((b, i) => m.put(i, b.from, b.to, b.hue, b.r, 1, 1)); return m;
}
