// Builds the buildings, streets, signs, traffic and hologram for one city.
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from './sky.js';

export const HUES = [[1.0, 0.16, 0.42], [0.08, 0.85, 0.95], [1.0, 0.55, 0.12], [0.25, 1.0, 0.62], [0.62, 0.35, 1.0]];
// A proper integer hash. The usual sin() trick lined the traffic up in rows.
const hash = n => { let h = Math.imul(Math.round(n * 8) + 0x9e3779b9 | 0, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); h = Math.imul(h ^ h >>> 16, 0x27d4eb2f); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
const area = p => p.reduce((a, q, i) => { const r = p[(i + 1) % p.length]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;

const WALL_V = /* glsl */`
attribute vec4 aWall;   // metres along the wall, height, wall length, building height
attribute vec3 aSeed;   // building seed, neon hue index (-1 for none), roof flag
varying vec2 vWall; flat varying vec2 vDim; flat varying vec3 vSeed; flat varying vec3 vN; varying vec3 vWorld;
void main(){ vWall=aWall.xy; vDim=aWall.zw; vSeed=aSeed; vWorld=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;

const WALL_F = /* glsl */`
precision highp float;
varying vec2 vWall; flat varying vec2 vDim; flat varying vec3 vSeed; flat varying vec3 vN; varying vec3 vWorld;
uniform float uTime,uLit,uWet; uniform vec3 uHue[5];
${FOG}
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 hue(float i){ int k=int(i+.5); return k==0?uHue[0]:k==1?uHue[1]:k==2?uHue[2]:k==3?uHue[3]:uHue[4]; }
void main(){
  float seed=vSeed.x, u=vWall.x, v=vWall.y, len=vDim.x, H=vDim.y;
  vec3 toCam=normalize(cameraPosition-vWorld);
  vec3 base=mix(vec3(.011,.016,.024),vec3(.026,.022,.026),fract(seed*5.3));
  vec3 col=base;
  if(vSeed.z>.5){
    col=base*.8+uGlow*(.03+.05*max(vN.y,0.)+.03*fract(vWorld.x*.13+seed));
    gl_FragColor=vec4(applyFog(col,vWorld),1.); return;
  }
  float fh=mix(3.0,3.8,fract(seed*3.7)), bay=mix(1.2,2.5,fract(seed*7.1));
  vec2 g=vec2(u/bay,(v-5.)/fh), id=floor(g), f=fract(g), w=fwidth(g);
  float style=fract(seed*13.7);
  vec2 lo=style<.35?vec2(.22,.26):style<.7?vec2(.04,.34):vec2(.07,.09), hi=style<.35?vec2(.78,.84):style<.7?vec2(.96,.86):vec2(.93,.93);
  vec2 m2=smoothstep(lo-w,lo+w,f)*(1.-smoothstep(hi-w,hi+w,f));
  float pane=m2.x*m2.y, mean=(hi.x-lo.x)*(hi.y-lo.y), far=smoothstep(.3,.85,max(w.x,w.y));
  // People switch lights on and off one window at a time.
  float r=h1(id+seed*91.), slot=floor(uTime/38.+r*9.), on=step(1.-uLit*mix(.3,1.25,fract(seed*17.)),h1(id+seed*31.+slot*.013*step(.86,r)));
  float litMean=clamp(uLit*mix(.3,1.25,fract(seed*17.)),0.,1.);
  float t=h1(id.yx+seed*7.);
  vec3 lamp=t<.62?vec3(1.,.62,.30):t<.88?vec3(.62,.82,1.):t<.95?vec3(1.,.22,.5):vec3(.1,.9,.95);
  float br=h1(id+3.7); br=.1+.62*br*br+.55*step(.93,br);
  // Blinds, a ceiling line and a bit of furniture, so rooms aren't flat cards.
  float blind=step(f.y,1.-.55*step(.6,h1(id+9.1))*h1(id+5.5)), room=(.45+.75*f.y)*(.35+.65*blind)*(1.-.35*smoothstep(.03,.0,abs(f.x-.5)));
  room*=1.-.45*step(f.y,.42)*step(.5,h1(vec2(floor(g.x*3.),id.y)));
  vec3 near=lamp*on*pane*room*br*1.05;
  vec2 cl=floor(g/vec2(5.,3.)); float cw=smoothstep(.5,.15,max(w.x/5.,w.y/3.)); vec3 avg=mix(vec3(.95,.62,.4),vec3(.55,.75,1.),step(.6,fract(seed*41.)))*mean*litMean*mix(.17,.02+.4*pow(h1(cl+seed*13.),2.2),cw);
  float body=step(5.,v)*step(v,H-1.2);
  col+=mix(near,avg,far)*body;
  // Dark glass catches the haze.
  float fres=pow(1.-max(dot(toCam,vN),0.),3.);
  col+=uGlow*(.05+.55*fres)*mix(pane,mean,far)*(1.-on*.7)*body;
  // Shopfronts and the glow that climbs up from the street.
  float shop=step(v,3.7)*step(.55,v), sid=floor(u/7.+seed*9.), sh=h1(vec2(sid,seed*51.));
  vec3 shopC=hue(floor(sh*5.)); float open=step(.42,sh)*smoothstep(0.,.35,fract(u/7.+seed*9.))*smoothstep(1.,.65,fract(u/7.+seed*9.));
  float su=fract(u/7.+seed*9.)*7., mull=smoothstep(.0,.05,abs(fract(su/1.75)-.5)*1.75-.04), shelf=.3+.45*smoothstep(3.8,2.2,v)+.5*h1(vec2(floor(su*7.),floor(v*3.)+sid))*step(v,2.3)*step(1.,v);
  col+=mix(vec3(1.,.7,.42),shopC,.5)*shop*open*mull*shelf*.62;
  col+=shopC*smoothstep(.09,.0,abs(v-4.25))*step(.42,sh)*1.7+shopC*exp(-abs(v-4.25)*1.6)*step(.42,sh)*.1;
  float side=sin(vWorld.x*.013+seed*3.)+cos(vWorld.z*.011-seed*2.);
  vec3 street=mix(uHue[0],mix(uHue[1],uHue[2],step(.6,fract(seed*23.))),smoothstep(-.6,.6,side));
  float pil=.45+.55*smoothstep(.0,.12,abs(fract(u/3.6+seed)-.5)-.06)*smoothstep(.0,.08,abs(v-1.1)-.03)*(.8+.2*h1(floor(vec2(u*.8,v*1.2))));
  col+=street*(exp(-v/9.)*.06*mix(pil,1.,smoothstep(4.,7.,v))+exp(-v/40.)*.014);
  // Neon tubing on roughly one building in six.
  if(vSeed.y>=0.){
    vec3 n=hue(vSeed.y); float hum=.9+.1*sin(uTime*9.+seed*50.);
    float e=min(u,len-u), top=abs(H-.7-v);
    float tube=smoothstep(.34,.1,e)*step(4.,v)+smoothstep(.34,.1,top);
    float halo=exp(-e*.55)*step(4.,v)*.16+exp(-top*.5)*.2;
    col+=n*(tube*2.3+halo*.7)*hum;
  }
  // Rain running down the walls.
  float run=h1(vec2(floor(u*3.),seed)); col*=1.+uWet*.35*smoothstep(.75,1.,run)*sin(v*2.+uTime*5.*run);
  gl_FragColor=vec4(applyFog(max(col,0.),vWorld),1.);
}`;

function buildingMesh(city, U) {
  const pos = [], nor = [], wall = [], seed = [], beacons = [];
  city.buildings.forEach((b, i) => {
    let p = b.p; if (area(p) < 0) p = p.slice().reverse();
    const s = hash(i + 1), tall = b.h > 45;
    const neon = hash(i + 77) < (tall ? 0.42 : 0.12) ? Math.floor(hash(i + 5) * 5) : -1;
    for (let k = 0; k < p.length; k++) {
      const a = p[k], c = p[(k + 1) % p.length], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz);
      if (L < 0.05) continue;
      const n = [dz / L, 0, -dx / L];
      const v = [[a, 0, 0], [c, b.h, L], [c, 0, L], [a, 0, 0], [a, b.h, 0], [c, b.h, L]];
      for (const [q, y, u] of v) { pos.push(q[0], y, q[1]); nor.push(...n); wall.push(u, y, L, b.h); seed.push(s, neon, 0); }
    }
    const shape = p.map(q => new THREE.Vector2(q[0], q[1]));
    for (const t of THREE.ShapeUtils.triangulateShape(shape, [])) for (const k of [t[0], t[2], t[1]]) {
      pos.push(p[k][0], b.h, p[k][1]); nor.push(0, 1, 0); wall.push(0, b.h, 1, b.h); seed.push(s, -1, 1);
    }
    // Rooftop plant: a few plain boxes so roofs don't look like cut paper.
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]), w = Math.max(...xs) - Math.min(...xs), d = Math.max(...zs) - Math.min(...zs), mx = (Math.max(...xs) + Math.min(...xs)) / 2, mz = (Math.max(...zs) + Math.min(...zs)) / 2;
    if (p.length === 4 && Math.min(w, d) > 11) for (let k = 0; k < 1 + hash(i + 31) * 3.4; k++) {
      const bw = 1.4 + hash(i * 5 + k) * 3, bd = 1.4 + hash(i * 6 + k) * 3, bh = 1.2 + hash(i * 7 + k) * 2.4, x = mx + (hash(i * 8 + k) - 0.5) * (w - bw - 4), z = mz + (hash(i * 9 + k) - 0.5) * (d - bd - 4);
      const c = [[x - bw, z - bd], [x + bw, z - bd], [x + bw, z + bd], [x - bw, z + bd]].map(q => [x + (q[0] - x) / 2, z + (q[1] - z) / 2]);
      const face = (v, n) => { for (const q of [v[0], v[2], v[1], v[0], v[3], v[2]]) { pos.push(...q); nor.push(...n); wall.push(0, 9, 1, 9); seed.push(s, -1, 1); } };
      for (let e = 0; e < 4; e++) { const a = c[e], f = c[(e + 1) % 4]; face([[a[0], b.h, a[1]], [f[0], b.h, f[1]], [f[0], b.h + bh, f[1]], [a[0], b.h + bh, a[1]]], [0, 0, 1]); }
      face(c.map(q => [q[0], b.h + bh, q[1]]), [0, 1, 0]);
    }
    if (b.h > 60) { const x = p.reduce((a, q) => a + q[0], 0) / p.length, z = p.reduce((a, q) => a + q[1], 0) / p.length; beacons.push(x, b.h + 1.5, z); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aWall', new THREE.Float32BufferAttribute(wall, 4));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 3));
  const m = new THREE.ShaderMaterial({ vertexShader: WALL_V, fragmentShader: WALL_F, uniforms: U, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
  return { mesh, beacons };
}

// The street plan is painted once into a texture: red is asphalt, green is
// paint, blue is planted ground.
function groundMap(city, half) {
  const N = 2048, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), k = N / (half * 2), [fx, fz] = city.focus;
  const P = p => [(p[0] - fx + half) * k, (p[1] - fz + half) * k];
  x.fillStyle = '#000'; x.fillRect(0, 0, N, N);
  x.globalCompositeOperation = 'lighter';
  x.fillStyle = 'rgb(0,0,255)';
  for (const r of city.parks || []) { const a = P([r[0], r[1]]), b = P([r[2], r[3]]); x.fillRect(a[0] + 9 * k, a[1] + 9 * k, b[0] - a[0] - 18 * k, b[1] - a[1] - 18 * k); }
  const path = r => { x.beginPath(); r.pts.forEach((p, i) => { const q = P(p); i ? x.lineTo(...q) : x.moveTo(...q); }); };
  x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = 'rgb(255,0,0)';
  for (const r of city.roads) { path(r); x.lineWidth = r.w * k; x.stroke(); }
  x.strokeStyle = 'rgb(0,200,0)'; x.lineCap = 'butt';
  for (const r of city.roads) { path(r); x.lineWidth = Math.max(1, 0.35 * k); x.setLineDash([3 * k, 5 * k]); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const SIGNS = ['NOODLES', 'OPEN LATE', 'HOTEL', 'PAWN', 'COFFEE', 'VINYL', 'TATTOO', 'DINER', 'KARAOKE', 'RADIO', 'BAR', 'LOANS', 'RAMEN', 'OAK CITY', '24 HRS', 'REPAIR'];
function signAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 1024); x.textAlign = 'center'; x.textBaseline = 'middle';
  SIGNS.forEach((t, i) => {
    const cx = (i % 2) * 512 + 256, cy = Math.floor(i / 2) * 128 + 64;
    let size = 78; x.font = `800 ${size}px Inter, sans-serif`;
    while (x.measureText(t).width > 420) x.font = `800 ${--size}px Inter, sans-serif`;
    x.shadowColor = '#fff'; x.shadowBlur = 16; x.strokeStyle = '#fff'; x.lineWidth = 3.2; x.strokeText(t, cx, cy + 4);
    x.shadowBlur = 5; x.lineWidth = 2.4; x.strokeText(t, cx, cy + 4);
    if (i % 3 === 0) { x.lineWidth = 4; x.strokeRect(cx - 236, cy - 52, 472, 104); }
    x.shadowBlur = 0;
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

function signs(city, U) {
  const pos = [], uv = [], col = [], ph = [], idx = [];
  const roadPts = city.roads.flatMap(r => r.pts.slice(1).map((p, i) => [r.pts[i], p, r.w]));
  const nearRoad = (x, z) => roadPts.some(([a, b, w]) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < w / 2 + 11;
  });
  let n = 0;
  const mid = b => Math.hypot(b.p[0][0] - city.focus[0], b.p[0][1] - city.focus[1]);
  city.buildings.slice().sort((a, b) => mid(a) - mid(b)).forEach((b, i) => {
    if (b.h < 9 || n > 620) return;
    let p = b.p; if (area(p) < 0) p = p.slice().reverse();
    p.forEach((a, k) => {
      const c = p[(k + 1) % p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), r = hash(i * 17 + k * 3 + 2);
      if (L < 9 || r > 0.5) return;
      const ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L, nx = uz, nz = -ux, at = L * (0.25 + hash(i + k) * 0.5);
      const cx = a[0] + ux * at, cz = a[1] + uz * at;
      if (!nearRoad(cx + nx * 4, cz + nz * 4)) return;
      const blade = r < 0.27, cell = Math.floor(hash(i * 3 + k) * SIGNS.length), h = HUES[Math.floor(hash(i + k * 9 + 4) * 5)];
      const long = blade ? 5 + hash(i) * Math.min(9, b.h * 0.4) : Math.min(L * 0.7, 6 + hash(i) * 7), short = long / 4;
      const y = Math.min(b.h - long / 2 - 1, blade ? 5.5 + long / 2 : 6.2 + hash(k + i) * Math.min(14, b.h - 9));
      const q = [];
      if (blade) for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) q.push([cx + nx * (0.5 + short / 2 + t * short / 2), y - s * long / 2, cz + nz * (0.5 + short / 2 + t * short / 2)]);
      else for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) q.push([cx + nx * 0.4 - ux * s * long / 2, y + t * short / 2, cz + nz * 0.4 - uz * s * long / 2]);
      const u0 = (cell % 2) / 2, v1 = 1 - Math.floor(cell / 2) / 8, v0 = v1 - 1 / 8, o = pos.length / 3;
      q.forEach(v => pos.push(...v)); uv.push(u0, v0, u0 + 0.5, v0, u0 + 0.5, v1, u0, v1);
      for (let j = 0; j < 4; j++) { col.push(...h); ph.push(hash(i * 5 + k)); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3); n++;
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, tSign: { value: signAtlas() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 color; attribute float aPh; varying vec3 vC; varying vec2 vUv; varying float vP; varying vec3 vWorld; void main(){ vC=color; vUv=uv; vP=aPh; vWorld=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `precision highp float; varying vec3 vC; varying vec2 vUv; varying float vP; varying vec3 vWorld; uniform sampler2D tSign; uniform float uTime; ${FOG}
      void main(){ float a=texture2D(tSign,vUv).r; float bad=step(.9,vP), fl=mix(1.,step(.35,fract(sin(floor(uTime*13.+vP*90.))*431.7)),bad*step(.55,fract(uTime*.21+vP)));
      vec3 c=mix(vC,vec3(1.),smoothstep(.75,1.,a)*.55)*a*2.1*fl; float d=length(cameraPosition-vWorld); gl_FragColor=vec4(c*exp(-d*uFog*.8),1.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; return mesh;
}

// Round lights that keep their size at any distance: lamps, cars, beacons.
const DOT_V = `attribute vec4 aCol; attribute vec3 aDir; attribute float aSize; varying vec4 vCol; varying float vFog; uniform float uPx,uTime,uFog;
void main(){ vec4 p=viewMatrix*vec4(position,1.); vec3 to=normalize(cameraPosition-position); float d=-p.z;
  vCol=aCol; if(dot(aDir,aDir)>.5){ float f=dot(aDir,to); vCol=mix(vec4(1.,.07,.05,.85),vec4(1.,.93,.82,1.),smoothstep(-.12,.12,f)); vCol.a*=.35+.65*abs(f); }
  if(aCol.a<0.){ vCol.a=pow(.5+.5*sin(uTime*2.4+position.x),6.)*1.4; }
  vFog=exp(-length(cameraPosition-position)*uFog*.75);
  gl_Position=projectionMatrix*p; gl_PointSize=clamp(aSize*uPx/d,1.5,uPx*.09); }`;
const DOT_F = `precision highp float; varying vec4 vCol; varying float vFog; void main(){ float r=length(gl_PointCoord-.5)*2.; float core=smoothstep(.34,.12,r), halo=pow(max(0.,1.-r),2.6)*.34; gl_FragColor=vec4(vCol.rgb*vCol.a*(core*2.2+halo)*vFog,1.); }`;
export function dots(n, U) {
  const g = new THREE.BufferGeometry(), mk = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
  const o = { position: mk('position', 3), aCol: mk('aCol', 4), aDir: mk('aDir', 3), aSize: mk('aSize', 1) };
  const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: DOT_V, fragmentShader: DOT_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 3; return Object.assign(p, { a: o });
}

function lamps(city, beacons, U) {
  const list = [];
  for (const r of city.roads) for (let i = 1; i < r.pts.length; i++) {
    const [a, b] = [r.pts[i - 1], r.pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 6) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    for (let d = 14, k = 0; d < L - 8 && list.length < 900; d += 27, k++) { const s = k % 2 ? 1 : -1, o = r.w / 2 + 1.2; list.push([a[0] + ux * d - uz * o * s, 7.2, a[1] + uz * d + ux * o * s]); }
  }
  const n = list.length, p = dots(n + beacons.length / 3, U);
  list.forEach((q, i) => { p.a.position.setXYZ(i, ...q); hash(i) < 0.75 ? p.a.aCol.setXYZW(i, 1, 0.56, 0.22, 0.95) : p.a.aCol.setXYZW(i, 0.6, 0.85, 1, 0.9); p.a.aSize.setX(i, 2.6); });
  for (let i = 0; i < beacons.length / 3; i++) { p.a.position.setXYZ(n + i, beacons[i * 3], beacons[i * 3 + 1], beacons[i * 3 + 2]); p.a.aCol.setXYZW(n + i, 1, 0.08, 0.06, -1); p.a.aSize.setX(n + i, 5); }
  return p;
}

// A low wedge with a cabin, in 24 triangles.
function carShape() {
  const a = new THREE.BoxGeometry(4.3, 0.62, 1.82), b = new THREE.BoxGeometry(2.3, 0.5, 1.6); b.translate(-0.25, 0.61, 0);
  for (const [g, y, k, z] of [[a, 0.3, 0.97, 0.94], [b, 0.8, 0.62, 0.8]]) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > y) { p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * z); } }
  const g = new THREE.BufferGeometry(), A = a.toNonIndexed(), B = b.toNonIndexed();
  for (const k of ['position']) g.setAttribute(k, new THREE.Float32BufferAttribute([...A.attributes[k].array, ...B.attributes[k].array], 3));
  g.computeVertexNormals(); return g;
}

// Cars follow the streets. A few lanes of traffic fly the same routes higher up.
class Traffic {
  constructor(city, U) {
    this.routes = city.roads.map(r => {
      const seg = []; let L = 0;
      for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) continue; seg.push({ a, ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l, l, at: L }); L += l; }
      return { seg, L, w: r.w };
    }).filter(r => r.L > 60);
    const total = this.routes.reduce((s, r) => s + r.L, 0);
    this.cars = []; this.max = Math.min(300, Math.round(total / 38));
    for (let i = 0; i < this.max; i++) {
      let t = hash(i * 3 + 1) * total, r = this.routes[0]; for (const q of this.routes) { if ((t -= q.L) <= 0) { r = q; break; } }
      const fly = i % 6 === 5;
      this.cars.push({ r, d: hash(i * 7) * r.L, dir: hash(i * 11) < 0.5 ? 1 : -1, v: (fly ? 22 : 8) * (0.7 + hash(i * 13) * 0.6), y: fly ? 46 + Math.floor(hash(i * 19) * 3) * 13 + hash(i * 23) * 7 : 0.5, lane: hash(i * 29) * 4, fly });
    }
    this.dots = dots(this.max * 2, U);
    this.body = new THREE.InstancedMesh(carShape(), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vWorld,vL,vN; varying float vId; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vWorld=w.xyz; vL=position; vN=mat3(instanceMatrix)*normal; vId=float(gl_InstanceID); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `precision highp float; varying vec3 vWorld,vL,vN; varying float vId; ${FOG} void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vWorld); float f=pow(1.-max(dot(n,v),0.),3.), glass=step(.42,vL.y)*step(vL.y,.86);
        vec3 paint=mix(vec3(.02,.024,.03),vec3(.05,.02,.024),step(.7,fract(vId*.37))); vec3 c=paint*(1.-glass)+uGlow*(.05*max(n.y,0.)+.3*f+.05*glass); float bar=step(.12,vL.y)*step(vL.y,.27);
        c+=vec3(1.4,.06,.05)*bar*step(vL.x,-2.12)+vec3(1.3,1.2,1.05)*bar*step(2.12,vL.x)*step(.45,abs(vL.z)); gl_FragColor=vec4(applyFog(c,vWorld),1.); }` }), this.max);
    this.body.frustumCulled = false; this.m = new THREE.Matrix4();
  }
  update(dt, level) {
    const n = Math.round(this.max * level), { position, aDir, aSize, aCol } = this.dots.a;
    this.cars.forEach((c, i) => {
      c.d += c.v * c.dir * dt; if (c.d > c.r.L) c.d -= c.r.L; if (c.d < 0) c.d += c.r.L;
      const s = c.r.seg.find(q => c.d <= q.at + q.l) || c.r.seg[c.r.seg.length - 1], t = c.d - s.at, side = c.fly ? 5.5 + c.lane : c.r.w * 0.24;
      const dx = s.ux * c.dir, dz = s.uz * c.dir, x = s.a[0] + s.ux * t - dz * side, z = s.a[1] + s.uz * t + dx * side, on = i < n;
      for (let k = 0; k < 2; k++) {
        const o = (k ? 1 : -1) * 0.72, j = i * 2 + k;
        position.setXYZ(j, x - dz * o, on ? c.y + 0.2 : -50, z + dx * o); aDir.setXYZ(j, dx, 0, dz); aSize.setX(j, c.fly ? 1.7 : 1.25); aCol.setXYZW(j, 1, 1, 1, 1);
      }
      this.m.set(dx, 0, -dz, x, 0, 1, 0, on ? c.y : -50, dz, 0, dx, z, 0, 0, 0, 1); this.body.setMatrixAt(i, this.m);
    });
    position.needsUpdate = aDir.needsUpdate = aSize.needsUpdate = aCol.needsUpdate = this.body.instanceMatrix.needsUpdate = true;
  }
}

// Raleigh is the City of Oaks, so its hologram is one. Every city gets its name.
function hologram(city, U) {
  const g = new THREE.Group(), oak = city.name === 'Raleigh', top = oak ? 96 : Math.max(...city.buildings.filter(b => Math.hypot(b.p[0][0], b.p[0][1]) < 120).map(b => b.h), 30) + 45;
  g.position.set(0, top, 0);
  const uniforms = { ...U, uTop: { value: top } };
  if (oak) {
    const pts = []; let s = 7; const R = () => ((s = (s * 48271) % 2147483647) / 2147483647);
    const grow = (p, d, len, r, lvl) => {
      const n = Math.ceil(len * (lvl < 2 ? 16 : 7));
      for (let i = 0; i < n; i++) { const t = i / n, a = R() * 6.283, k = r * (1 - t * 0.4); pts.push([p[0] + d[0] * len * t + Math.cos(a) * k, p[1] + d[1] * len * t, p[2] + d[2] * len * t + Math.sin(a) * k, 0]); }
      const e = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len];
      if (lvl > 4) { for (let i = 0; i < 9; i++) pts.push([e[0] + (R() - 0.5) * 6.5, e[1] + (R() - 0.35) * 4.6, e[2] + (R() - 0.5) * 6.5, 1]); return; }
      const kids = lvl === 0 ? 5 : 3;
      for (let i = 0; i < kids; i++) { const a = i / kids * 6.283 + R(), sp = 0.62 + R() * 0.45, v = [d[0] * 0.6 + Math.cos(a) * sp, Math.max(0.16, d[1] * 0.62 + R() * 0.12), d[2] * 0.6 + Math.sin(a) * sp], l = Math.hypot(...v); grow(e, v.map(q => q / l), len * (0.68 + R() * 0.14), r * 0.52, lvl + 1); }
    };
    grow([0, -26, 0], [0, 1, 0], 14, 1.9, 0);
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(p => p.slice(0, 3)), 3)); b.setAttribute('aLeaf', new THREE.Float32BufferAttribute(pts.map(p => p[3]), 1));
    const tree = new THREE.Points(b, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aLeaf; uniform float uTime,uPx,uFog; varying vec3 vC; void main(){ vec3 p=position; float slice=floor(p.y*.9), gl=step(.985,fract(sin(slice*7.1+floor(uTime*8.))*43758.5)); p.x+=gl*2.4; p.xz+=sin(uTime*.7+p.y*.2)*.25*aLeaf;
        vec4 w=modelMatrix*vec4(p,1.), v=viewMatrix*w; vC=mix(vec3(1.,.5,.2),vec3(.1,.95,.8),aLeaf)*(.42+.3*sin(p.y*2.6-uTime*3.))*exp(-length(v.xyz)*uFog*.5); gl_Position=projectionMatrix*v; gl_PointSize=clamp(.42*uPx/-v.z,1.2,5.); }`,
      fragmentShader: 'precision highp float; varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5); if(r>.5) discard; gl_FragColor=vec4(vC*.3,1.); }' }));
    tree.frustumCulled = false; tree.renderOrder = 4; g.add(tree);
  }
  const c = document.createElement('canvas'); c.width = 2048; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 2048, 128); x.fillStyle = '#fff'; x.font = '800 92px Inter, sans-serif'; x.textBaseline = 'middle';
  const word = city.name.toUpperCase().slice(0, 18), rep = Math.max(1, Math.floor(2048 / (x.measureText(word).width + 90)));
  for (let i = 0; i < rep; i++) x.fillText(word, i * 2048 / rep + 40, 68);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = THREE.RepeatWrapping;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(31, 31, 6.2, 72, 1, true), new THREE.ShaderMaterial({ uniforms: { ...uniforms, tT: { value: tex } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; varying float vF; uniform float uFog; void main(){ vUv=uv; vec4 v=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*normal); vF=smoothstep(-.1,.35,dot(n,normalize(-v.xyz)))*exp(-length(v.xyz)*uFog*.5); gl_Position=projectionMatrix*v; }',
    fragmentShader: 'precision highp float; varying vec2 vUv; varying float vF; uniform sampler2D tT; uniform float uTime; void main(){ float a=texture2D(tT,vUv).r*(.7+.3*sin(vUv.y*60.-uTime*6.)); float e=smoothstep(.04,.0,min(vUv.y,1.-vUv.y)); gl_FragColor=vec4(vec3(.25,.92,1.)*(a*.95+e*.5)*vF,1.); }' }));
  ring.position.y = oak ? -20 : 0; ring.renderOrder = 4; ring.frustumCulled = false; g.add(ring);
  g.userData.ring = ring; return g;
}

export function buildCity(city, U) {
  const root = new THREE.Group(), { mesh, beacons } = buildingMesh(city, U), half = 900;
  const traffic = new Traffic(city, U), holo = hologram(city, U);
  root.add(mesh, signs(city, U), lamps(city, beacons, U), traffic.body, traffic.dots, holo);
  return { root, traffic, holo, map: groundMap(city, half), half, dispose() { root.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); this.map.dispose(); } };
}
