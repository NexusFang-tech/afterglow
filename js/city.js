// Builds the buildings, streets, signs, traffic and hologram for one city.
import * as THREE from '../vendor/three.module.min.js';
import { FOG } from './sky.js';
import { amphitheater } from './amp.js';
import { HUES, hash, dots } from './kit.js';
import { node, junctions } from './net.js';
import { furniture, people, parked, trees, Traffic, Metal } from './street.js';
import { paving } from './paving.js';
import { Survey, tidy, mend, soften, measure } from './survey.js';
import { landMask, woodland, outskirts, apron } from './nature.js';
import { airport } from './airport.js';
import { landmarkMesh, inside } from './landmarks.js';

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
  float hall=step(vSeed.y,-2.5), home=step(vSeed.y,-1.5)*(1.-hall);
  vec3 base=mix(vec3(.011,.016,.024),vec3(.026,.022,.026),fract(seed*5.3));
  vec3 col=base;
  if(vSeed.z>.5){
    col=base*.8+uGlow*(.03+.05*max(vN.y,0.)+.03*fract(vWorld.x*.13+seed));
    gl_FragColor=vec4(applyFog(col,vWorld),1.); return;
  }
  float fh=mix(3.0,3.8,fract(seed*3.7)), bay=mix(1.2,2.5,fract(seed*7.1));
  if(home>.5){ fh=2.9; bay=2.7; } if(hall>.5){ fh=max(H-1.6,3.); bay=2.2; }
  vec2 g=vec2(u/bay,(v-mix(mix(5.,.55,home),.4,hall))/fh), id=floor(g), f=fract(g), w=fwidth(g);
  float style=fract(seed*13.7);
  vec2 lo=style<.35?vec2(.22,.26):style<.7?vec2(.04,.34):vec2(.07,.09), hi=style<.35?vec2(.78,.84):style<.7?vec2(.96,.86):vec2(.93,.93);
  if(home>.5){ lo=vec2(.3,.24); hi=vec2(.7,.8); } if(hall>.5){ lo=vec2(.03,.02); hi=vec2(.97,.98); }
  vec2 m2=smoothstep(lo-w,lo+w,f)*(1.-smoothstep(hi-w,hi+w,f));
  float pane=m2.x*m2.y, mean=(hi.x-lo.x)*(hi.y-lo.y), far=smoothstep(.3,.85,max(w.x,w.y));
  // People switch lights on and off one window at a time.
  float r=h1(id+seed*91.), slot=floor(uTime/38.+r*9.), on=step(1.-uLit*mix(.3,1.25,fract(seed*17.)),h1(id+seed*31.+slot*.013*step(.86,r)));
  float litMean=clamp(uLit*mix(.3,1.25,fract(seed*17.)),0.,1.);
  float t=h1(id.yx+seed*7.);
  vec3 lamp=t<.62?vec3(1.,.62,.30):t<.88?vec3(.62,.82,1.):t<.95?vec3(1.,.22,.5):vec3(.1,.9,.95);
  lamp=mix(lamp,vec3(1.,.6,.28),home*step(.12,h1(id+2.2)));
  float br=h1(id+3.7); br=.1+.62*br*br+.55*step(.93,br);
  // Blinds, a ceiling line and a bit of furniture, so rooms aren't flat cards.
  float blind=step(f.y,1.-.55*step(.6,h1(id+9.1))*h1(id+5.5)), room=(.45+.75*f.y)*(.35+.65*blind)*(1.-.35*smoothstep(.03,.0,abs(f.x-.5)));
  // Curtains drawn part way, a lamp somewhere, now and then someone at the glass.
  float cu=h1(id+7.7)*.32, crisp=1.-smoothstep(.04,.16,max(w.x,w.y)); room*=mix(1.,.62+.38*smoothstep(lo.x+cu,lo.x+cu+.03,f.x)*smoothstep(hi.x-cu,hi.x-cu-.03,f.x),step(.4,h1(id+4.4)));
  vec2 lp=(f-vec2(.25+.5*h1(id+6.1),.42))*vec2(bay,fh); room+=.5*exp(-dot(lp,lp)*5.)*step(.55,h1(id+2.9));
  vec2 pp=(f-vec2(.3+.4*h1(id+8.3),.12))*vec2(bay,fh); float who=min(length((pp-vec2(0.,1.32))*vec2(1.,.85))-.13,max(abs(pp.x)-.24+.1*smoothstep(.7,1.2,pp.y),pp.y-1.16)); room*=1.-.8*smoothstep(.03,-.03,who)*step(.9,h1(id+1.9))*crisp;
  vec3 near=lamp*on*pane*room*br*1.05;
  vec2 cl=floor(g/vec2(5.,3.)); float cw=smoothstep(.5,.15,max(w.x/5.,w.y/3.)); vec3 avg=mix(vec3(.95,.62,.4),vec3(.55,.75,1.),step(.6,fract(seed*41.)))*mean*litMean*mix(.17,.02+.4*pow(h1(cl+seed*13.),2.2),cw);
  float body=step(mix(mix(5.,.55,home),.4,hall),v)*step(v,H-mix(1.2,.3,home))*mix(1.,step(1.2,u)*step(u,len-1.2),home); near*=mix(1.,1.7,home); if(hall>.5){ float flr=smoothstep(.06,.02,abs(fract(v/4.6)-.5)-.44), ppl=step(.7,h1(vec2(floor(u*1.3),floor(v/4.6))))*step(fract(v/4.6),.38); near=vec3(1.,.8,.56)*pane*(.13+.2*exp(-abs(fract(v/4.6)-.86)*9.)+.05*h1(id))*(1.-.5*flr)*(1.-.45*ppl)*1.5; litMean=.55; }
  col+=mix(near,avg,far)*body;
  // Dark glass catches the haze.
  float fres=pow(1.-max(dot(toCam,vN),0.),3.);
  col+=uGlow*(.05+.55*fres)*mix(pane,mean,far)*(1.-on*.7)*body;
  // Shopfronts and the glow that climbs up from the street.
  float shop=step(v,3.7)*step(.55,v), sid=floor(u/7.+seed*9.), sh=h1(vec2(sid,seed*51.));
  vec3 shopC=hue(floor(sh*5.)); float open=(1.-home)*(1.-hall)*step(.42,sh)*smoothstep(0.,.35,fract(u/7.+seed*9.))*smoothstep(1.,.65,fract(u/7.+seed*9.));
  float su=fract(u/7.+seed*9.)*7., mull=smoothstep(.0,.05,abs(fract(su/1.75)-.5)*1.75-.04), px=fwidth(u)+fwidth(v), sharp=1.-smoothstep(.05,.3,px);
  // Behind the glass: ceiling lights, a back wall, a display and a few customers.
  float shelf=.34+.3*smoothstep(1.,3.6,v), pt=u/1.45+seed*3.; vec2 sp=vec2((fract(pt)-.5)*1.45,v-3.35); shelf+=.75*exp(-dot(sp,sp)*9.)+.16*exp(-sp.x*sp.x*2.6)*smoothstep(1.2,3.3,v);
  float bar=smoothstep(.03,-.03,v-(1.02+.25*step(.5,fract(sh*9.)))); shelf*=1.-.42*bar; float row=step(.55,fract(sh*17.)); shelf*=1.-row*.3*sharp*smoothstep(.05,.02,abs(fract((v-1.3)/.52)-.5)*.52)*step(1.3,v)*step(v,2.9);
  float cx=floor(u/1.3+seed*5.), cr=h1(vec2(cx,seed*77.)); vec2 cp=vec2((fract(u/1.3+seed*5.)-.5)*1.3+(cr-.5)*.5,v-.55); float body2=min(length(cp-vec2(0.,1.6))-.12,max(abs(cp.x)-.2-.05*smoothstep(1.4,1.1,cp.y),abs(cp.y-.72)-.72)); shelf*=1.-.78*smoothstep(.04,-.04,body2)*step(.72,cr)*sharp;
  col+=mix(vec3(1.,.7,.42),shopC,.5)*shop*open*mull*shelf*.62;
  col+=(1.-home)*(1.-hall)*(shopC*smoothstep(.09,.0,abs(v-4.25))*step(.42,sh)*1.7+shopC*exp(-abs(v-4.25)*1.6)*step(.42,sh)*.1);
  // A porch light by the front door.
  vec2 pl=vec2(u-len*.5,v-2.3); col+=home*step(.3,fract(seed*29.))*vec3(1.,.62,.32)*(exp(-dot(pl,pl)*.35)*.22+smoothstep(.16,.05,length(pl))*1.6)*step(len,13.);
  float side=sin(vWorld.x*.013+seed*3.)+cos(vWorld.z*.011-seed*2.);
  vec3 street=mix(uHue[0],mix(uHue[1],uHue[2],step(.6,fract(seed*23.))),smoothstep(-.6,.6,side));
  float pil=.45+.55*smoothstep(.0,.12,abs(fract(u/3.6+seed)-.5)-.06)*smoothstep(.0,.08,abs(v-1.1)-.03);
  col+=(1.-home*.7)*street*(exp(-v/9.)*.036*mix(pil,1.,smoothstep(4.,7.,v))+exp(-v/40.)*.014);
  // It's December: some people string lights along the eaves.
  float xm=home*step(fract(seed*37.),.5), bulb=fract(u/.55)-.5; vec3 xc=fract(seed*71.)<.45?vec3(1.,.72,.36):hue(mod(floor(u/.55),5.)); float xd=length(vec2(bulb*.55,H-.12-v)); col+=xm*xc*(smoothstep(.13,.04,xd)*2.2*(1.-smoothstep(.2,.7,fwidth(u/.55)))+exp(-abs(H-.12-v)*2.6)*.16);
  // Brick, block or panel, picked out by the street lamps.
  float mat=fract(seed*61.); vec2 bk=mat<.6?vec2(u/.42,v/.15):vec2(u/1.9,v/.95); bk.x+=.5*mod(floor(bk.y),2.)*step(mat,.6); vec2 bf=fract(bk), bw=fwidth(bk); float nr=1.-smoothstep(.25,.8,max(bw.x,bw.y)); float joint=1.-min(smoothstep(0.,.08+bw.x,min(bf.x,1.-bf.x)),smoothstep(0.,.12+bw.y,min(bf.y,1.-bf.y))); vec3 stuff=mat<.36?vec3(.16,.065,.045):mat<.6?vec3(.13,.1,.075):mat<.8?vec3(.11,.11,.115):vec3(.085,.095,.11);
  stuff*=mix(1.,(.72+.5*h1(floor(bk)))*(1.-.5*joint),nr); float lampX=.55+.45*cos((vWorld.x+vWorld.z)*.233); vec3 wash=vec3(1.,.62,.34)*exp(-max(v-3.,0.)/6.5)*(.3+.7*lampX); col+=stuff*wash*(1.-pane*body*(1.-far))*(1.-open*step(v,3.7))*.62;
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
    const y0 = b.base || 0;
    let p = b.p; if (area(p) < 0) p = p.slice().reverse();
    const id = b.look !== undefined ? Math.floor(b.look * 9999) : i; const s = hash(id + 1), tall = b.h > 45;
    const neon = b.house ? -2 : b.hall ? -3 : b.far ? -1 : hash(id + 77) < (tall ? 0.42 : 0.12) ? Math.floor(hash(id + 5) * 5) : -1;
    const holes = (b.holes || []).map(q => area(q) > 0 ? q.slice().reverse() : q);
    for (const ring of [p, ...holes]) for (let k = 0; k < ring.length; k++) {
      const a = ring[k], c = ring[(k + 1) % ring.length], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz);
      if (L < 0.05) continue;
      const n = [dz / L, 0, -dx / L];
      const v = [[a, y0, 0], [c, b.h, L], [c, y0, L], [a, y0, 0], [a, b.h, 0], [c, b.h, L]];
      const o = (i % 7) * 0.014; for (const [q, y, u] of v) { pos.push(q[0] - n[0] * o, y, q[1] - n[2] * o); nor.push(...n); wall.push(u, y, L, b.h); seed.push(s, neon, 0); }
    }
    if (y0 > 2) { const V = q => q.map(v => new THREE.Vector2(v[0], v[1])), all = [p, ...holes].flat(); for (const t of THREE.ShapeUtils.triangulateShape(V(p), holes.map(V))) for (const k of t) { pos.push(all[k][0], y0, all[k][1]); nor.push(0, -1, 0); wall.push(0, b.h, 1, b.h); seed.push(s, -1, 1); } }
    if (b.legs) p.forEach((a, k) => { const c = p[(k + 1) % p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), N = Math.max(1, Math.round(L / 9)); for (let q = 0; q < N; q++) { const x = a[0] + (c[0] - a[0]) * q / N, z = a[1] + (c[1] - a[1]) * q / N; if (city.sv.road(x, z, -0.5)) continue; const o = 0.35, R = [[x - o, z - o], [x + o, z - o], [x + o, z + o], [x - o, z + o]]; R.forEach((e, w) => { const f = R[(w + 1) % 4]; for (const v of [[e, 0], [f, y0], [f, 0], [e, 0], [e, y0], [f, y0]]) { pos.push(v[0][0], v[1], v[0][1]); nor.push(0, 0, 1); wall.push(0, 9, 1, 9); seed.push(s, -1, 1); } }); } });
    if (b.house && gable(p, b.h, s)) return;
    const V2 = q => q.map(v => new THREE.Vector2(v[0], v[1])), flat = [p, ...holes].flat();
    for (const t of THREE.ShapeUtils.triangulateShape(V2(p), holes.map(V2))) for (const k of [t[0], t[2], t[1]]) {
      pos.push(flat[k][0], b.h, flat[k][1]); nor.push(0, 1, 0); wall.push(0, b.h, 1, b.h); seed.push(s, -1, 1);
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
  // A pitched roof along the longer side, with a small overhang.
  function gable(p, h, s) {
    let best = null; for (let k = 0; k < p.length; k++) { const a = p[k], c = p[(k + 1) % p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (!best || L > best.L) best = { L, u: [(c[0] - a[0]) / L, (c[1] - a[1]) / L] }; }
    const u = best.u, w = [-u[1], u[0]], U0 = p.map(q => q[0] * u[0] + q[1] * u[1]), W0 = p.map(q => q[0] * w[0] + q[1] * w[1]), a = Math.min(...U0), b = Math.max(...U0), c = Math.min(...W0), d = Math.max(...W0); if (Math.abs(area(p)) < (b - a) * (d - c) * 0.6) return false;
    const o = 0.45, m = (c + d) / 2, rise = Math.min(4.2, (d - c) * 0.42), P = (i, j, y) => [i * u[0] + j * w[0], y, i * u[1] + j * w[1]], put = (v, n) => { for (const q of v) { pos.push(...q); nor.push(...n); wall.push(0, h, 1, h); seed.push(s, -1, 1); } };
    for (const [j, sg] of [[c - o, -1], [d + o, 1]]) { const e = P(a - o, j, h - 0.25), f = P(b + o, j, h - 0.25), g = P(b + o, m, h + rise), i = P(a - o, m, h + rise), k = Math.hypot(rise, m - c), n = [w[0] * sg * rise / k, (m - c) / k, w[1] * sg * rise / k]; put([e, f, g, e, g, i], n); }
    for (const [i, sg] of [[a, -1], [b, 1]]) put([P(i, c, h), P(i, d, h), P(i, m, h + rise)], [u[0] * sg, 0, u[1] * sg]); return true;
  }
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
  const N = half > 1000 ? 3072 : 2048, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), k = N / (half * 2), [fx, fz] = city.focus;
  const P = p => [(p[0] - fx + half) * k, (p[1] - fz + half) * k];
  x.fillStyle = '#000'; x.fillRect(0, 0, N, N);
  if (city.simplified) { x.fillStyle = 'rgb(0,0,235)'; x.fillRect(0, 0, N, N); x.strokeStyle = x.fillStyle = '#000'; x.lineJoin = 'round'; x.lineWidth = 16 * k; for (const b of city.buildings) if (!b.house) { x.beginPath(); b.p.forEach((v, i) => { const q = P(v); i ? x.lineTo(...q) : x.moveTo(...q); }); x.closePath(); x.stroke(); x.fill(); } }
  if (city.kind && city.kind !== 'city') {
    x.fillStyle = 'rgb(0,0,235)'; x.fillRect(0, 0, N, N); x.lineJoin = 'round'; // grass, with paving around shops and offices, and driveways
    const shape = p => { x.beginPath(); p.forEach((v, i) => { const q = P(v); i ? x.lineTo(...q) : x.moveTo(...q); }); x.closePath(); };
    for (const b of city.buildings) if (!b.house) { x.strokeStyle = x.fillStyle = 'rgb(205,0,0)'; shape(b.p); x.lineWidth = apron(b) * 2 * k; x.stroke(); x.fill(); } for (const b of city.buildings) if (!b.house) { x.strokeStyle = x.fillStyle = '#000'; shape(b.p); x.lineWidth = 7 * k; x.stroke(); }
    x.strokeStyle = 'rgb(120,0,0)'; x.lineCap = 'butt'; for (const d of city.drives || []) { x.beginPath(); x.moveTo(...P(d[0])); x.lineTo(...P(d[1])); x.lineWidth = 3.4 * k; x.stroke(); }
    x.fillStyle = 'rgb(225,0,0)'; x.strokeStyle = x.fillStyle; x.lineWidth = 56 * k; for (const a of city.aprons || []) { shape(a); x.stroke(); x.fill(); }
  }
  x.globalCompositeOperation = 'lighter';
  x.fillStyle = 'rgb(0,0,255)';
  if (!city.kind || city.kind === 'city') for (const r of [...(city.parks || []), ...(city.woods || [])]) { x.beginPath(); r.forEach((p, i) => { const q = P(p); i ? x.lineTo(...q) : x.moveTo(...q); }); x.fill(); }
  const fill = (list, c) => { x.globalCompositeOperation = 'source-over'; x.fillStyle = c; x.beginPath(); for (const r of list || []) { r.forEach((p, i) => { const q = P(p); i ? x.lineTo(...q) : x.moveTo(...q); }); x.closePath(); } x.fill('evenodd'); };
  fill(city.water, 'rgb(255,0,255)');
  x.globalCompositeOperation = 'source-over'; x.fillStyle = 'rgb(0,0,235)'; for (const b of city.buildings) if (b.house) { const q = P(b.p[0]); x.beginPath(); x.arc(q[0], q[1], 17 * k, 0, 7); x.fill(); }
  const path = r => { x.beginPath(); r.pts.forEach((p, i) => { const q = P(p); i ? x.lineTo(...q) : x.moveTo(...q); }); };
  x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#000'; for (const r of city.roads) { path(r); x.lineWidth = (r.w + (r.quiet ? 5 : 9)) * k; x.stroke(); } x.strokeStyle = 'rgb(255,0,0)';
  for (const r of city.roads) { path(r); x.lineWidth = r.w * k; x.stroke(); }
  x.globalCompositeOperation = 'lighter'; x.strokeStyle = 'rgb(0,200,0)'; x.lineCap = 'butt';
  x.strokeStyle = 'rgb(255,0,0)'; x.setLineDash([]); for (const r of city.runways || []) { path(r); x.lineWidth = r.w * k; x.stroke(); }
  x.strokeStyle = 'rgb(0,220,0)'; for (const r of city.runways || []) { if (r.w < 30) continue; path(r); x.lineWidth = 1.2 * k; x.setLineDash([30 * k, 20 * k]); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const SIGNS = ['NOODLES', 'OPEN LATE', 'HOTEL', 'PAWN', 'COFFEE', 'VINYL', 'TATTOO', 'DINER', 'KARAOKE', 'RADIO', 'LOANS', 'RAMEN', '24 HRS', 'REPAIR', 'BOOKS', 'LAUNDRY'];

// One texture holds every word in town. Text is added as signs ask for it.
class Atlas {
  constructor() { this.c = document.createElement('canvas'); this.c.width = this.c.height = 2048; this.x = this.c.getContext('2d'); this.x.fillStyle = '#000'; this.x.fillRect(0, 0, 2048, 2048); this.x.textAlign = 'center'; this.x.textBaseline = 'middle'; this.at = new Map(); this.px = 260; this.py = 0; this.row = 132; const g = this.x.createRadialGradient(64, 64, 0, 64, 64, 63); for (let i = 0; i <= 8; i++) { const k = i / 8, v = Math.round(255 * (1 - k) ** 2.2); g.addColorStop(k, `rgb(${v},${v},${v})`); } this.x.fillStyle = g; this.x.fillRect(0, 0, 128, 128); this.x.fillStyle = '#fff'; this.x.fillRect(134, 4, 120, 120); }
  word(text, plain, wrap) {
    const k = text + '|' + plain + wrap; if (this.at.has(k)) return this.at.get(k); const x = this.x, size = plain ? 40 : wrap ? 52 : 62; x.font = `800 ${size}px Inter, "Noto Sans", sans-serif`;
    let lines = [text]; if (wrap && x.measureText(text).width > 200) { const w = text.split(' '); lines = ['']; for (const q of w) { const l = lines[lines.length - 1]; if (l && x.measureText(l + ' ' + q).width > 250) lines.push(q); else lines[lines.length - 1] = l ? l + ' ' + q : q; } lines = lines.slice(0, 3); }
    const w = Math.min(1000, Math.ceil(Math.max(...lines.map(l => x.measureText(l).width)) + (plain ? 20 : 48))), h = Math.ceil(lines.length * size * 1.06 + (plain ? 14 : 36));
    if (this.px + w > 2048) { this.px = 0; this.py += this.row + 4; this.row = 0; } if (this.py + h > 2048) return null;
    const X = this.px, Y = this.py; this.px += w + 4; this.row = Math.max(this.row, h); x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
    lines.forEach((l, i) => { const cy = Y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.06 + size * 0.05; if (plain) { x.fillStyle = '#fff'; x.fillText(l, X + w / 2, cy); } else if (wrap) { x.shadowColor = '#fff'; x.shadowBlur = 7; x.fillStyle = '#c8c8c8'; x.fillText(l, X + w / 2, cy); x.shadowBlur = 0; } else { x.shadowColor = '#fff'; x.shadowBlur = 14; x.strokeStyle = '#fff'; x.lineWidth = 2.8; x.strokeText(l, X + w / 2, cy); x.shadowBlur = 4; x.strokeText(l, X + w / 2, cy); x.shadowBlur = 0; } });
    if (wrap) { x.strokeStyle = '#fff'; x.lineWidth = 5; x.shadowColor = '#fff'; x.shadowBlur = 8; x.strokeRect(X + 8, Y + 8, w - 16, h - 16); x.shadowBlur = 0; } x.restore();
    const o = { u0: X / 2048, u1: (X + w) / 2048, v0: 1 - (Y + h) / 2048, v1: 1 - Y / 2048, a: w / h }; this.at.set(k, o); return o;
  }
}

class Signs {
  constructor() { this.t = new Atlas(); this.p = []; this.uv = []; this.c = []; this.ph = []; this.i = []; }
  quad(q, w, turn, color, ph) { const o = this.p.length / 3; q.forEach(v => this.p.push(...v)); const c = [[w.u0, w.v0], [w.u1, w.v0], [w.u1, w.v1], [w.u0, w.v1]]; for (let k = 0; k < 4; k++) { this.uv.push(...c[(k + turn) % 4]); this.c.push(...color); this.ph.push(ph); } this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  // A pool of light on the pavement, and a plain glowing tube.
  pool(x, z, r, c) { const s = 2048; this.quad([[x - r, 0.19, z + r], [x + r, 0.19, z + r], [x + r, 0.19, z - r], [x - r, 0.19, z - r]], { u0: 0, u1: 128 / s, v0: 1 - 128 / s, v1: 1 }, 0, c, 0); }
  tube(a, b, h, c) { const s = 2048; this.quad([a, b, [b[0], b[1] + h, b[2]], [a[0], a[1] + h, a[2]]], { u0: 150 / s, u1: 240 / s, v0: 1 - 110 / s, v1: 1 - 20 / s }, 0, c, 0); }
  // A flat sign facing `face`, reading the right way round from the front.
  add({ text, x, y, z, face, h, max = 99, color, glow = 1, plain = false, wrap = false, both = false, ph = 0.2 }) {
    const w = this.t.word(text, plain, wrap); if (!w) return 0; let W = h * w.a, H = h; if (W > max) { H *= max / W; W = max; } const c = color.map(v => v * glow);
    for (const s of both ? [1, -1] : [1]) { const f = [face[0] * s, face[1] * s], r = [f[1], -f[0]], P = (i, j) => [x + r[0] * W / 2 * i + f[0] * 0.03, y + H / 2 * j, z + r[1] * W / 2 * i + f[1] * 0.03]; this.quad([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], w, 0, c, ph); } return W;
  }
  // A tall sign with its word running up it, readable from both sides.
  blade(text, x, z, y, face, h, out, color, ph) { const w = this.t.word(text, false, false); if (!w) return; const W = h / w.a; for (const s of [1, -1]) { const f = [face[0] * s, face[1] * s], r = [f[1], -f[0]], cx = x + out[0] * (0.4 + W / 2) + f[0] * 0.03, cz = z + out[1] * (0.4 + W / 2) + f[1] * 0.03, P = (i, j) => [cx + r[0] * W / 2 * i, y + h / 2 * j, cz + r[1] * W / 2 * i]; this.quad([P(1, -1), P(1, 1), P(-1, 1), P(-1, -1)], w, 0, color, ph); } }
  mesh(U) {
    const g = new THREE.BufferGeometry(), t = new THREE.CanvasTexture(this.t.c); t.anisotropy = 4; g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(this.ph, 1)); g.setIndex(this.i);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, tSign: { value: t } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: `attribute vec3 color; attribute float aPh; varying vec3 vC; varying vec2 vUv; varying float vP; varying vec3 vWorld; void main(){ vC=color; vUv=uv; vP=aPh; vWorld=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: `precision highp float; varying vec3 vC; varying vec2 vUv; varying float vP; varying vec3 vWorld; uniform sampler2D tSign; uniform float uTime; ${FOG}
        void main(){ float a=texture2D(tSign,vUv).r; float bad=step(.9,vP), fl=mix(1.,step(.35,fract(sin(floor(uTime*13.+vP*90.))*431.7)),bad*step(.55,fract(uTime*.21+vP)));
        vec3 c=mix(vC,vec3(max(vC.r,max(vC.g,vC.b))),smoothstep(.75,1.,a)*.55)*a*2.1*fl; float d=length(cameraPosition-vWorld); gl_FragColor=vec4(c*exp(-d*uFog*.8),1.); }`,
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; return mesh;
  }
}

// Find the wall a venue's front door is on: look from the street towards it.
function facades(city) {
  const cell = 40, G = new Map(), R = []; city.buildings.forEach(b => { if (b.base > 3) return; let p = b.p; if (area(p) < 0) p = p.slice().reverse(); p.forEach((a, k) => { const c = p[(k + 1) % p.length], key = Math.round((a[0] + c[0]) / 2 / cell) + ',' + Math.round((a[1] + c[1]) / 2 / cell); G.has(key) || G.set(key, []); G.get(key).push([a, c, b]); }); });
  for (const r of city.roads) for (let i = 1; i < r.pts.length; i++) R.push([r.pts[i - 1], r.pts[i], r.w]);
  return at => {
    let q = null, qd = 70; for (const [a, b, w] of R) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))), p = [a[0] + dx * t, a[1] + dz * t], d = Math.hypot(p[0] - at[0], p[1] - at[1]) - w * 0.3; if (d < qd) { qd = d; q = p; } } if (!q) return null;
    const dx = at[0] - q[0], dz = at[1] - q[1], D = Math.hypot(dx, dz) || 1, ux = dx / D, uz = dz / D; let hit = null, best = D + 28;
    for (let x = -2; x < 3; x++) for (let z = -2; z < 3; z++) for (const [a, c, b] of G.get((Math.round(at[0] / cell) + x) + ',' + (Math.round(at[1] / cell) + z)) || []) { const ex = c[0] - a[0], ez = c[1] - a[1], det = ux * ez - uz * ex; if (Math.abs(det) < 1e-6) continue; const t = ((a[0] - q[0]) * ez - (a[1] - q[1]) * ex) / det, m = ((a[0] - q[0]) * uz - (a[1] - q[1]) * ux) / det; if (t > 3 && t < best && m > 0 && m < 1) { const L = Math.hypot(ex, ez), n = [ez / L, -ex / L]; if (n[0] * ux + n[1] * uz > -0.3) continue; best = t; hit = { p: [q[0] + ux * t, q[1] + uz * t], n, h: b.h, L, a, c }; } }
    return hit;
  };
}

function putSigns(city, S, venues) {
  const roadPts = city.roads.flatMap(r => r.pts.slice(1).map((p, i) => [r.pts[i], p, r.w])), F = city.focus, taken = [];
  for (const v of venues) {
    let y = v.h > 7.5 ? 5.1 : 4.3; while (taken.some(t => Math.hypot(t[0] - v.p[0], t[1] - v.p[1]) < 5 && Math.abs(t[2] - y) < 1.6)) y += 1.75; if (y > Math.max(8, v.h + 1)) continue; taken.push([...v.p, y]);
    const side = [-v.n[1], v.n[0]], W = S.t.word(v.name, false, true); if (!W) break; const h = 2, w = Math.min(4.2, h * W.a), hw = v.bar ? 4.4 : 2.6, k = v.bar ? 1 : 0.5;
    const e = i => [v.p[0] + v.n[0] * 0.3 - side[0] * i, 3.9, v.p[1] + v.n[1] * 0.3 - side[1] * i]; S.tube(e(-hw), e(hw), 0.12, v.hue); S.pool(v.p[0] + v.n[0] * 3, v.p[1] + v.n[1] * 3, 9, v.hue.map(c => c * 0.34 * k)); S.pool(v.p[0] + v.n[0] * 1.6, v.p[1] + v.n[1] * 1.6, 5, [0.3 * k, 0.17 * k, 0.08 * k]);
    S.add({ text: v.name, x: v.p[0] + v.n[0] * (0.5 + w / 2), y, z: v.p[1] + v.n[1] * (0.5 + w / 2), face: side, h, max: 4.2, color: v.hue, glow: v.bar ? 0.85 : 0.65, wrap: true, both: true, ph: hash(v.p[0]) * 0.95 });
  }
  const nearRoad = (x, z) => roadPts.some(([a, b, w]) => { const dx = b[0] - a[0], dz = b[1] - a[1]; if (Math.min(a[0], b[0]) - 30 > x || Math.max(a[0], b[0]) + 30 < x || Math.min(a[1], b[1]) - 30 > z || Math.max(a[1], b[1]) + 30 < z) return false; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < w / 2 + 11; });
  let n = 0; const mid = b => Math.hypot(b.p[0][0] - F[0], b.p[0][1] - F[1]);
  city.buildings.filter(b => !b.house && b.h >= 9 && !(b.base > 0) && mid(b) < 560).sort((a, b) => mid(a) - mid(b)).forEach((b, i) => {
    if (n > 420) return; let p = b.p; if (area(p) < 0) p = p.slice().reverse();
    p.forEach((a, k) => {
      const c = p[(k + 1) % p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), r = hash(i * 17 + k * 3 + 2); if (L < 9 || r > 0.42) return;
      const u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], o = [u[1], -u[0]], at = L * (0.25 + hash(i + k) * 0.5), x = a[0] + u[0] * at, z = a[1] + u[1] * at; if (!nearRoad(x + o[0] * 4, z + o[1] * 4) || taken.some(t => Math.hypot(t[0] - x, t[1] - z) < 9)) return;
      const hue = HUES[Math.floor(hash(i + k * 9 + 4) * 5)], word = SIGNS[Math.floor(hash(i * 3 + k) * SIGNS.length)], ph = hash(i * 5 + k);
      if (r < 0.24) { const h = 4.5 + hash(i) * Math.min(8, b.h * 0.4); S.blade(word, x, z, Math.min(b.h - h / 2 - 1, 5.5 + h / 2), u, h, o, hue, ph); } else S.add({ text: word, x: x + o[0] * 0.35, y: 6 + hash(k + i) * Math.min(12, b.h - 9), z: z + o[1] * 0.35, face: o, h: 1.5 + hash(i) * 1.4, max: L * 0.7, color: hue, ph }); n++;
    });
  });
}

// Raleigh is the City of Oaks, so its hologram is one. Every city gets its name.
function hologram(city, U) {
  const g = new THREE.Group(), oak = city.name === 'Raleigh', top = oak ? 96 : Math.max(...city.buildings.filter(b => Math.hypot(b.p[0][0], b.p[0][1]) < 120).map(b => b.h), 30) + 45;
  g.position.set(city.holo?.[0] || 0, top, city.holo?.[1] || 0);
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
  const word = (city.ring || city.name).toUpperCase().slice(0, 18), rep = Math.max(1, Math.floor(2048 / (x.measureText(word).width + 90)));
  for (let i = 0; i < rep; i++) x.fillText(word, i * 2048 / rep + 40, 68);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = THREE.RepeatWrapping;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(31, 31, 6.2, 72, 1, true), new THREE.ShaderMaterial({ uniforms: { ...uniforms, tT: { value: tex } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; varying float vF; uniform float uFog; void main(){ vUv=uv; vec4 v=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*normal); vF=smoothstep(-.1,.35,dot(n,normalize(-v.xyz)))*exp(-length(v.xyz)*uFog*.5); gl_Position=projectionMatrix*v; }',
    fragmentShader: 'precision highp float; varying vec2 vUv; varying float vF; uniform sampler2D tT; uniform float uTime; void main(){ float a=texture2D(tT,vUv).r*(.7+.3*sin(vUv.y*60.-uTime*6.)); float e=smoothstep(.04,.0,min(vUv.y,1.-vUv.y)); gl_FragColor=vec4(vec3(.25,.92,1.)*(a*.95+e*.5)*vF,1.); }' }));
  ring.position.y = oak ? -20 : 0; ring.renderOrder = 4; ring.frustumCulled = false; g.add(ring);
  g.userData.ring = ring; return g;
}

// A driveway for every house that's near its street.
function driveways(city) {
  const out = []; for (const b of city.buildings) { if (!b.house || Math.abs(area(b.p)) < 70) continue; const c = [b.p.reduce((a, q) => a + q[0], 0) / b.p.length, b.p.reduce((a, q) => a + q[1], 0) / b.p.length]; if (Math.hypot(c[0] - city.focus[0], c[1] - city.focus[1]) > 700) continue; let best = null, d = 42;
    for (const r of city.roads) { if (r.w > 14) continue; for (let i = 1; i < r.pts.length; i++) { const p = r.pts[i - 1], q = r.pts[i]; if (Math.min(p[0], q[0]) - 45 > c[0] || Math.max(p[0], q[0]) + 45 < c[0] || Math.min(p[1], q[1]) - 45 > c[1] || Math.max(p[1], q[1]) + 45 < c[1]) continue; const dx = q[0] - p[0], dz = q[1] - p[1], t = Math.max(0, Math.min(1, ((c[0] - p[0]) * dx + (c[1] - p[1]) * dz) / (dx * dx + dz * dz || 1))), e = [p[0] + dx * t, p[1] + dz * t], l = Math.hypot(e[0] - c[0], e[1] - c[1]); if (l < d) { d = l; best = { e, w: r.w }; } } }
    if (!best) continue; const u = [(c[0] - best.e[0]) / d, (c[1] - best.e[1]) / d], s = hash(c[0]) < 0.5 ? -1 : 1, o = Math.min(6.5, Math.sqrt(Math.abs(area(b.p))) * 0.36) * s, n = [-u[1] * o, u[0] * o]; out.push([[best.e[0] + n[0], best.e[1] + n[1]], [c[0] + n[0], c[1] + n[1]], u, best.w, d]); } return out;
}

export function buildCity(src, U, landmarks = []) {
  if (!src.kind) src = { ...src, kind: 'city' };
  const F = src.focus, reach = src.reach || 900, near = p => Math.hypot(p[0] - F[0], p[1] - F[1]) < reach + 150;
  const marks = landmarks.filter(l => Math.hypot(l.x - F[0], l.z - F[1]) < reach + 500), covered = p => marks.some(l => inside(p, l.foot, 1.5)) || (src.amp && Math.hypot(p[0] - src.amp.at[0], p[1] - src.amp.at[1]) < 72);
  const mid = p => [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length];
  // Where there's a real model, the plain block that stood in for it goes.
  const buildings = src.buildings.filter(b => { const m = mid(b.p); return near(m) && !covered(m) && !b.p.some(covered) && !marks.some(l => l.foot.some(q => inside(q, area(b.p) < 0 ? b.p.slice().reverse() : b.p, -1))); });
  const solid = tidy(buildings), S0 = new Survey(solid), fixed = mend(src.roads.filter(r => r.pts.some(near)).map(r => ({ ...r, lvl: r.lvl || 0 })), S0), sv = new Survey(solid); // again, now some buildings are lifted
  const roads = measure(soften(node(fixed)), sv, src.simplified ? 4.8 : 3.2, src.kind); sv.setRoads(roads); const city = { ...src, marks, buildings: solid.concat(outskirts({ ...src, buildings: solid }, reach)), roads, sv }, net = junctions(roads);
  const wall = facades(city), venues = (src.venues || []).filter(v => near(v.at)).sort((a, b) => b.bar - a.bar).map((v, i) => { const w = wall(v.at); return w && { ...v, ...w, hue: HUES[Math.floor(hash(v.at[0] + v.at[1]) * 5)] }; }).filter(Boolean).slice(0, 90);
  if (city.kind === 'suburb') city.drives = driveways(city); const look = landMask(city, reach), M = new Metal(); let gate = null;
  const root = new THREE.Group(), S = new Signs(), { mesh, beacons } = buildingMesh(city, U); for (const l of marks) if (l.top > 60) beacons.push(l.x, l.top + 1.5, l.z);
  putSigns(city, S, venues); const street = furniture(city, net, beacons, U, s => S.add(s), (...a) => S.pool(...a), venues, sv), crowd = people(city, venues, U, sv), onRoad = p => sv.road(p[0], p[1], -4.8), wood = trees(city, p => covered(p) || onRoad(p) || sv.hit(p[0], p[1], 2), U);
  const flat = paving(city, net, U, sv); root.add(...flat); const traffic = new Traffic(city, net, U, sv), holo = hologram(city, U); root.add(mesh, ...street, crowd, ...traffic.body, traffic.dots, holo); if (wood) root.add(wood); const still = parked(city, net, U, look, sv); if (still) root.add(...still);
  const far = woodland(city, reach, look, U); if (far) root.add(far); if (city.kind === 'airport') { const port = airport(city, U, S, M); gate = port.gate; root.add(...port, M.mesh(U)); }
  if (marks.length) root.add(landmarkMesh(marks, U)); if (src.amp) root.add(...amphitheater(src.amp, U, s => S.add(s)));
  if (src.runways?.length) root.add(runwayLights(src.runways, F, U)); root.add(S.mesh(U));
  return { root, flat, gate, posts: street.posts, parked: still, runways: node((src.runways || []).map(r => ({ ...r, lvl: 0 }))), traffic, holo, crowd, venues, marks, roads, buildings: solid, sv, mended: { buildings: buildings.length - solid.length, lifted: fixed.lifted, ended: fixed.ended }, map: groundMap(city, reach), half: reach, dispose() { root.traverse(o => { o.geometry?.dispose(); o.material?.uniforms?.tSign?.value?.dispose(); o.material?.dispose?.(); }); this.map.dispose(); } };
}

function runwayLights(list, F, U) {
  const at = []; for (const r of list) for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / (L || 1), (b[1] - a[1]) / (L || 1)]; for (let d = 0; d < L; d += r.w > 30 ? 30 : 24) for (const s of [-1, 1]) at.push([a[0] + u[0] * d - u[1] * s * r.w / 2, a[1] + u[1] * d + u[0] * s * r.w / 2, r.w > 30]); }
  for (const r of list) if (r.w < 40) for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = 0; d < L; d += 15) at.push([a[0] + (b[0] - a[0]) * d / L, a[1] + (b[1] - a[1]) * d / L, 2]); }
  at.sort((a, b) => Math.hypot(a[0] - F[0], a[1] - F[1]) - Math.hypot(b[0] - F[0], b[1] - F[1])); const n = Math.min(at.length, 5200), p = dots(n, U); at.slice(0, n).forEach(([x, z, big], i) => { if (big === 2) { p.a.position.setXYZ(i, x, 0.12, z); p.a.aCol.setXYZW(i, 0.08, 1, 0.42, 0.85); p.a.aSize.setX(i, 0.8); return; } p.a.position.setXYZ(i, x, 0.5, z); big ? p.a.aCol.setXYZW(i, 1, 0.9, 0.7, 0.9) : p.a.aCol.setXYZW(i, 0.12, 0.35, 1, 1); p.a.aSize.setX(i, 1.3); }); return p;
}
