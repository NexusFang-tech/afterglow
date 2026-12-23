import * as THREE from '../vendor/three.module.min.js';
import { buildCity } from './city.js';
import { HUES } from './kit.js';
import { landmarksNear } from './landmarks.js';
import { Air } from './air.js';
import { busy, pollBusy, words } from './busy.js';
import { makeSky, makeGround, makeRain, makeSnow, sunHeight } from './sky.js';
import { Post } from './post.js';
import { Drift } from './drift.js';
import { Citywave } from './sound.js';
import { bundled, findPlace, placeAt, cityAt, weatherAt } from './map.js';

const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V3 = a => new THREE.Color(...a);
let R;
try { R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); } catch (e) { document.body.classList.add('nogl'); throw e; }
R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping;

// One set of dials drives every material.
const U = {
  uTime: { value: 0 }, uPx: { value: 800 }, uLit: { value: 0.5 }, uWet: { value: 1 }, uRain: { value: 0.7 }, uSnow: { value: 0 }, uWind: { value: 2 }, uCloud: { value: 0.8 }, uFlash: { value: 0 },
  uFog: { value: 0.0022 }, uGlow: { value: V3([0.3, 0.2, 0.3]) }, uZenith: { value: V3([0, 0, 0]) }, uHorizon: { value: V3([0, 0, 0]) }, uCrowd: { value: 0.5 }, uHue: { value: HUES.map(h => new THREE.Vector3(...h)) },
};
const MOOD = {
  clear: { fog: 0.0012, wet: 0.35, rain: 0, snow: 0, cloud: 0.12, zen: [0.004, 0.015, 0.029], hor: [0.07, 0.045, 0.062], glow: [0.4, 0.3, 0.36], word: 'Clear' },
  rain: { fog: 0.0026, wet: 1, rain: 0.75, snow: 0, cloud: 0.85, zen: [0.005, 0.014, 0.024], hor: [0.05, 0.046, 0.058], glow: [0.32, 0.37, 0.42], word: 'Rain' },
  storm: { fog: 0.0033, wet: 1, rain: 1, snow: 0, cloud: 1, zen: [0.007, 0.014, 0.026], hor: [0.042, 0.05, 0.075], glow: [0.26, 0.32, 0.48], word: 'Thunderstorm' },
  fog: { fog: 0.005, wet: 0.7, rain: 0, snow: 0, cloud: 0.9, zen: [0.02, 0.036, 0.046], hor: [0.062, 0.078, 0.088], glow: [0.36, 0.42, 0.46], word: 'Fog' },
  snow: { fog: 0.0034, wet: 0.45, rain: 0, snow: 1, cloud: 0.9, zen: [0.02, 0.03, 0.055], hor: [0.1, 0.078, 0.11], glow: [0.44, 0.44, 0.56], word: 'Snow' },
};

const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.4, 3000), mcam = new THREE.PerspectiveCamera();
const sky = makeSky(U), ground = makeGround(U), rain = makeRain(U), snow = makeSnow(U), sky3 = new Air(U);
scene.add(sky, ground, rain, snow, ...sky3.parts);
const mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); ground.U.tMirror.value = mirror.texture; U.tMirror = ground.U.tMirror; U.uMirror = ground.U.uMirror;
const post = new Post(R);

let place, built, drift, wave, ctx, weather = { live: false, mood: 'rain' }, pick = null, playing = false, scale = 1, fade = 0, canSearch = false;
let nextBolt = 5, home = null, marks = [];

function use(city, spot) {
  if (built) { scene.remove(built.root); built.dispose(); }
  if (spot) city = { ...city, focus: spot.at, spot: spot.name, label: spot.name === 'Fayetteville Street' ? 'Downtown Raleigh' : `${spot.name}, ${city.name}` };
  place = city; built = buildCity(city, U, marks); scene.add(built.root);
  ground.U.tMap.value = built.map; ground.U.uHalf.value = built.half; ground.U.uWild.value = (city.kind && city.kind !== 'city') || city.simplified ? 1 : 0; ground.U.uFocus.value.set(...city.focus);
  const mode = drift?.mode || 'street'; drift = new Drift({ ...city, roads: built.roads, runways: built.runways, buildings: built.buildings, marks: built.marks, focus: built.gate || city.focus, survey: built.sv }, cam); drift.mode = mode; fade = 0; sky3.reset({ ...city, sv: built.sv }); sky3.poll(); pollBusy(city); label(); spots();
}

// The three clocks a street runs on: the hour, the day and who's out.
const today = () => window.__afterglow?.at ? window.__afterglow.at[1] : new Date(new Date().toLocaleString('en-US', { timeZone: weather.tz || place.tz })).getDay();
let life = 0, crowdWord = '';
function crowds(h) {
  const d = today(), m = pick || weather.mood; let n = 0, sum = 0; built.crowd.fill(v => busy(v, h, d, m));
  life = 0; for (const v of built.venues) { const q = Math.hypot(v.p[0] - drift.pos.x, v.p[1] - drift.pos.z), b = busy(v, h, d, m); if (q < 60) life += b * (1 - q / 60) * (v.bar ? 0.55 : 0.2); if (q < 130) { sum += b; n++; } } life = Math.min(1, life); crowdWord = n > 2 ? words(sum / n) : '';
  U.uCrowd.value = Math.max(0.04, Math.min(1, (0.1 + 0.55 * bump(h, 19, 3.4) + 0.45 * bump(h, 12.5, 2.5) + 0.3 * bump(h, 23, 2)) * (place.kind === 'suburb' ? 0.4 : 1) * (m === 'storm' ? 0.45 : m === 'rain' ? 0.75 : 1)));
}

const clock = () => { if (window.__afterglow?.at) return window.__afterglow.at[0]; const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: weather.tz || place.tz, hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(q => [q.type, q.value])); return +p.hour + +p.minute / 60; };
const bump = (h, c, w) => { let d = Math.abs(h - c); d = Math.min(d, 24 - d); return Math.exp(-((d / w) ** 2)); };
// Two rush hours, a dinner crowd, and almost nobody at 4 AM.
const traffic = h => Math.min(1, 0.16 + 0.75 * bump(h, 8, 1.7) + 0.8 * bump(h, 17.3, 2.1) + 0.5 * bump(h, 21, 2.6) + 0.35 * bump(h, 12.5, 3));
const lights = h => Math.min(0.78, 0.13 + 0.62 * bump(h, 20, 3.4) + 0.2 * bump(h, 7, 1.8) + 0.18 * bump(h, 23, 2));

function label() {
  if (!place) return; const now = new Date();
  $('time').textContent = new Intl.DateTimeFormat('en-US', { timeZone: weather.tz || place.tz, hour: 'numeric', minute: '2-digit' }).format(now);
  $('place').textContent = place.label;
  $('sky').textContent = MOOD[pick || weather.mood].word + (weather.live && !pick ? `, ${weather.temp}°F` : '');
  $('street').textContent = [drift && drift.mode !== 'skyline' ? drift.street : '', drift?.mode === 'street' ? crowdWord : ''].filter(Boolean).join(', '); $('over').textContent = sky3.label;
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

sky3.said = (heli, side) => { if (!playing) return; heli ? (wave.levels.planes = 1) : wave.plane(side); };

function size() {
  const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1.7e6 / (w * h))) * scale; R.setPixelRatio(1); R.setSize(Math.round(w * d), Math.round(h * d), false);
  const W = R.domElement.width, H = R.domElement.height; post.size(W, H); mirror.setSize(W >> 1, H >> 1); cam.aspect = w / h; cam.fov = w < h ? 76 : 60; cam.updateProjectionMatrix(); U.uPx.value = H / (2 * Math.tan(cam.fov * Math.PI / 360));
}

const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), dir = new THREE.Vector3();
function draw() {
  // Render the city upside down first, then let the wet street sample it.
  cam.getWorldDirection(dir); mcam.projectionMatrix.copy(cam.projectionMatrix); mcam.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
  mcam.position.set(cam.position.x, -cam.position.y, cam.position.z); mcam.up.set(0, -1, 0); mcam.lookAt(cam.position.x + dir.x, -cam.position.y - dir.y, cam.position.z + dir.z); mcam.updateMatrixWorld(); mcam.matrixWorldInverse.copy(mcam.matrixWorld).invert();
  ground.U.uMirror.value.copy(bias).multiply(mcam.projectionMatrix).multiply(mcam.matrixWorldInverse);
  const a = rain.visible, b = snow.visible; ground.visible = rain.visible = snow.visible = false; built.flat.forEach(m => { m.visible = false; }); const px = U.uPx.value; U.uPx.value = px / 2;
  R.setRenderTarget(mirror); R.render(scene, mcam); U.uPx.value = px; ground.visible = true; built.flat.forEach(m => { m.visible = true; }); rain.visible = a; snow.visible = b;
  R.setRenderTarget(post.main); R.render(scene, cam); post.finish(U.uTime.value, fade);
}

let slow = 0, n = 0;
function tick(dt) {
  U.uTime.value += dt; fade = Math.min(1, fade + dt / 2.2); const h = air(dt); drift.update(calm ? dt * 0.35 : dt); built.traffic.update(dt, traffic(h), drift.pos); sky3.update(dt, drift.pos);
  built.holo.rotation.y += dt * 0.12; built.holo.userData.ring.rotation.y -= dt * 0.3; draw();
  if (n % 240 === 0) crowds(h); else if (n % 30 === 0) { crowds(h); label(); } n++; if (playing) wave.near({ life, chop: sky3.chop(drift.pos) }); if (playing) meters(dt);
}
function meters(dt) { for (const [k, v] of Object.entries(wave.levels)) { if (k !== 'rain') wave.levels[k] = Math.max(0, v - dt * (k === 'planes' ? 0.12 : 1.5)); const e = $('m-' + k); if (e) e.style.transform = `scaleX(${Math.max(0.03, wave.levels[k])})`; } }
function loop(t) {
  requestAnimationFrame(loop); if (document.hidden) { last = t; return; }
  // Thirty frames a second suits a slow drift and is kind to a phone battery.
  if (t - last < 30) return; const raw = (t - last) / 1000; last = t; tick(Math.min(0.06, raw || 0.033));
  // A device that can't hold that gets fewer pixels.
  slow = slow * 0.97 + (raw > 0.045 ? 1 : 0) * 0.03; if (slow > 0.6 && scale > 0.65) { scale -= 0.12; slow = 0; size(); }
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
// Downtown Raleigh from the live map when it answers, with the landmark models
// on top. The hand-made one is the understudy.
async function downtown(s) {
  const lat = home.lat - s.at[1] / 110574, lon = home.lon + s.at[0] / (111320 * Math.cos(home.lat * Math.PI / 180)), p = { lat, lon, name: home.name, us: true, label: s.name === 'Fayetteville Street' ? 'Downtown Raleigh' : `${s.name}, Raleigh` }, [c, m] = await Promise.all([cityAt(p), landmarksNear(p, 1500)]);
  c.tz = home.tz; c.spot = s.name; c.holo = [-s.at[0], -s.at[1]]; c.amp = { at: [home.amp.at[0] - s.at[0], home.amp.at[1] - s.at[1]], turn: home.amp.turn }; return [c, m];
}
async function goDowntown(s) {
  $('msg').textContent = 'Laying out the streets…'; $('find').classList.add('busy'); let got = null; try { got = await downtown(s); } catch { /* use the bundled one */ }
  if (place.name !== home.name) weatherAt(home).then(w => { weather = w; label(); }).catch(() => { weather = { live: false, mood: 'rain' }; }); pick = null; if (got) { marks = got[1]; use(got[0]); } else { marks = await landmarksNear(home, 1400); use(home, s); }
  $('msg').textContent = ''; $('find').classList.remove('busy'); $('find').close();
}
async function travel(find, reach) {
  $('msg').textContent = 'Finding it and laying out the streets…'; $('find').classList.add('busy');
  try {
    const p = await find(), [c, w, m] = await Promise.all([cityAt(p, reach), weatherAt(p).catch(() => ({ live: false, mood: 'rain' })), landmarksNear(p)]);
    weather = w; c.tz ||= w.tz || 'UTC'; pick = null; marks = m; if (c.kind !== 'city') c.ring = c.label.split(',')[0]; use(c); $('msg').textContent = ''; $('find').close();
  } catch (err) { $('msg').textContent = err.name === 'AbortError' ? 'The map service took too long. Try again in a minute.' : err.message; } finally { $('find').classList.remove('busy'); }
}
// Places to jump to. The bundled ones work anywhere; the rest need the live map.
const LIVE = [['North Hills', 35.8369, -78.6398, 'Raleigh'], ['RDU Airport', 35.8786, -78.7946, 'Raleigh'], ['NC State', 35.7876, -78.6705, 'Raleigh'], ['Times Square', 40.7580, -73.9855, 'New York'], ['The Loop', 41.8827, -87.6278, 'Chicago'], ['Las Vegas Strip', 36.1127, -115.1728, 'Las Vegas'], ['Shibuya', 35.6595, 139.7005, 'Tokyo', 0, 1], ['Westminster', 51.5007, -0.1246, 'London', 0, 1], ['Eiffel Tower', 48.8584, 2.2945, 'Paris']];
function spots() {
  const box = (id, list) => $(id).replaceChildren(...list.map(([name, go, on]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; if (on) b.setAttribute('aria-pressed', 'true'); b.onclick = go; return b; }));
  box('near', home.spots.map(s => [s.name, () => goDowntown(s), place.spot === s.name]));
  box('far', LIVE.map(([name, lat, lon, city, reach, left]) => [name, () => travel(async () => ({ lat, lon, name: city, label: `${name}, ${city}`, left: !!left, us: /Raleigh|New York|Chicago|Las Vegas/.test(city) }), reach || undefined)]));
}
$('form').onsubmit = e => { e.preventDefault(); const q = $('q').value.trim(); if (q) travel(() => findPlace(q)); };
$('here').onclick = () => { if (!navigator.geolocation) { $('msg').textContent = "This browser can't share a location. Type an address instead."; return; } $('msg').textContent = 'Waiting for your location…'; navigator.geolocation.getCurrentPosition(p => travel(() => placeAt(p.coords.latitude, p.coords.longitude)), () => { $('msg').textContent = 'Location is off for this page. Type an address instead.'; }, { timeout: 12000 }); };
let down = null; const v = $('view');
v.onpointerdown = e => { down = [e.clientX, e.clientY]; drift.hold = true; v.setPointerCapture(e.pointerId); wake(); };
v.onpointermove = e => { if (down) { drift.drag((e.clientX - down[0]) * 0.0045, (e.clientY - down[1]) * 0.0035); down = [e.clientX, e.clientY]; } else if (e.pointerType === 'mouse') wake(); };
v.onpointerup = v.onpointercancel = () => { down = null; drift.hold = false; };
addEventListener('keydown', wake); addEventListener('resize', size); document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : playing && ctx.resume(); });

(async () => {
  await Promise.race([document.fonts.load('800 40px Inter'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  home = await bundled(); home.holo = [0, 0]; home.us = true; marks = await landmarksNear(home, 1400); use(home, home.spots[0]); size(); document.body.classList.add('ready'); const first = place; downtown(home.spots[0]).then(([c, m]) => { if (place === first) { marks = m; use(c); } }).catch(() => {});
  weatherAt(place).then(w => { weather = w; canSearch = true; }).catch(() => {}).finally(() => { document.body.classList.toggle('live', canSearch); label(); });
  setInterval(() => { if (!document.hidden) sky3.poll(); }, 1e4); setInterval(() => { if (canSearch) weatherAt(place).then(w => { weather = w; }).catch(() => {}); }, 6e5);
  window.__afterglow = { tick, state: () => ({ place, drift, weather, U, info: R.info, wave, built, air: sky3, home, use }), hold: false };
  if (!location.hash.includes('still')) requestAnimationFrame(loop);
})();
