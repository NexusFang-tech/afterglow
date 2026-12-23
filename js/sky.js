// Everything in the air and underfoot: haze, clouds, rain, snow, planes, and
// the wet ground that mirrors it all.
import * as THREE from '../vendor/three.module.min.js';

// Shared by every material, so the whole city sits in the same air.
export const FOG = /* glsl */`
uniform float uFog,uFlash; uniform vec3 uGlow,uZenith,uHorizon;
vec3 applyFog(vec3 c, vec3 w){
  vec3 d=w-cameraPosition; float l=length(d), up=d.y/max(l,.001);
  float f=1.-exp(-l*uFog*(1.+.9*exp(-max(w.y,0.)/45.)));
  vec3 haze=mix(uHorizon,uZenith,clamp(up*1.6+.12,0.,1.));
  return mix(c,haze*(1.+uFlash*2.5),f)+uFlash*.05*uGlow;
}`;

const NOISE = /* glsl */`
float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*ns(p); p=p*2.03+17.; a*=.5; } return s; }`;

export function makeSky(U) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 20), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww; }',
    fragmentShader: `precision highp float; varying vec3 vD; uniform float uTime,uCloud,uFlash; uniform vec3 uGlow,uZenith,uHorizon; ${NOISE}
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); vec3 c=mix(uHorizon,uZenith,smoothstep(0.,.55,y));
        vec2 q=d.xz/(y+.14)*1.3; float n=fb(q+uTime*.006), k=smoothstep(.78-uCloud*.5,1.02-uCloud*.32,n+.18);
        c=mix(c,mix(uZenith*1.3,uHorizon*.9+uGlow*.1,fb(q*2.1-uTime*.004)),k*smoothstep(.02,.2,y)*.85);
        vec2 sc=d.xz/(d.y+.35)*170., so=fract(sc)-.5; float sh=hs(floor(sc)), st=step(.9972,sh)*smoothstep(.24,.06,length(so))*(.35+.65*fract(sh*917.))*1.5*(1.-k)*smoothstep(.5,.15,uCloud)*smoothstep(.12,.5,y); c+=vec3(.7,.8,1.)*st*.5;
        vec3 mo=normalize(vec3(-.45,.42,.55)); float md=dot(d,mo); c+=vec3(1.,.86,.7)*(smoothstep(.9993,.9996,md)*.9+pow(max(md,0.),420.)*.16)*(1.-k)*(1.-uCloud*.8);
        c+=uFlash*(.25+k)*vec3(.62,.72,1.)*.8; gl_FragColor=vec4(c,1.); }`,
  }));
  m.frustumCulled = false; m.renderOrder = -1; return m;
}

export function makeGround(U) {
  const G = { ...U, tMap: { value: null }, tMirror: { value: null }, uHalf: { value: 900 }, uWild: { value: 0 }, uFocus: { value: new THREE.Vector2() }, uMirror: { value: new THREE.Matrix4() } };
  const g = new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: G,
    vertexShader: 'varying vec3 vWorld; varying vec4 vM; uniform mat4 uMirror; void main(){ vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz; vM=uMirror*w; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `precision highp float; varying vec3 vWorld; varying vec4 vM; uniform sampler2D tMap,tMirror; uniform float uHalf,uWild,uTime,uWet,uSnow,uRain; uniform vec2 uFocus; ${FOG} ${NOISE}
      float ring(vec2 p,float t){ vec2 i=floor(p),f=fract(p)-.5; float r=hs(i), a=fract(t+r); vec2 o=(vec2(hs(i+3.),hs(i+7.))-.5)*.5; float d=length(f-o); return smoothstep(.05,.0,abs(d-a*.42))*(1.-a)*step(.45,hs(i+floor(t+r))); }
      void main(){ vec2 p=vWorld.xz; vec3 s=texture2D(tMap,(p-uFocus+uHalf)/(2.*uHalf)).rgb; float sea=s.r*s.b; s.rb-=sea; vec2 e=abs(p-uFocus)/uHalf; float inb=step(max(e.x,e.y),.995); s=mix(vec3(0.,0.,uWild),s,inb);
        float dist=length(cameraPosition-vWorld), near=exp(-dist/55.);
        float n=fb(p*.9), pud=mix(smoothstep(.52,.66,fb(p*.085+3.))*uWet,1.,sea), road=s.r;
        vec3 c=mix(vec3(.034,.037,.043)*(.8+.2*step(.04,min(fract(p.x*.5),fract(p.y*.5)))),vec3(.013,.015,.019),road)*(.6+.8*n)*(.75+.5*hs(floor(p*18.))*near+.25*(1.-near));
        c=mix(c,mix(vec3(.010,.021,.014),vec3(.02,.03,.016),fb(p*.05+7.))*(.7+.6*n+.35*hs(floor(p*11.))*near),s.b); c+=vec3(.5,.42,.26)*s.g*.17*(.4+.6*n);
        c=mix(c,vec3(.004,.011,.016),sea); c=mix(c,vec3(.17,.2,.26)*(.8+.3*n),uSnow*(1.-road*.72)*(1.-sea));
        float rp=uRain*near*(ring(p*2.1,uTime*1.3)+ring(p*3.3+9.,uTime*1.7+.4));
        vec2 uv=vM.xy/vM.w; float rough=mix(.05,.012,pud), grit=hs(floor(p*34.))-.5; vec2 j=vec2((ns(p*7.)-.5)*rough*.16+grit*rough*.1,(ns(p*5.+9.)-.5)*rough*.5+grit*rough*.7)+rp*.003+sea*vec2(ns(p*.35+uTime*.25)-.5,ns(p*.3-uTime*.2)-.5)*vec2(.012,.05);
        vec3 r=vec3(0.); float ws=0.; float jit=hs(gl_FragCoord.xy+fract(uTime)); for(int i=0;i<9;i++){ float t=(float(i)+jit)/9.-.35; float w=1.-abs(t)*.9; r+=min(texture2D(tMirror,uv+j+vec2((hs(vec2(float(i),jit))-.5)*rough*.12,-t*rough*2.6)).rgb,vec3(2.5))*w; ws+=w; } r/=ws;
        vec3 v=normalize(cameraPosition-vWorld); float fr=.05+.95*pow(1.-max(v.y,0.),4.);
        float k=max(mix(.14,mix(.5,.95,pud),uWet),sea*.95)*mix(fr,1.,.3)*(1.-uSnow*.75)*(1.-s.b*.7);
        c+=min(r,vec3(3.))*k; c+=uGlow*rp*.16;
        gl_FragColor=vec4(applyFog(c,vWorld),1.); }`,
  }));
  m.frustumCulled = false; return Object.assign(m, { U: G });
}

export function makeRain(U, n = 3200) {
  const pos = new Float32Array(n * 6), end = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const p = [Math.random(), Math.random(), Math.random()]; pos.set([...p, ...p], i * 6); end[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aEnd; uniform float uTime,uRain,uWind; varying float vA; void main(){ vec3 B=vec3(52.,34.,52.); float sp=26.+position.x*9.; vec3 p=position*B; p.y-=uTime*sp; p.x+=uTime*uWind; vec3 o=cameraPosition-B*.5; p=mod(p-o,B)+o; p.y+=aEnd*1.1; p.x-=aEnd*uWind*.04; float d=length(p-cameraPosition); vA=step(position.z,uRain)*smoothstep(1.5,6.,d)*(1.-smoothstep(14.,27.,d))*(.35+.65*aEnd)*step(0.,p.y); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: 'precision highp float; varying float vA; uniform vec3 uGlow; void main(){ gl_FragColor=vec4((vec3(.32,.42,.5)+uGlow*.35)*vA*.34,1.); }',
  }));
  m.frustumCulled = false; m.renderOrder = 6; return m;
}

export function makeSnow(U, n = 2600) {
  const pos = new Float32Array(n * 3).map(Math.random), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'uniform float uTime,uPx,uWind; varying float vA; void main(){ vec3 B=vec3(60.,36.,60.), p=position*B; p.y-=uTime*(1.6+position.x*1.4); p.x+=uTime*uWind*.3+sin(uTime*.8+position.z*40.)*.7; p.z+=cos(uTime*.6+position.y*40.)*.7; vec3 o=cameraPosition-B*.5; p=mod(p-o,B)+o; vec4 v=viewMatrix*vec4(p,1.); vA=smoothstep(1.,5.,-v.z)*(1.-smoothstep(18.,30.,-v.z)); gl_Position=projectionMatrix*v; gl_PointSize=clamp(.085*uPx/-v.z,1.,9.); }',
    fragmentShader: 'precision highp float; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.7,.8,.95)*smoothstep(1.,.2,r)*vA*.5,1.); }',
  }));
  m.frustumCulled = false; m.renderOrder = 6; return m;
}

// Sun height in degrees, good to about a degree, which is plenty for a sky.
export function sunHeight(date, lat, lon) {
  const r = Math.PI / 180, d = date / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * r, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r, e = 23.439 * r;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const h = (((18.697374558 + 24.06570982441908 * d) * 15 + lon) * r) - ra;
  return Math.asin(Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(h)) / r;
}
