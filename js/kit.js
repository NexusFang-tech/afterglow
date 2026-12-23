// Small things every other file uses.
import * as THREE from '../vendor/three.module.min.js';

export const HUES = [[1.0, 0.16, 0.42], [0.08, 0.85, 0.95], [1.0, 0.55, 0.12], [0.25, 1.0, 0.62], [0.62, 0.35, 1.0]];
// A proper integer hash. The usual sin() trick lined the traffic up in rows.
export const hash = n => { let h = Math.imul(Math.round(n * 8) + 0x9e3779b9 | 0, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); h = Math.imul(h ^ h >>> 16, 0x27d4eb2f); return ((h ^ h >>> 15) >>> 0) / 4294967296; };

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
