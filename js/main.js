import * as THREE from '../vendor/three.module.min.js';
import { buildCity, dots, HUES } from './city.js';
import { makeSky, makeGround, makeRain, makeSnow, sunHeight } from './sky.js';
import { Post } from './post.js';
import { Drift } from './drift.js';
import { Citywave } from './sound.js';
import { bundled, findPlace, cityAt, weatherAt } from './map.js';

const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V3 = a => new THREE.Color(...a);
let R;
try { R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); } catch (e) { document.body.classList.add('nogl'); throw e; }
R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping;

// One set of dials drives every material.
const U = {
  uTime: { value: 0 }, uPx: { value: 800 }, uLit: { value: 0.5 }, uWet: { value: 1 }, uRain: { value: 0.7 }, uSnow: { value: 0 }, uWind: { value: 2 }, uCloud: { value: 0.8 }, uFlash: { value: 0 },
  uFog: { value: 0.0022 }, uGlow: { value: V3([0.3, 0.2, 0.3]) }, uZenith: { value: V3([0, 0, 0]) }, uHorizon: { value: V3([0, 0, 0]) }, uHue: { value: HUES.map(h => new THREE.Vector3(...h)) },
};
const MOOD = {
  clear: { fog: 0.0012, wet: 0.35, rain: 0, snow: 0, cloud: 0.12, zen: [0.004, 0.015, 0.029], hor: [0.07, 0.045, 0.062], glow: [0.4, 0.3, 0.36], word: 'Clear' },
  rain: { fog: 0.0026, wet: 1, rain: 0.75, snow: 0, cloud: 0.85, zen: [0.008, 0.021, 0.034], hor: [0.052, 0.056, 0.064], glow: [0.32, 0.37, 0.42], word: 'Rain' },
  storm: { fog: 0.0033, wet: 1, rain: 1, snow: 0, cloud: 1, zen: [0.007, 0.014, 0.026], hor: [0.042, 0.05, 0.075], glow: [0.26, 0.32, 0.48], word: 'Thunderstorm' },
  fog: { fog: 0.0072, wet: 0.7, rain: 0, snow: 0, cloud: 0.9, zen: [0.02, 0.036, 0.046], hor: [0.062, 0.078, 0.088], glow: [0.36, 0.42, 0.46], word: 'Fog' },
  snow: { fog: 0.0034, wet: 0.45, rain: 0, snow: 1, cloud: 0.9, zen: [0.02, 0.03, 0.055], hor: [0.1, 0.078, 0.11], glow: [0.44, 0.44, 0.56], word: 'Snow' },
};

const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.4, 3000), mcam = new THREE.PerspectiveCamera();
const sky = makeSky(U), ground = makeGround(U), rain = makeRain(U), snow = makeSnow(U), planes = dots(12, U);
scene.add(sky, ground, rain, snow, planes);
const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); ground.U.tMirror.value = mirror.texture;
const post = new Post(R);

let place, built, drift, wave, ctx, weather = { live: false, mood: 'rain' }, pick = null, playing = false, scale = 1, fade = 0, canSearch = false;
const flights = []; let nextFlight = 7, nextBolt = 5;

function use(city) {
  if (built) { scene.remove(built.root); built.dispose(); }
  place = city; built = buildCity(city, U); scene.add(built.root);
  ground.U.tMap.value = built.map; ground.U.uHalf.value = built.half; ground.U.uFocus.value.set(...city.focus);
  const mode = drift?.mode || 'street'; drift = new Drift(city, cam); drift.mode = mode; fade = 0; label();
}

const clock = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: weather.tz || place.tz, hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(q => [q.type, q.value])); return +p.hour + +p.minute / 60; };
const bump = (h, c, w) => { let d = Math.abs(h - c); d = Math.min(d, 24 - d); return Math.exp(-((d / w) ** 2)); };
// Two rush hours, a dinner crowd, and almost nobody at 4 AM.
const traffic = h => Math.min(1, 0.16 + 0.75 * bump(h, 8, 1.7) + 0.8 * bump(h, 17.3, 2.1) + 0.5 * bump(h, 21, 2.6) + 0.35 * bump(h, 12.5, 3));
const lights = h => Math.min(0.78, 0.13 + 0.62 * bump(h, 20, 3.4) + 0.2 * bump(h, 7, 1.8) + 0.18 * bump(h, 23, 2));

function label() {
  if (!place) return; const now = new Date();
  $('time').textContent = new Intl.DateTimeFormat('en-US', { timeZone: weather.tz || place.tz, hour: 'numeric', minute: '2-digit' }).format(now);
  $('place').textContent = place.label;
  $('sky').textContent = MOOD[pick || weather.mood].word + (weather.live && !pick ? `, ${weather.temp}°F` : '');
  $('street').textContent = drift && drift.mode !== 'skyline' ? drift.street : '';
  document.querySelectorAll('[data-mood]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mood === (pick || (weather.live ? 'live' : weather.mood))));
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === drift?.mode));
}

const ease = (u, v, k) => { u.value += (v - u.value) * k; };
let cur = null, last = 0;
function air(dt) {
  const h = clock(), m = MOOD[pick || weather.mood], k = cur ? 1 - Math.exp(-dt * 0.7) : 1; cur = m;
  // It's always some kind of night here. Daytime just lifts the haze.
  const day = Math.max(0, Math.min(1, (sunHeight(Date.now(), place.lat, place.lon) + 7) / 22)), dusk = bump(h, 18.2, 1.3) * (1 - day) * 0.8;
  const lift = 1 + day * 1.5; ease(U.uFog, m.fog * (1 + day * 0.25), k); ease(U.uWet, m.wet, k); ease(U.uRain, m.rain, k); ease(U.uSnow, m.snow, k * 0.4 + (k === 1 ? 0.6 : 0)); ease(U.uCloud, m.cloud, k); ease(U.uLit, lights(h), k);
  const t = new THREE.Color(...m.hor); t.multiplyScalar(lift); t.r += dusk * 0.13; t.g += dusk * 0.035; U.uHorizon.value.lerp(t, k);
  U.uZenith.value.lerp(new THREE.Color(...m.zen).multiplyScalar(lift), k); U.uGlow.value.lerp(new THREE.Color(...m.glow), k);
  U.uWind.value = 2 + (weather.wind || 5) * 0.25; rain.visible = U.uRain.value > 0.02; snow.visible = U.uSnow.value > 0.05;
  U.uFlash.value *= Math.exp(-dt * 7);
  if (m === MOOD.storm && (nextBolt -= dt) < 0) { nextBolt = 5 + Math.random() * 13; U.uFlash.value = calm ? 0.05 : 0.2 + Math.random() * 0.14; if (!calm) setTimeout(() => { U.uFlash.value = Math.max(U.uFlash.value, 0.2); }, 130); if (playing) wave.thunder(0.5 + Math.random() * 2.2); }
  if (wave && playing) wave.set({ mood: pick || weather.mood, traffic: traffic(h), lights: U.uLit.value, wind: Math.min(1, (weather.wind || 6) / 30) });
  return h;
}

// Until real flight data is wired in, planes come over at a believable rate.
function fly(dt) {
  if ((nextFlight -= dt) < 0) { nextFlight = 16 + Math.random() * 22; if (flights.length < 4) { const a = Math.random() * 6.283, off = (Math.random() - 0.5) * 500; flights.push({ x: drift.pos.x - Math.cos(a) * 900 - Math.sin(a) * off, z: drift.pos.z - Math.sin(a) * 900 + Math.cos(a) * off, a, y: 260 + Math.random() * 160, d: 0 }); if (playing) wave.plane(Math.random() < 0.5 ? -0.8 : 0.8); } }
  for (let i = flights.length - 1; i >= 0; i--) { const f = flights[i]; f.d += dt * 78; f.x += Math.cos(f.a) * dt * 78; f.z += Math.sin(f.a) * dt * 78; if (f.d > 1900) flights.splice(i, 1); }
  const { position, aCol, aSize } = planes.a, blink = Math.sin(U.uTime.value * 5) > 0.7 ? 1 : 0;
  for (let i = 0; i < 4; i++) { const f = flights[i]; [[0, [1, 1, 1, 0.5 + blink * 1.6]], [9, [0.1, 1, 0.4, 0.8]], [-9, [1, 0.1, 0.1, 0.8]]].forEach(([o, c], k) => { const j = i * 3 + k; if (f) { position.setXYZ(j, f.x - Math.sin(f.a) * o, f.y, f.z + Math.cos(f.a) * o); aCol.setXYZW(j, ...c); aSize.setX(j, 9); } else position.setXYZ(j, 0, -99, 0); }); }
  position.needsUpdate = aCol.needsUpdate = aSize.needsUpdate = true;
}

function size() {
  const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 1.6) * scale; R.setPixelRatio(1); R.setSize(Math.round(w * d), Math.round(h * d), false);
  const W = R.domElement.width, H = R.domElement.height; post.size(W, H); mirror.setSize(W >> 1, H >> 1); cam.aspect = w / h; cam.fov = w < h ? 76 : 60; cam.updateProjectionMatrix(); U.uPx.value = H / (2 * Math.tan(cam.fov * Math.PI / 360));
}

const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), dir = new THREE.Vector3();
function draw() {
  // Render the city upside down first, then let the wet street sample it.
  cam.getWorldDirection(dir); mcam.projectionMatrix.copy(cam.projectionMatrix); mcam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
  mcam.position.set(cam.position.x, -cam.position.y, cam.position.z); mcam.up.set(0, -1, 0); mcam.lookAt(cam.position.x + dir.x, -cam.position.y - dir.y, cam.position.z + dir.z); mcam.updateMatrixWorld(); mcam.matrixWorldInverse.copy(mcam.matrixWorld).invert();
  ground.U.uMirror.value.copy(bias).multiply(mcam.projectionMatrix).multiply(mcam.matrixWorldInverse);
  const a = rain.visible, b = snow.visible; ground.visible = rain.visible = snow.visible = false; const px = U.uPx.value; U.uPx.value = px / 2;
  R.setRenderTarget(mirror); R.render(scene, mcam); U.uPx.value = px; ground.visible = true; rain.visible = a; snow.visible = b;
  R.setRenderTarget(post.main); R.render(scene, cam); post.finish(U.uTime.value, fade);
}

let slow = 0, n = 0;
function tick(dt) {
  U.uTime.value += dt; fade = Math.min(1, fade + dt / 2.2); const h = air(dt); drift.update(calm ? dt * 0.35 : dt); built.traffic.update(dt, traffic(h)); fly(dt);
  built.holo.rotation.y += dt * 0.12; built.holo.userData.ring.rotation.y -= dt * 0.3; draw();
  if (n++ % 30 === 0) label(); if (playing) meters(dt);
}
function meters(dt) { for (const [k, v] of Object.entries(wave.levels)) { if (k !== 'rain') wave.levels[k] = Math.max(0, v - dt * (k === 'planes' ? 0.12 : 1.5)); const e = $('m-' + k); if (e) e.style.transform = `scaleX(${Math.max(0.03, wave.levels[k])})`; } }
function loop(t) {
  requestAnimationFrame(loop); if (document.hidden) { last = t; return; } const raw = (t - last) / 1000; last = t; tick(Math.min(0.05, raw || 0.016));
  // Phones that can't keep up get fewer pixels, not fewer frames.
  slow = slow * 0.96 + (raw > 0.03 ? 1 : 0) * 0.04; if (slow > 0.6 && scale > 0.55) { scale -= 0.15; slow = 0; size(); }
}

async function sound(on) {
  if (on && !ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); wave = new Citywave(ctx); }
  playing = on; if (on) { await ctx.resume(); wave.start(); } else wave?.stop();
  $('mute').setAttribute('aria-pressed', on); $('mute').textContent = on ? 'Sound on' : 'Sound off'; $('mix').hidden = !on;
}

let idle; const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { if (!document.querySelector('dialog[open]') && !$('bar').matches(':focus-within')) document.body.classList.add('idle'); }, 5500); };
const enter = on => { document.body.classList.add('in'); $('intro').inert = true; $('bar').inert = false; sound(on); wake(); };
$('go').onclick = () => enter(true); $('quiet').onclick = () => enter(false); $('mute').onclick = () => { sound(!playing); $('mute').blur(); };
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { drift.mode = b.dataset.mode; label(); b.blur(); });
document.querySelectorAll('[data-mood]').forEach(b => b.onclick = () => { pick = b.dataset.mood === 'live' ? null : b.dataset.mood; label(); b.blur(); });
$('where').onclick = () => $('find').showModal(); $('shut').onclick = () => $('find').close(); $('find').addEventListener('close', () => { $('where').blur(); wake(); });
$('form').onsubmit = async e => {
  e.preventDefault(); const q = $('q').value.trim(); if (!q) return; $('msg').textContent = 'Finding it and laying out the streets…'; $('build').disabled = true;
  try { const p = await findPlace(q), c = await cityAt(p); try { weather = await weatherAt(p); } catch { weather = { live: false, mood: 'rain', tz: undefined }; } c.tz ||= weather.tz || 'UTC'; pick = null; use(c); $('msg').textContent = ''; $('find').close(); }
  catch (err) { $('msg').textContent = err.name === 'AbortError' ? 'The map service took too long. Try again in a minute.' : err.message; } finally { $('build').disabled = false; }
};
let down = null; const v = $('view');
v.onpointerdown = e => { down = [e.clientX, e.clientY]; drift.hold = true; v.setPointerCapture(e.pointerId); wake(); };
v.onpointermove = e => { if (down) { drift.drag((e.clientX - down[0]) * 0.0045, (e.clientY - down[1]) * 0.0035); down = [e.clientX, e.clientY]; } else if (e.pointerType === 'mouse') wake(); };
v.onpointerup = v.onpointercancel = () => { down = null; drift.hold = false; };
addEventListener('keydown', wake); addEventListener('resize', size); document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : playing && ctx.resume(); });

(async () => {
  await Promise.race([document.fonts.load('800 40px Inter'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  use(await bundled()); size(); document.body.classList.add('ready');
  weatherAt(place).then(w => { weather = w; canSearch = true; }).catch(() => {}).finally(() => { document.body.classList.toggle('live', canSearch); label(); });
  setInterval(() => { if (canSearch) weatherAt(place).then(w => { weather = w; }).catch(() => {}); }, 6e5);
  window.__afterglow = { tick, state: () => ({ place, drift, weather, U, info: R.info, wave }), hold: false };
  if (!location.hash.includes('still')) requestAnimationFrame(loop);
})();
