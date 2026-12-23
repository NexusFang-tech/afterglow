// Real landmark models, from the CC0 Landmarks collection by Alex Wohlbruck
// (github.com/alexwohlbruck/landmarks). Read, placed on the map, relit for the
// night and merged into a single mesh.
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from './sky.js';

const PIN = '6a3a7f6d422deca54af7e26caf8a2d8adc302404', FROM = `https://raw.githubusercontent.com/alexwohlbruck/landmarks/${PIN}/models/`;
const here = p => new URL('../landmarks/' + p, import.meta.url);

// Just enough of the glTF format for these models: one buffer, no textures.
export function readGlb(buf) {
  const d = new DataView(buf); if (d.getUint32(0, true) !== 0x46546c67) throw new Error('Not a model file');
  const n = d.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), bin = 28 + n;
  const TYPE = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array, 5121: Uint8Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const read = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = TYPE[a.componentType], k = SIZE[a.type], at = bin + (v.byteOffset || 0) + (a.byteOffset || 0), tight = k * T.BYTES_PER_ELEMENT, step = v.byteStride || tight, out = new T(a.count * k);
    if (step === tight) out.set(new T(buf.slice(at, at + a.count * tight))); else for (let q = 0; q < a.count; q++) out.set(new T(buf.slice(at + q * step, at + q * step + tight)), q * k);
    return out;
  };
  const parts = [];
  const walk = (i, m) => {
    const o = j.nodes[i], l = new THREE.Matrix4(); if (o.matrix) l.fromArray(o.matrix); else l.compose(new THREE.Vector3(...(o.translation || [0, 0, 0])), new THREE.Quaternion(...(o.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(o.scale || [1, 1, 1]))); l.premultiply(m);
    if (o.mesh !== undefined) for (const p of j.meshes[o.mesh].primitives) {
      if (p.mode !== undefined && p.mode !== 4) continue; const mt = j.materials?.[p.material] || {}, c = mt.pbrMetallicRoughness?.baseColorFactor || [0.6, 0.6, 0.6, 1], P = read(p.attributes.POSITION);
      parts.push({ m: l, P, N: p.attributes.NORMAL === undefined ? null : read(p.attributes.NORMAL), F: p.attributes._FLOODLIGHT === undefined ? null : read(p.attributes._FLOODLIGHT), I: p.indices === undefined ? Uint32Array.from({ length: P.length / 3 }, (_, q) => q) : read(p.indices), c, name: (mt.name || '').toLowerCase() });
    }
    (o.children || []).forEach(q => walk(q, l));
  };
  j.scenes[j.scene || 0].nodes.forEach(i => walk(i, new THREE.Matrix4())); return parts;
}

let packed, index;
async function bundle() {
  if (packed) return packed; const buf = await (await fetch(here('raleigh.bin'))).arrayBuffer(), n = new DataView(buf).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  return (packed = list.map(l => ({ ...l, load: async () => buf.slice(4 + n + l.at, 4 + n + l.at + l.len) })));
}
async function world() { return (index ||= (await (await fetch(here('world.json'))).json()).map(([id, lat, lon, turn, scale, name]) => ({ id, lat, lon, turn, scale, name, load: async () => { const r = await fetch(FROM + id + '.glb'); if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); } }))); }

// Landmarks within reach of a place, nearest first, with their models read in.
export async function landmarksNear(place, reach = 1100, most = 45) {
  const kx = 111320 * Math.cos(place.lat * Math.PI / 180), kz = 110574, all = [];
  for (const get of [bundle, world]) try { all.push(...await get()); } catch { /* carry on without them */ }
  const near = all.map(l => ({ ...l, x: (l.lon - place.lon) * kx, z: (place.lat - l.lat) * kz })).filter(l => Math.hypot(l.x, l.z) < reach).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, most);
  const got = await Promise.all(near.map(async l => { try { return { ...l, parts: readGlb(await l.load()) }; } catch { return null; } }));
  return got.filter(Boolean).map(l => {
    const a = l.turn * Math.PI / 180, ca = Math.cos(a) * l.scale, sa = Math.sin(a) * l.scale, at = new THREE.Matrix4().set(ca, 0, -sa, l.x, 0, l.scale, 0, 0, sa, 0, ca, l.z, 0, 0, 0, 1), v = new THREE.Vector3(), pts = []; let top = 0;
    for (const p of l.parts) { p.m = at.clone().multiply(p.m); for (let i = 0; i < p.P.length; i += 3) { v.fromArray(p.P, i).applyMatrix4(p.m); top = Math.max(top, v.y); if (v.y < 8) pts.push([v.x, v.z]); } }
    return { ...l, top, foot: hull(pts) };
  });
}

// Outline of the ground floor, so nothing else gets built on top of it.
function hull(pts) {
  const p = pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = q => { const h = []; for (const r of q) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], r) <= 0) h.pop(); h.push(r); } h.pop(); return h; };
  return p.length < 3 ? p : [...half(p), ...half(p.slice().reverse())];
}
export const inside = (p, poly, pad = 0) => {
  let s = 0; const n = poly.length; if (n < 3) return false;
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, k = ((p[0] - a[0]) * dz - (p[1] - a[1]) * dx) / l; if (k > pad) s = 1; }
  return !s;
};

const V = /* glsl */`attribute vec4 aTint; attribute vec4 aInfo; varying vec3 vWorld,vN; varying vec4 vT; varying float vFl; flat varying vec3 vI;
void main(){ vWorld=position; vN=normal; vT=aTint; vFl=aInfo.x; vI=aInfo.yzw; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const F = /* glsl */`precision highp float; varying vec3 vWorld,vN; varying vec4 vT; varying float vFl; flat varying vec3 vI; uniform float uTime,uLit,uWet; uniform vec3 uHue[5]; ${FOG}
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){ vec3 n=normalize(vN), to=normalize(cameraPosition-vWorld); if(dot(n,to)<0.) n=-n; float kind=vI.x, top=vI.y, seed=vI.z, y=vWorld.y; vec3 base=vT.rgb;
  int k=int(floor(fract(seed*3.1)*5.)); vec3 hue=k==0?uHue[0]:k==1?uHue[1]:k==2?uHue[2]:k==3?uHue[3]:uHue[4];
  float low=1.-smoothstep(34.,60.,top), fres=pow(max(1.-max(dot(n,to),0.),0.),3.), up=max(n.y,0.); vec3 c;
  if(kind>1.5){ c=base*2.2; }
  else if(kind>.5){
    vec2 t=normalize(vec2(-n.z,n.x)+1e-4); float u=dot(vWorld.xz,t), bay=mix(1.6,3.,fract(seed*7.3)), fh=3.7; vec2 g=vec2(u/bay+seed*17.,y/fh), id=floor(g), f=fract(g), w=fwidth(g); float far=smoothstep(.35,1.,max(w.x,w.y));
    float dir=floor(atan(n.z,n.x)*2.+.5), want=clamp(uLit*mix(.45,.9,fract(seed*17.))+low*.18,0.,.95), on=step(1.-want,h1(id+dir*7.+seed*31.+floor(uTime/45.+h1(id)*9.)*.013));
    float br=.16+.5*pow(h1(id+3.7),2.)+.4*step(.92,h1(id+1.7)), fr=mix(smoothstep(.0,.05,f.x)*smoothstep(1.,.95,f.x)*smoothstep(.0,.06,f.y),.9,low), room=(.5+.6*f.y)*(1.-.4*step(f.y,.35)*step(.5,h1(id+5.)));
    float ht=h1(id.yx+seed*7.); vec3 lamp=ht<.72?vec3(1.,.63,.31):ht<.93?vec3(.62,.82,1.):vec3(.15,.9,.95);
    c=vec3(.012,.017,.024)+mix(lamp*on*br*fr*room*1.15,vec3(.95,.66,.42)*want*.26,far)+uGlow*(.06+.6*fres)*(1.-on*.6*(1.-far));
  } else {
    // Low, older buildings are floodlit from the ground. Towers get a lit crown.
    float wall=1.-up, flood=max(vFl*low,low*.62*exp(-y/17.)*wall)*(.72+.28*sin(dot(vWorld.xz,vec2(.7,.9))+seed*9.)*exp(-y/7.));
    float crown=(1.-low)*smoothstep(top*.82,top,y)*wall; vec3 warm=vec3(1.,.72,.44);
    c=base*(vec3(.022,.027,.034)+uGlow*(.035+.09*up)); c+=base*warm*flood*(.3+.7*wall)*.5; c+=mix(base,vec3(1.),.4)*hue*crown*.34;
    c+=base*hue*exp(-y/7.)*.12*wall+uGlow*fres*.06; c*=1.+uWet*.2*sin(y*3.+uTime*4.)*step(.8,h1(vec2(floor(dot(vWorld.xz,vec2(3.,2.))),seed)));
  }
  gl_FragColor=vec4(applyFog(max(c,0.),vWorld),1.); }`;

export function landmarkMesh(list, U) {
  let n = 0, m = 0; for (const l of list) for (const p of l.parts) { n += p.P.length / 3; m += p.I.length; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tint = new Uint8Array(n * 4), info = new Float32Array(n * 4), idx = new Uint32Array(m), v = new THREE.Vector3(), R = new THREE.Matrix3(); let o = 0, q = 0;
  list.forEach((l, li) => { for (const p of l.parts) {
    const kind = /neon/.test(p.name) || p.emit ? 2 : /window|glass|glaz/.test(p.name) ? 1 : 0, C = p.c.map(c => Math.round(Math.min(1, c) * 255)), cnt = p.P.length / 3; R.getNormalMatrix(p.m);
    for (let i = 0; i < cnt; i++) {
      v.fromArray(p.P, i * 3).applyMatrix4(p.m).toArray(pos, (o + i) * 3); (p.N ? v.fromArray(p.N, i * 3) : v.set(0, 1, 0)).applyMatrix3(R).normalize().toArray(nor, (o + i) * 3);
      tint.set([C[0], C[1], C[2], 255], (o + i) * 4); info.set([p.F ? p.F[i] : 0, kind, l.top, (li * 0.6180339 + 0.21) % 1], (o + i) * 4);
    }
    for (let i = 0; i < p.I.length; i++) idx[q + i] = p.I[i] + o; o += cnt; q += p.I.length;
  } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true)); g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: V, fragmentShader: F, side: THREE.DoubleSide })); mesh.frustumCulled = false; return mesh;
}
