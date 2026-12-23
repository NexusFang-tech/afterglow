// Bloom, tone and grain. Written by hand to keep it to seven cheap passes.
import * as THREE from '../vendor/three.module.min.js';

const V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const quad = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: 'precision highp float; varying vec2 vUv;' + frag, uniforms, depthTest: false, depthWrite: false });

export class Post {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.q = new THREE.Mesh(g); this.q.frustumCulled = false; this.scene.add(this.q);
    const opt = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 });
    this.mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, opt));
    this.down = quad(`uniform sampler2D t; uniform vec2 px; uniform float first; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i==0||i==2?-1.:1.,i<2?-1.:1.); vec3 s=texture2D(t,vUv+o*px).rgb; if(first>.5){ s=min(s,vec3(12.)); float l=max(s.r,max(s.g,s.b)); s*=smoothstep(.35,1.3,l); } c+=s; } gl_FragColor=vec4(c*.25,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = quad(`uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=texture2D(t,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i==0||i==2?-1.:1.,i<2?-1.:1.); c+=texture2D(t,vUv+o*px).rgb*1.; c+=texture2D(t,vUv+(i<2?vec2(o.x,0.):vec2(0.,o.x))*px).rgb*2.; } gl_FragColor=vec4(c/16.*k,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.out = quad(`uniform sampler2D t,b; uniform float time,fade; uniform vec2 res; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 d=vUv-.5; float e=dot(d,d); vec2 o=d*e*.012; vec3 c=vec3(texture2D(t,vUv+o).r,texture2D(t,vUv).g,texture2D(t,vUv-o).b); c+=texture2D(b,vUv).rgb*.4; c*=1.-e*.75;
        c=aces(c*1.35); c=pow(c,vec3(1./2.15)); c+=(h(vUv*res+fract(time)*61.)-.5)*.028; gl_FragColor=vec4(c*fade,1.); }`, { t: { value: null }, b: { value: null }, time: { value: 0 }, fade: { value: 0 }, res: { value: new THREE.Vector2() } });
  }
  size(w, h) {
    this.main.setSize(w, h); this.out.uniforms.res.value.set(w, h);
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
  }
  pass(mat, target, clear = true) { this.q.material = mat; this.r.setRenderTarget(target); this.r.autoClear = clear; this.r.render(this.scene, this.cam); this.r.autoClear = true; }
  finish(time, fade) {
    let src = this.main; const d = this.down.uniforms, u = this.up.uniforms;
    this.mips.forEach((m, i) => { d.t.value = src.texture; d.px.value.set(0.75 / src.width, 0.75 / src.height); d.first.value = i ? 0 : 1; this.pass(this.down, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; u.t.value = m.texture; u.px.value.set(1 / m.width, 1 / m.height); u.k.value = 0.72; this.pass(this.up, this.mips[i - 1], false); }
    const o = this.out.uniforms; o.t.value = this.main.texture; o.b.value = this.mips[0].texture; o.time.value = time; o.fade.value = fade; this.pass(this.out, null);
  }
}
