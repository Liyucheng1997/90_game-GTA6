// ================= AUDIO =================
// Everything is synthesised with Web Audio: engine (two detuned oscillators through a resonant
// low-pass that follows RPM and gear), tyre squeal, sirens with distance panning, gunshots,
// crashes, explosions, ocean surf, UI stingers, and procedural radio stations composed live.

const Sound = {
  ctx: null, muted: false, volume: 0.8, musicVolume: 0.55,
  station: 0,

  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = this.volume; this.master.connect(c.destination);
      this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.connect(this.master);
      this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.comp);
      this.music = c.createGain(); this.music.gain.value = 0; this.music.connect(this.comp);
      this.noiseBuf = this.makeNoise(2);
      this.reverb = c.createConvolver(); this.reverb.buffer = this.makeImpulse(2.2, 2.6);
      this.reverbGain = c.createGain(); this.reverbGain.gain.value = 0.32; this.reverb.connect(this.reverbGain).connect(this.music);
      this.buildEngine(); this.buildAmbience(); this.buildSiren();
      Radio.init(this);
    } catch (e) { this.ctx = null; }
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05); },
  setVolume(v) { this.volume = v; if (this.master && !this.muted) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); },

  thunder() {
    if (!this.ctx || !this.sfx) return;
    const c = this.ctx, t = c.currentTime, src = this.noise(), f = c.createBiquadFilter(), gain = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(320, t); f.frequency.exponentialRampToValueAtTime(65, t+3);
    gain.gain.setValueAtTime(0,t); gain.gain.linearRampToValueAtTime(1.5,t+.09);
    gain.gain.exponentialRampToValueAtTime(.002,t+3.6);
    src.connect(f).connect(gain).connect(this.sfx); src.start(); src.stop(t+3.7);
  },
  makeNoise(sec) {
    const c = this.ctx, b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  },
  makeImpulse(sec, decay) {
    const c = this.ctx, len = c.sampleRate * sec, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  },
  noise(loop = true) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = loop; return s; },

  buildEngine() {
    const c = this.ctx;
    this.eng = { o1: c.createOscillator(), o2: c.createOscillator(), sub: c.createOscillator(), f: c.createBiquadFilter(), g: c.createGain() };
    const e = this.eng;
    e.o1.type = 'sawtooth'; e.o2.type = 'square'; e.sub.type = 'sine';
    e.f.type = 'lowpass'; e.f.Q.value = 6; e.f.frequency.value = 400;
    const g1 = c.createGain(); g1.gain.value = 0.5; const g2 = c.createGain(); g2.gain.value = 0.22; const g3 = c.createGain(); g3.gain.value = 0.7;
    e.o1.connect(g1).connect(e.f); e.o2.connect(g2).connect(e.f); e.sub.connect(g3).connect(e.f);
    e.f.connect(e.g); e.g.gain.value = 0; e.g.connect(this.sfx);
    e.o1.start(); e.o2.start(); e.sub.start();
    // tyre squeal
    const sq = this.squeal = { src: this.noise(), f: c.createBiquadFilter(), g: c.createGain() };
    sq.f.type = 'bandpass'; sq.f.frequency.value = 1900; sq.f.Q.value = 9; sq.g.gain.value = 0;
    sq.src.connect(sq.f).connect(sq.g).connect(this.sfx); sq.src.start();
    // wind at speed
    const wd = this.wind = { src: this.noise(), f: c.createBiquadFilter(), g: c.createGain() };
    wd.f.type = 'lowpass'; wd.f.frequency.value = 700; wd.g.gain.value = 0;
    wd.src.connect(wd.f).connect(wd.g).connect(this.sfx); wd.src.start();
  },
  buildAmbience() {
    const c = this.ctx;
    const surf = this.surf = { src: this.noise(), f: c.createBiquadFilter(), g: c.createGain(), lfo: c.createOscillator(), lg: c.createGain() };
    surf.f.type = 'lowpass'; surf.f.frequency.value = 600; surf.g.gain.value = 0;
    surf.lfo.frequency.value = 0.11; surf.lg.gain.value = 300; surf.lfo.connect(surf.lg).connect(surf.f.frequency); surf.lfo.start();
    surf.src.connect(surf.f).connect(surf.g).connect(this.sfx); surf.src.start();
    const rain = this.rain = { src: this.noise(), f: c.createBiquadFilter(), g: c.createGain() };
    rain.f.type = 'bandpass'; rain.f.frequency.value = 3800; rain.f.Q.value = .44; rain.g.gain.value = 0;
    rain.src.connect(rain.f).connect(rain.g).connect(this.sfx); rain.src.start();
    const city = this.city = { src: this.noise(), f: c.createBiquadFilter(), g: c.createGain() };
    city.f.type = 'lowpass'; city.f.frequency.value = 260; city.g.gain.value = 0.05;
    city.src.connect(city.f).connect(city.g).connect(this.sfx); city.src.start();
  },
  buildSiren() {
    const c = this.ctx;
    const s = this.siren = { o: c.createOscillator(), lfo: c.createOscillator(), lg: c.createGain(), g: c.createGain(), pan: c.createStereoPanner ? c.createStereoPanner() : null, f: c.createBiquadFilter() };
    s.o.type = 'square'; s.o.frequency.value = 900; s.lfo.type = 'triangle'; s.lfo.frequency.value = 0.45; s.lg.gain.value = 380;
    s.lfo.connect(s.lg).connect(s.o.frequency);
    s.f.type = 'bandpass'; s.f.frequency.value = 1100; s.f.Q.value = 1.2;
    s.g.gain.value = 0;
    s.o.connect(s.f).connect(s.g);
    if (s.pan) s.g.connect(s.pan).connect(this.sfx); else s.g.connect(this.sfx);
    s.o.start(); s.lfo.start();
  },

  // per-frame continuous sounds
  update(state) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, e = this.eng;
    if (state.driving) {
      const rpm = state.rpm, base = 34 + rpm * 120 + (state.gear || 1) * 4;
      e.o1.frequency.setTargetAtTime(base, t, 0.04); e.o2.frequency.setTargetAtTime(base * 1.007, t, 0.04); e.sub.frequency.setTargetAtTime(base / 2, t, 0.04);
      e.f.frequency.setTargetAtTime(220 + rpm * 1300 + state.throttle * 500, t, 0.05);
      e.g.gain.setTargetAtTime(0.06 + state.throttle * 0.05 + rpm * 0.03, t, 0.08);
      this.squeal.g.gain.setTargetAtTime(U.clamp((state.slip - 0.12) * 0.5, 0, 0.16), t, 0.05);
      this.wind.g.gain.setTargetAtTime(U.clamp(state.speed / 60, 0, 1) * 0.08, t, 0.2);
    } else {
      e.g.gain.setTargetAtTime(0, t, 0.15); this.squeal.g.gain.setTargetAtTime(0, t, 0.05); this.wind.g.gain.setTargetAtTime(0, t, 0.2);
    }
    this.surf.g.gain.setTargetAtTime(U.clamp(1 - state.shoreDist / 90, 0, 1) * 0.16, t, 0.3);
    this.rain.g.gain.setTargetAtTime(Weather.rain * (state.driving ? .055 : .13), t, .2);
    this.city.g.gain.setTargetAtTime(state.shoreDist > 60 ? 0.05 : 0.025, t, 0.5);
    const sd = state.sirenDist;
    this.siren.g.gain.setTargetAtTime(sd < 200 ? U.clamp(1 - sd / 200, 0, 1) * 0.11 : 0, t, 0.1);
    if (this.siren.pan) this.siren.pan.pan.setTargetAtTime(U.clamp(state.sirenPan || 0, -1, 1) * 0.8, t, 0.1);
    Radio.setActive(state.driving && !state.dead, state.radioDuck || 0);
  },

  env(gainNode, t, a, peak, dec) { gainNode.gain.setValueAtTime(0.0001, t); gainNode.gain.exponentialRampToValueAtTime(peak, t + a); gainNode.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); },
  shot(kind = 'pistol', dist = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, vol = U.clamp(1 - dist / 160, 0.05, 1);
    const n = this.noise(false), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(kind === 'smg' ? 5000 : 3800, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.18);
    n.connect(f).connect(g).connect(this.sfx); this.env(g, t, 0.002, 0.9 * vol, kind === 'smg' ? 0.12 : 0.22);
    n.start(t); n.stop(t + 0.4);
    const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    o.connect(og).connect(this.sfx); this.env(og, t, 0.002, 0.7 * vol, 0.15); o.start(t); o.stop(t + 0.3);
  },
  crash(strength = 1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, v = U.clamp(strength, 0.1, 1);
    const n = this.noise(false), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.8;
    n.connect(f).connect(g).connect(this.sfx); this.env(g, t, 0.003, 0.9 * v, 0.35); n.start(t); n.stop(t + 0.5);
    for (const fr of [180, 263]) { const o = c.createOscillator(), og = c.createGain(); o.type = 'square'; o.frequency.setValueAtTime(fr, t); o.frequency.exponentialRampToValueAtTime(fr * 0.6, t + 0.3); o.connect(og).connect(this.sfx); this.env(og, t, 0.002, 0.08 * v, 0.3); o.start(t); o.stop(t + 0.4); }
  },
  explosion(dist = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, v = U.clamp(1 - dist / 250, 0.1, 1);
    const n = this.noise(false), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(80, t + 1.8);
    n.connect(f).connect(g).connect(this.sfx); this.env(g, t, 0.005, 1.0 * v, 1.9); n.start(t); n.stop(t + 2.2);
    const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(25, t + 1);
    o.connect(og).connect(this.sfx); this.env(og, t, 0.005, 0.9 * v, 1.1); o.start(t); o.stop(t + 1.3);
  },
  horn() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, g = c.createGain(); g.connect(this.sfx);
    for (const fr of [392, 494]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = fr; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; o.connect(f).connect(g); o.start(t); o.stop(t + 0.45); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.02); g.gain.setValueAtTime(0.06, t + 0.38); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
  },
  punch() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, n = this.noise(false), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.value = 500; n.connect(f).connect(g).connect(this.sfx); this.env(g, t, 0.002, 0.6, 0.12); n.start(t); n.stop(t + 0.2);
  },
  splash() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, n = this.noise(false), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = 900; n.connect(f).connect(g).connect(this.sfx); this.env(g, t, 0.01, 0.5, 0.6); n.start(t); n.stop(t + 0.8);
  },
  // short musical stingers for UI moments
  sting(kind) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const seqs = {
      pass: [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36], [784, 0.6], [1047, 0.72]],
      fail: [[392, 0], [349, 0.2], [311, 0.4], [262, 0.7]],
      cash: [[1319, 0], [1760, 0.07]],
      wasted: [[110, 0], [104, 0.5], [98, 1.0]],
      start: [[392, 0], [523, 0.15], [659, 0.3]],
      pickup: [[880, 0], [1175, 0.06], [1568, 0.12]]
    };
    for (const [fr, d] of seqs[kind] || []) {
      const o = c.createOscillator(), g = c.createGain(); o.type = kind === 'wasted' ? 'sawtooth' : 'triangle'; o.frequency.value = fr;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'wasted' ? 600 : 4000;
      o.connect(f).connect(g).connect(this.sfx); this.env(g, t + d, 0.01, kind === 'wasted' ? 0.25 : 0.18, kind === 'wasted' ? 1.2 : 0.35); o.start(t + d); o.stop(t + d + 1.5);
    }
  }
};

// ---------------- RADIO: live procedural music ----------------
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const STATIONS = [
  { name: 'NEON FM 86.6', genre: '合成器浪潮 SYNTHWAVE', bpm: 100, root: 57, prog: [[0, 3, 7], [-4, 0, 3], [-9, -5, -2], [-2, 2, 5]], scale: [0, 3, 5, 7, 10], style: 'synth' },
  { name: 'WAVE 104 · 海岸慢拍', genre: 'LO-FI 爵士 CHILL', bpm: 82, root: 62, prog: [[0, 3, 7, 10], [5, 9, 12, 15], [-2, 2, 5, 9], [-3, 0, 3, 7]], scale: [0, 2, 3, 7, 9], style: 'lofi' },
  { name: 'FLASH 92 · 意式迪斯科', genre: 'ITALO DISCO', bpm: 120, root: 53, prog: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]], scale: [0, 2, 3, 5, 7, 10], style: 'disco' },
  { name: '电台关闭 · RADIO OFF', off: true }
];

const Radio = {
  index: 0, active: false, step: 0, nextTime: 0,
  init(audio) {
    this.A = audio; this.c = audio.ctx;
    this.bus = this.c.createGain(); this.bus.gain.value = 0.9;
    this.filter = this.c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 18000;
    this.bus.connect(this.filter).connect(audio.music);
    this.send = this.c.createGain(); this.send.gain.value = 0.5; this.bus.connect(this.send).connect(audio.reverb);
    this.timer = setInterval(() => this.schedule(), 25);
    this.rng = U.seeded(42);
  },
  get station() { return STATIONS[this.index]; },
  next(dir = 1) { this.index = (this.index + dir + STATIONS.length) % STATIONS.length; this.step = 0; this.rng = U.seeded(42 + this.index * 7); this.nextTime = this.c ? this.c.currentTime + 0.1 : 0; return this.station; },
  setActive(on, duck) {
    if (!this.c) return;
    const want = on && !this.station.off ? this.A.musicVolume * (1 - duck * 0.6) : 0;
    this.A.music.gain.setTargetAtTime(want, this.c.currentTime, on ? 0.3 : 0.15);
    if (on && !this.active) this.nextTime = this.c.currentTime + 0.05;
    this.active = on;
  },
  schedule() {
    if (!this.c || !this.active || this.station.off) return;
    const st = this.station, spb = 60 / st.bpm / 4;            // 16th-note length
    while (this.nextTime < this.c.currentTime + 0.12) { this.play16(st, this.step, this.nextTime, spb); this.step++; this.nextTime += spb; }
  },
  voice(type, freq, t, dur, vol, cutoff = 3000, detune = 0, dest = this.bus) {
    const c = this.c, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.Q.value = 2;
    o.connect(f).connect(g).connect(dest);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur + 0.05);
    return f;
  },
  kick(t, v = 0.9) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); o.connect(g).connect(this.bus); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); o.start(t); o.stop(t + 0.4); },
  snare(t, v = 0.4, tone = 1800) {
    const c = this.c, n = this.A.noise(false), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.value = tone; f.Q.value = 0.7; n.connect(f).connect(g).connect(this.bus);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); n.start(t); n.stop(t + 0.3);
    const s2 = c.createGain(); s2.gain.value = 0.6; g.connect(s2).connect(this.send);
  },
  hat(t, v = 0.08, open = false) {
    const c = this.c, n = this.A.noise(false), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = 7000; n.connect(f).connect(g).connect(this.bus);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.18 : 0.04)); n.start(t); n.stop(t + 0.25);
  },
  play16(st, step, t, spb) {
    const bar = Math.floor(step / 16), s = step % 16, chord = st.prog[bar % st.prog.length];
    const section = Math.floor(bar / 8) % 4;                // intro / verse / chorus / break
    const R = st.root, r = this.rng;
    if (st.style === 'synth') {
      if (section !== 3 && s % 4 === 0) this.kick(t, 0.8);
      if (section !== 0 && (s === 4 || s === 12)) this.snare(t, 0.32, 1500);
      if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.07 : 0.035);
      // pulsing bass, octave jumps
      this.voice('sawtooth', NOTE(R - 24 + chord[0] + (s % 4 === 2 ? 12 : 0)), t, spb * 0.9, 0.13, 500 + Math.sin(step * 0.05) * 250);
      if (s === 0) for (const n of chord) for (const d of [-9, 9]) this.voice('sawtooth', NOTE(R + n), t, spb * 15, 0.028, 1400, d);
      if (section >= 1 && s % 2 === 0) { const arp = chord[(s / 2) % chord.length] + 12; this.voice('square', NOTE(R + arp), t, spb * 1.2, 0.03, 2600); }
      if (section === 2 && (s === 0 || s === 6 || s === 10 || (s === 14 && r() < 0.5))) { const n = st.scale[Math.floor(r() * st.scale.length)] + 12; this.voice('sawtooth', NOTE(R + n), t, spb * 3, 0.05, 3200, 7); }
    } else if (st.style === 'lofi') {
      const swing = (s % 2 === 1) ? spb * 0.18 : 0;
      if (s === 0 || s === 10 || (s === 7 && r() < 0.4)) this.kick(t, 0.55);
      if (s === 4 || s === 12) this.snare(t, 0.16, 1100);
      if (s % 2 === 0) this.hat(t + swing, 0.025);
      if (s === 0 || (s === 8 && r() < 0.6)) for (const n of chord) { this.voice('triangle', NOTE(R + n), t + n * 0.003, spb * 14, 0.05, 1800); this.voice('sine', NOTE(R + n + 12), t, spb * 10, 0.015, 3000); }
      if (s % 4 === 0 || (s % 4 === 3 && r() < 0.3)) this.voice('sine', NOTE(R - 24 + chord[s % 8 === 4 ? 2 : 0]), t, spb * 3.5, 0.22, 400);
      if (section >= 1 && r() < 0.18) this.voice('sine', NOTE(R + 12 + st.scale[Math.floor(r() * st.scale.length)]), t + swing, spb * 2.5, 0.05, 2500);
    } else if (st.style === 'disco') {
      if (s % 4 === 0) this.kick(t, 0.85);
      if (s === 4 || s === 12) this.snare(t, 0.3, 2200);
      this.hat(t, s % 4 === 2 ? 0.09 : 0.03, s % 4 === 2);
      this.voice('sawtooth', NOTE(R - 24 + chord[0] + (s % 2 ? 12 : 0)), t, spb * 0.85, 0.12, 700);
      if (s % 4 === 2) for (const n of chord) this.voice('square', NOTE(R + n + 12), t, spb * 1.5, 0.018, 2200);
      if (section >= 1) { const n = chord[s % chord.length] + 24; this.voice('triangle', NOTE(R + n), t, spb * 0.8, 0.025, 4000); }
      if (section === 2 && s % 8 === 0) { const n = st.scale[Math.floor(r() * st.scale.length)] + 12; this.voice('sawtooth', NOTE(R + n), t, spb * 6, 0.04, 2800, 5); }
    }
  }
};
