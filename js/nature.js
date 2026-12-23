// Woods, yards and what lies past the edge of the map. Trees at a distance are
// flat cut-outs that turn to face you, which lets there be thousands.
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from './sky.js';
import { hash } from './kit.js';

// A small picture of the place, used to ask "what's at this spot?"
export function landMask(city, reach) {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }), k = N / (reach * 2), F = city.focus, P = p => [(p[0] - F[0] + reach) * k, (p[1] - F[1] + reach) * k];
  const path = pts => { pts.forEach((p, i) => { const q = P(p); i ? x.lineTo(...q) : x.moveTo(...q); }); }, fill = (list, col) => { x.fillStyle = col; for (const p of list || []) { x.beginPath(); path(p); x.closePath(); x.fill(); } };
  const line = (list, col, w) => { x.strokeStyle = col; x.lineCap = 'round'; for (const r of list) { x.beginPath(); path(r.pts); x.lineWidth = Math.max(1.5, w(r) * k); x.stroke(); } };
  x.fillStyle = city.kind === 'city' ? '#000' : '#400'; x.fillRect(0, 0, N, N); fill(city.parks, '#200'); fill(city.woods, '#f00');
  for (const b of city.buildings) if (!b.house && b.p.length) { x.strokeStyle = x.fillStyle = '#0f0'; x.lineJoin = 'round'; x.beginPath(); path(b.p); x.closePath(); x.lineWidth = apron(b) * 2 * k; x.stroke(); x.fill(); }
  fill(city.aprons, '#00f'); fill(city.water, '#00f'); line(city.roads, '#00f', r => r.w + (r.quiet ? 8 : 11)); line(city.runways || [], '#00f', r => r.w + 60);
  for (const b of city.buildings) { x.strokeStyle = x.fillStyle = '#00f'; x.beginPath(); path(b.p); x.closePath(); x.lineWidth = 6 * k; x.stroke(); x.fill(); }
  if (city.amp) { const q = P(city.amp.at); x.fillStyle = '#00f'; x.beginPath(); x.arc(q[0], q[1], 88 * k, 0, 7); x.fill(); } for (const m of city.marks || []) if (m.foot?.length > 2) { x.strokeStyle = x.fillStyle = '#00f'; x.beginPath(); path(m.foot); x.closePath(); x.lineWidth = 6 * k; x.stroke(); x.fill(); }
  const d = x.getImageData(0, 0, N, N).data; return p => { const q = P(p), i = Math.floor(q[0]), j = Math.floor(q[1]); if (i < 0 || j < 0 || i >= N || j >= N) return 'out'; const o = (j * N + i) * 4; return d[o + 2] > 90 ? 'no' : d[o + 1] > 90 ? 'lot' : d[o] > 200 ? 'wood' : d[o] > 50 ? 'yard' : d[o] > 20 ? 'park' : 'no'; };
}
// Shops and offices sit in their own paving and parking.
export const apron = b => { const xs = b.p.map(p => p[0]), zs = b.p.map(p => p[1]), s = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)); return Math.min(30, 5 + s * 0.28); };

export function woodland(city, reach, look, U) {
  const F = city.focus, A = [], green = city.kind !== 'city', put = (x, z, h, s) => A.push(x, z, h, s); let n = 0;
  if (green) {
    const step = 8.5, R = reach; const cells = []; for (let i = -R; i < R; i += step) for (let j = -R; j < R; j += step) { const k = n++, d = Math.hypot(i, j); if (d > R || (d > 650 && hash(k * 3 + 1) > 650 / d * 0.75)) continue; const p = [F[0] + i + hash(k) * step, F[1] + j + hash(k + 0.5) * step], w = look(p), odds = w === 'wood' ? 0.85 : w === 'yard' ? (city.kind === 'airport' ? 0.02 : 0.2) : w === 'park' ? 0.05 : 0; if (hash(k * 7 + 3) < odds) cells.push([d, p, w, k]); }
    cells.sort((a, b) => a[0] - b[0]).slice(0, 9500).forEach(([d, p, w, k]) => put(p[0], p[1], (w === 'wood' ? 13 : 8.5) + hash(k * 5) * 9, hash(k * 11)));
  }
  // A tree line where the map ends, unless this is a big city.
  if (green || city.simplified) for (let i = 0; i < 1500; i++) { const a = i / 1500 * 6.283 * 3, d = reach + (green ? -20 : 40) + Math.floor(i / 500) * 110 + hash(i * 3) * 100; put(F[0] + Math.cos(a) * d, F[1] + Math.sin(a) * d, 15 + hash(i * 5) * 10, hash(i * 11)); }
  if (!A.length) return null;
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.instanceCount = A.length / 4;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: `attribute vec4 iA; uniform float uTime,uWind; varying vec2 vQ; varying vec3 vWorld; flat varying float vS; void main(){ vec2 to=normalize(cameraPosition.xz-iA.xy), r=vec2(-to.y,to.x); float h=iA.z, w=h*(iA.w>.45?.3:.46); vQ=vec2(position.x,position.y); vS=iA.w; float sway=sin(uTime*1.1+iA.w*40.)*.012*uWind*position.y*position.y*h*.12; vWorld=vec3(iA.x+r.x*(position.x*w+sway),position.y*h,iA.y+r.y*(position.x*w+sway)); gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.); }`,
    fragmentShader: `precision highp float; varying vec2 vQ; varying vec3 vWorld; flat varying float vS; uniform float uSnow; ${FOG} float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
      void main(){ float x=vQ.x, y=vQ.y, s=vS*91., n=ns(vec2(x*5.+s,y*9.+s*1.7))*.6+ns(vec2(x*13.+s,y*22.))*.4, body; float pine=step(.45,vS);
        if(pine>.5){ float t=(y-.34)/.66; body=t<0.?-1.:(1.-t)*.95*(.62+.38*abs(sin(t*16.+s)))-abs(x)+(n-.5)*.62; } else { vec2 q=(vec2(x,(y-.62)*2.3)); body=.82-length(q*vec2(1.,1.06))+(n-.5)*.62; }
        float trunk=step(abs(x+sin(y*3.+s)*.02),pine>.5?.045:.05)*step(y,pine>.5?.7:.5); float cover=max(trunk,smoothstep(-.5,.5,body/max(fwidth(body),.0001))); if(cover<.04) discard;
        vec3 leaf=mix(vec3(.010,.022,.016),vec3(.022,.03,.014),fract(s*3.7)), c=body<0.?vec3(.018,.014,.012):leaf*(.45+1.1*n)*(.55+.75*y); c+=uGlow*(.012+.05*smoothstep(.22,.0,body)*step(0.,body))*(.4+y); c=mix(c,vec3(.19,.22,.28)*(.5+.6*n),uSnow*.75*step(0.,body)*smoothstep(.4,.8,n+y*.3)); gl_FragColor=vec4(applyFog(c,vWorld),cover); }`, alphaToCoverage: true })); m.frustumCulled = false; return m;
}

// Past the edge of a big city: more city, too far off to make out.
export function outskirts(city, reach) {
  if (city.kind !== 'city' || city.simplified) return []; const F = city.focus, h = city.buildings.reduce((a, b) => a + b.h, 0) / (city.buildings.length || 1), out = [];
  for (let i = 0; i < 620; i++) { const a = hash(i * 3) * 6.283, d = reach + 30 + hash(i * 5) * 420, x = F[0] + Math.cos(a) * d, z = F[1] + Math.sin(a) * d, w = 9 + hash(i * 7) * 13, l = 9 + hash(i * 9) * 16; out.push({ p: [[x - w, z - l], [x + w, z - l], [x + w, z + l], [x - w, z + l]], h: h * (0.5 + hash(i * 11) * 1.3), base: 0, far: 1 }); } return out;
}
