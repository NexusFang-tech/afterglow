// Citywave: the soundtrack. Nothing is recorded. Every sound is made on the
// spot from what the city is doing:
//   weather  picks the scale and the rain, wind and thunder
//   traffic  sets the tempo and how busy the drums are
//   planes   each one overhead is a long note
//   windows  the more lights on, the more bells
//   bars     a murmur and a muffled beat through the wall as you pass

const MODES = { // semitones above D, four chords each
  clear: [[0, 7, 14, 18, 21], [-3, 4, 12, 16, 19], [-5, 2, 11, 14, 18], [2, 9, 14, 16, 21]],
  rain: [[0, 7, 12, 15, 22], [-4, 3, 12, 15, 19], [-7, 5, 8, 12, 15], [-2, 5, 10, 14, 17]],
  storm: [[0, 7, 12, 13, 20], [1, 8, 13, 17, 20], [-4, 3, 8, 13, 15], [-2, 5, 10, 13, 17]],
  fog: [[0, 7, 14, 17, 19], [-2, 5, 12, 14, 19], [0, 5, 12, 17, 22], [-5, 2, 9, 14, 19]],
  snow: [[0, 7, 14, 16, 23], [-3, 4, 11, 16, 19], [5, 12, 16, 19, 21], [-5, 2, 9, 14, 18]],
};
const ROOT = 73.416; // D2
const hz = n => ROOT * 2 ** (n / 12);

export class Citywave {
  constructor(ctx) {
    this.c = ctx; this.state = { mood: 'rain', traffic: 0.5, lights: 0.5, wind: 0.3 }; this.beat = 0; this.next = 0; this.levels = { traffic: 0, rain: 0, planes: 0, windows: 0 };
    const c = ctx; this.out = c.createGain(); this.out.gain.value = 0;
    const glue = c.createDynamicsCompressor(); glue.threshold.value = -20; glue.ratio.value = 3; glue.attack.value = 0.02; glue.release.value = 0.3;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    this.bus = c.createGain(); this.bus.gain.value = 0.9; this.bus.connect(glue).connect(this.out).connect(lim).connect(c.destination);
    const len = c.sampleRate * 4.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.45 * t); d[i] = lp * (1 - t) ** 2.6; } }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.5; this.verb.connect(wet).connect(this.bus);
    this.echo = c.createDelay(2); this.echo.delayTime.value = 0.5; const fb = c.createGain(); fb.gain.value = 0.42; const ef = c.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 2200;
    this.echo.connect(ef).connect(fb).connect(this.echo); ef.connect(this.verb); ef.connect(this.bus);
    const nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.noise = nb;
    this.duck = c.createGain(); this.duck.connect(this.bus); this.duck.connect(this.verb);
    this.rain = this.bed('bandpass', 2600, 0.5); this.patter = this.bed('highpass', 6200, 0.3); this.air = this.bed('lowpass', 260, 0.4);
    this.crowd = this.bed('bandpass', 520, 0.8); this.babble = this.bed('bandpass', 1250, 1.6); this.rotor = this.bed('lowpass', 330, 0.6); this.life = 0;
    for (const [bed, f, d] of [[this.babble, 3.1, 0.35], [this.rotor, 11.5, 1]]) { const l = c.createOscillator(), g = c.createGain(), v = c.createGain(); l.frequency.value = f; l.type = f > 5 ? 'sawtooth' : 'sine'; v.gain.value = 1 - d / 2; g.gain.value = d / 2; l.connect(g).connect(v.gain); bed.g.disconnect(); bed.g.connect(v).connect(this.bus); l.start(); }
  }
  bed(type, f, q) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.3; const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = this.c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.bus); s.start(); return { g, b }; }
  get bpm() { return 58 + this.state.traffic * 30; }
  set(s) {
    Object.assign(this.state, s); const t = this.c.currentTime, m = this.state.mood, w = { rain: 0.052, storm: 0.1 }[m] || 0;
    this.levels.rain = { storm: 1, rain: 0.65, snow: 0.15, fog: 0.1 }[m] || 0.05;
    this.rain.g.gain.setTargetAtTime(w, t, 2); this.patter.g.gain.setTargetAtTime(w * 0.32, t, 2);
    this.air.g.gain.setTargetAtTime(0.05 + this.state.wind * 0.09 + (m === 'fog' || m === 'snow' ? 0.05 : 0), t, 3);
    this.echo.delayTime.setTargetAtTime(60 / this.bpm * 0.75, t, 0.5);
  }
  near({ life, chop }) { const t = this.c.currentTime; this.life = life; this.crowd.g.gain.setTargetAtTime(life * 0.075, t, 0.8); this.babble.g.gain.setTargetAtTime(life * 0.04, t, 0.8); this.rotor.g.gain.setTargetAtTime(chop * chop * 0.4, t, 0.4); if (chop > 0.15) this.levels.planes = Math.max(this.levels.planes, chop); }
  start() { const t = this.c.currentTime; this.next = t + 0.1; this.beat = 0; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0.85, t, 1.4); this.set({}); if (!this.timer) this.timer = setInterval(() => this.run(0.3), 60); }
  stop() { this.out.gain.setTargetAtTime(0, this.c.currentTime, 0.35); clearInterval(this.timer); this.timer = null; }
  run(ahead) {
    const now = this.c.currentTime; if (this.next < now - 1) this.next = now + 0.05; // back from a sleeping tab
    while (this.next < now + ahead) { this.step(this.beat, this.next); this.next += 60 / this.bpm / 4; this.beat++; }
  }
  env(t, a, peak, d) { const g = this.c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; }
  osc(type, f, t, end, to, det = 0) { const o = this.c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  pan(v) { const p = this.c.createStereoPanner(); p.pan.value = v; return p; }
  step(b, t) {
    const { mood, traffic, lights } = this.state, bar = 16, chords = MODES[mood], ch = chords[Math.floor(b / (bar * 4)) % 4], sp = 60 / this.bpm / 4, k = b % bar;
    if (b % (bar * 4) === 0) this.pad(ch, t, sp * bar * 4);
    // Heartbeat kick and a bass that breathes with it.
    if (k === 0 || (k === 8 && traffic > 0.3) || (k === 10 && traffic > 0.72)) { this.kick(t, 0.34 + traffic * 0.3); this.levels.traffic = 1; }
    if ([0, 3, 6, 10, 12].includes(k) && (k === 0 || Math.random() < 0.35 + traffic * 0.6)) this.bass(hz(ch[0] - (ch[0] > 3 ? 12 : 0)), t, sp * (k ? 1.7 : 3));
    if (k % 2 === 0 && Math.random() < traffic * 0.95 - 0.12) this.hat(t + (k % 4 ? sp * 0.12 : 0), k % 8 === 4 ? 0.05 : 0.022);
    if (k === 8 && traffic > 0.45) this.snap(t);
    if (k % 4 === 0 && this.life > 0.12) this.club(t, this.life);
    if (Math.random() < 0.1 + lights * 0.34) { const n = ch[1 + Math.floor(Math.random() * 4)] + 24 + (Math.random() < 0.22 ? 12 : 0); this.bell(hz(n), t, 0.03 + Math.random() * 0.045); this.levels.windows = 1; }
  }
  pad(ch, t, len) {
    const c = this.c, f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8; const bright = { clear: 1250, rain: 820, storm: 640, fog: 560, snow: 1500 }[this.state.mood];
    f.frequency.setValueAtTime(bright * 0.45, t); f.frequency.linearRampToValueAtTime(bright, t + len * 0.55); f.frequency.linearRampToValueAtTime(bright * 0.5, t + len + 3);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.052, t + Math.min(4, len * 0.4)); g.gain.setValueAtTime(0.052, t + len); g.gain.linearRampToValueAtTime(0, t + len + 4.5);
    f.connect(g).connect(this.duck);
    ch.forEach((n, i) => { const p = this.pan((i - 2) * 0.3); p.connect(f); this.osc('sawtooth', hz(n + 12), t, t + len + 5, p, -7); this.osc('sawtooth', hz(n + 12), t, t + len + 5, p, 6 + i); if (i < 2) this.osc('triangle', hz(n), t, t + len + 5, p); });
  }
  kick(t, v) { const g = this.env(t, 0.004, v, 0.42), o = this.osc('sine', 118, t, t + 0.6, g); o.frequency.exponentialRampToValueAtTime(41, t + 0.11); g.connect(this.bus); this.duck.gain.setValueAtTime(0.5, t); this.duck.gain.linearRampToValueAtTime(1, t + 0.38); }
  bass(f, t, d) { const l = this.c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(520, t); l.frequency.exponentialRampToValueAtTime(130, t + d + 0.1); l.Q.value = 3; const g = this.env(t, 0.012, 0.2, d + 0.12); this.osc('sawtooth', f, t, t + d + 0.3, l); this.osc('sine', f, t, t + d + 0.3, g); l.connect(g).connect(this.bus); }
  burst(t, d, type, f, v, to) { const s = this.c.createBufferSource(); s.buffer = this.noise; const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; const g = this.env(t, 0.002, v, d); s.connect(b).connect(g).connect(to); s.start(t, Math.random() * 2, d + 0.1); return b; }
  club(t, v) { const g = this.env(t, 0.008, 0.2 * v, 0.2), o = this.osc('sine', 82, t, t + 0.3, g); o.frequency.exponentialRampToValueAtTime(48, t + 0.09); g.connect(this.bus); }
  hat(t, v) { const p = this.pan(Math.random() * 0.8 - 0.4); p.connect(this.bus); this.burst(t, 0.05, 'highpass', 8200, v, p); }
  snap(t) { this.burst(t, 0.17, 'bandpass', 1700, 0.13, this.bus); this.burst(t, 0.3, 'bandpass', 2300, 0.05, this.verb); }
  bell(f, t, v) { const g = this.env(t, 0.004, v, 1.9), p = this.pan(Math.random() * 1.5 - 0.75), m = this.c.createGain(); m.gain.setValueAtTime(f * 1.6, t); m.gain.exponentialRampToValueAtTime(1, t + 0.7); const o = this.osc('sine', f, t, t + 2.2, g); this.osc('sine', f * 3.01, t, t + 2.2, m); m.connect(o.frequency); g.connect(p); p.connect(this.echo); p.connect(this.bus); }
  plane(side = 0) { const t = this.c.currentTime + 0.05, ch = MODES[this.state.mood][Math.floor(this.beat / 64) % 4], f = hz(ch[4] + 12), d = 9, p = this.pan(side); p.pan.linearRampToValueAtTime(-side, t + d); const g = this.c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 2.6); g.gain.linearRampToValueAtTime(0, t + d); const l = this.c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 1900; for (const k of [-5, 5]) { const o = this.osc('sawtooth', f, t, t + d + 0.1, l, k); o.frequency.setValueAtTime(f * 0.945, t); o.frequency.exponentialRampToValueAtTime(f, t + 1.5); } l.connect(g).connect(p); p.connect(this.verb); p.connect(this.bus); this.levels.planes = 1; }
  thunder(delay) { const t = this.c.currentTime + delay, b = this.burst(t, 3.6, 'lowpass', 420, 0.62, this.bus); b.frequency.exponentialRampToValueAtTime(60, t + 2.8); this.burst(t + 0.12, 2.4, 'lowpass', 180, 0.6, this.verb); }
}
