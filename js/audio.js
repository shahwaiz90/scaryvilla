// Fully procedural Web Audio: no sound files needed.
const rnd = (a, b) => a + Math.random() * (b - a);

export class Sound {
  constructor() { this.ready = false; this.muted = false; }

  init() {
    if (this.ready) return;
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = C.createGain(); this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = C.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4;
    // 'muffle' lowpass is used while you press your ear to a door
    this.muffle = C.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000;
    this.master.connect(this.muffle); this.muffle.connect(comp); comp.connect(C.destination); this.comp = comp;

    this.verb = C.createConvolver(); this.verb.buffer = this._impulse(3.2, 2.4);
    this.verbIn = C.createGain(); this.verbIn.gain.value = 0.45;
    this.verbIn.connect(this.verb); this.verb.connect(this.master);
    this.dry = C.createGain(); this.dry.connect(this.master);

    this.fx = C.createGain(); this.fx.connect(this.dry);
    const fxWet = C.createGain(); fxWet.gain.value = 0.5; this.fx.connect(fxWet); fxWet.connect(this.verbIn);

    const len = C.sampleRate * 2;
    this.nbuf = C.createBuffer(1, len, C.sampleRate);
    const d = this.nbuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.distCurve = new Float32Array(1024).map((_, i) => { const x = i / 512 - 1; return Math.tanh(x * 4); });

    this.ladyP = this.panner(0, 1.6, 0);
    this.ladyListen = C.createGain(); this.ladyListen.gain.value = 0;
    this.ladyP.connect(this.ladyListen); this.ladyListen.connect(comp);
    this._ambience();
    this.ready = true;
  }

  get now() { return this.ctx.currentTime; }

  setMuted(m) {
    this.muted = m;
    if (this.ready) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.now, 0.05);
  }

  _impulse(dur, decay) {
    const C = this.ctx, n = C.sampleRate * dur, b = C.createBuffer(2, n, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = b.getChannelData(ch);
      for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return b;
  }

  panner(x, y, z) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse';
    p.refDistance = 1.6; p.rolloffFactor = 1.3; p.maxDistance = 60;
    this.setPos(p, x, y, z);
    p.connect(this.dry);
    const w = this.ctx.createGain(); w.gain.value = 0.6; p.connect(w); w.connect(this.verbIn);
    return p;
  }

  setPos(p, x, y, z) {
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }
    else p.setPosition(x, y, z);
  }

  setListener(pos, fwd) {
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z;
      l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z;
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0); }
  }

  noise() { const s = this.ctx.createBufferSource(); s.buffer = this.nbuf; s.loop = true; return s; }

  env(param, t, a, peak, d) {
    param.setValueAtTime(0.0001, t);
    param.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    param.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  _osc(type, freq) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = freq; return o; }
  _filt(type, freq, Q = 1) { const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = Q; return f; }
  _gain(v = 0) { const g = this.ctx.createGain(); g.gain.value = v; return g; }

  // ---------- ambience ----------
  _ambience() {
    const C = this.ctx;
    const g = this._gain(0.05), lp = this._filt('lowpass', 150);
    [43.6, 44.1, 65.4].forEach(f => { const o = this._osc('sawtooth', f); o.connect(lp); o.start(); });
    lp.connect(g); g.connect(this.dry);
    // wind
    const n = this.noise(), bp = this._filt('bandpass', 500, 0.8), wg = this._gain(0.035);
    const lfo = this._osc('sine', 0.06), lg = this._gain(300);
    lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
    const lfo2 = this._osc('sine', 0.13), lg2 = this._gain(0.02);
    lfo2.connect(lg2); lg2.connect(wg.gain); lfo2.start();
    n.connect(bp); bp.connect(wg); wg.connect(this.dry); wg.connect(this.verbIn); n.start();
    // rain on the windows
    const rn = this.noise(), rhp = this._filt('highpass', 1200), rlp = this._filt('lowpass', 7000), rg = this._gain(0.022);
    rn.connect(rhp); rhp.connect(rlp); rlp.connect(rg); rg.connect(this.dry); rn.start(0, 0.7);
    this.rainG = rg; this.rainLP = rlp;
    // surf on the beach: low rumbling noise that swells and draws back, only heard outside
    const sn = this.noise(), slp = this._filt('lowpass', 420), sg = this._gain(0), swell = this._gain(0);
    const sl = this._osc('sine', 0.13), slg = this._gain(0.5), sb = this.ctx.createConstantSource(); sb.offset.value = 0.5;
    sl.connect(slg); slg.connect(swell.gain); sb.connect(swell.gain); sl.start(); sb.start();
    sn.connect(slp); slp.connect(swell); swell.connect(sg); sg.connect(this.dry); sn.start(0, 1.3);
    this.surfG = sg;
    // tension pad (gain driven by lady proximity)
    this.tension = this._gain(0);
    const tl = this._filt('lowpass', 2000);
    [880, 932, 1245].forEach(f => { const o = this._osc('sine', f); o.connect(tl); o.start(); });
    tl.connect(this.tension); this.tension.connect(this.dry);
  }

  // outside, the rain is loud and close instead of muffled behind glass (o: 0 inside .. 1 outside)
  setOutdoor(o) {
    if (!this.ready || !this.rainG || Math.abs((this._out ?? -1) - o) < 0.02) return;
    this._out = o;
    this.rainG.gain.setTargetAtTime(0.022 + o * 0.075, this.now, 0.3);
    this.rainLP.frequency.setTargetAtTime(7000 + o * 5000, this.now, 0.3);
    if (this.surfG) this.surfG.gain.setTargetAtTime(o * 0.11, this.now, 0.5);
  }

  setTension(v) { if (this.ready) this.tension.gain.setTargetAtTime(v * 0.035, this.now, 0.4); }

  // ---------- player ----------
  footstep(vol = 0.4) {
    const t = this.now, n = this.noise(), f = this._filt('bandpass', rnd(300, 600), 1.2), g = this._gain();
    this.env(g.gain, t, 0.004, vol, 0.13);
    n.connect(f); f.connect(g); g.connect(this.fx); n.start(t, rnd(0, 1.5)); n.stop(t + 0.25);
    const o = this._osc('sine', 110), g2 = this._gain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.1);
    this.env(g2.gain, t, 0.003, vol * 0.7, 0.1);
    o.connect(g2); g2.connect(this.fx); o.start(t); o.stop(t + 0.2);
  }

  creak(vol = 0.35, dest = this.fx, long = false) {
    const t = this.now, dur = long ? rnd(1.0, 1.6) : rnd(0.45, 0.9);
    const o = this._osc('sawtooth', 100), base = long ? rnd(90, 160) : rnd(60, 120);
    const curve = new Float32Array(24).map((_, i) => base * (1 + 0.5 * Math.sin(i * 0.7 + rnd(0, 1)) + rnd(0, 0.35)));
    o.frequency.setValueCurveAtTime(curve, t, dur);
    const bp = this._filt('bandpass', rnd(700, 1300), 5), g = this._gain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.06);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const lfo = this._osc('square', rnd(18, 40)), lg = this._gain(vol * 0.6);
    lfo.connect(lg); lg.connect(g.gain);
    o.connect(bp); bp.connect(g); g.connect(dest);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }

  crash(vol = 0.9, dest = this.fx) {
    const t = this.now, n = this.noise(), hp = this._filt('highpass', 1600), g = this._gain();
    this.env(g.gain, t, 0.005, vol, 0.6);
    n.connect(hp); hp.connect(g); g.connect(dest); n.start(t); n.stop(t + 0.8);
    for (let i = 0; i < 9; i++) {
      const st = t + rnd(0, 0.25), o = this._osc('sine', rnd(2200, 6500)), og = this._gain();
      this.env(og.gain, st, 0.002, vol * 0.15, rnd(0.2, 0.7));
      o.connect(og); og.connect(dest); o.start(st); o.stop(st + 0.9);
    }
    const o = this._osc('sine', 90), g2 = this._gain();
    o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    this.env(g2.gain, t, 0.003, vol * 0.8, 0.25); o.connect(g2); g2.connect(dest); o.start(t); o.stop(t + 0.4);
  }

  click() {
    const t = this.now, n = this.noise(), f = this._filt('bandpass', 3000, 3), g = this._gain();
    this.env(g.gain, t, 0.001, 0.3, 0.03);
    n.connect(f); f.connect(g); g.connect(this.fx); n.start(t); n.stop(t + 0.06);
  }

  locked() {
    for (let i = 0; i < 4; i++) {
      const t = this.now + i * 0.09 + rnd(0, 0.03), n = this.noise(), f = this._filt('bandpass', rnd(2000, 4000), 6), g = this._gain();
      this.env(g.gain, t, 0.001, 0.5, 0.06);
      n.connect(f); f.connect(g); g.connect(this.fx); n.start(t); n.stop(t + 0.1);
    }
  }

  chime() {
    const t = this.now;
    [880, 1318.5, 1760].forEach((f, i) => {
      const o = this._osc('sine', f), g = this._gain(), st = t + i * 0.08;
      this.env(g.gain, st, 0.005, 0.18, 1.6); o.connect(g); g.connect(this.fx); o.start(st); o.stop(st + 1.8);
    });
  }

  heartbeat(vol = 0.5) {
    [0, 0.2].forEach((off, i) => {
      const t = this.now + off, o = this._osc('sine', 62), g = this._gain();
      o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.15);
      this.env(g.gain, t, 0.005, vol * (i ? 0.7 : 1), 0.18);
      o.connect(g); g.connect(this.dry); o.start(t); o.stop(t + 0.3);
    });
  }

  stinger() {
    const t = this.now, lp = this._filt('lowpass', 400, 2), g = this._gain();
    lp.frequency.exponentialRampToValueAtTime(5000, t + 0.25);
    lp.frequency.exponentialRampToValueAtTime(800, t + 2.5);
    this.env(g.gain, t, 0.04, 0.16, 2.6);
    [311, 330, 349, 466, 494, 698, 740].forEach(f => {
      const o = this._osc('sawtooth', f); o.detune.value = rnd(-15, 15);
      o.connect(lp); o.start(t); o.stop(t + 3);
    });
    lp.connect(g); g.connect(this.fx);
  }

  // ---------- noise makers ----------
  clatter(vol = 0.7, dest = this.fx) {
    // bottles rolling and clinking
    for (let i = 0; i < 10; i++) {
      const t = this.now + rnd(0, 0.9) * (i / 10 + 0.1);
      const o = this._osc('sine', rnd(1400, 3800)), g = this._gain();
      this.env(g.gain, t, 0.002, vol * rnd(0.08, 0.2), rnd(0.08, 0.35));
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.5);
      const n = this.noise(), bp = this._filt('bandpass', rnd(2500, 5000), 4), ng = this._gain();
      this.env(ng.gain, t, 0.001, vol * 0.25, 0.04);
      n.connect(bp); bp.connect(ng); ng.connect(dest); n.start(t, rnd(0, 1)); n.stop(t + 0.08);
    }
  }

  crunch(vol = 0.4, dest = this.fx) {
    for (let i = 0; i < 5; i++) {
      const t = this.now + rnd(0, 0.12), n = this.noise(), hp = this._filt('highpass', rnd(2500, 4500)), g = this._gain();
      this.env(g.gain, t, 0.001, vol * rnd(0.4, 1), rnd(0.02, 0.07));
      n.connect(hp); hp.connect(g); g.connect(dest); n.start(t, rnd(0, 1.5)); n.stop(t + 0.1);
    }
  }

  piano(dest = this.fx, vol = 0.6) {
    // a dissonant, slightly out-of-tune cluster
    const t = this.now, notes = [41, 42, 47, 53, 54, 59].map(n => 440 * Math.pow(2, (n - 49) / 12));
    notes.forEach((f, i) => {
      [1, 2, 3].forEach((h, k) => {
        const o = this._osc(k ? 'sine' : 'triangle', f * h * (1 + rnd(-0.006, 0.006))), g = this._gain(), st = t + i * 0.015;
        this.env(g.gain, st, 0.004, vol * 0.12 / (k + 1), rnd(2.0, 3.2) / (k + 1));
        o.connect(g); g.connect(dest); o.start(st); o.stop(st + 3.5);
      });
    });
  }

  gramophone(dest, dur = 12) {
    // a warbling old waltz with crackle
    const t = this.now, mel = [0, 4, 7, 12, 11, 7, 9, 5, 4, 2, 4, 0, -1, 2, 7, 5, 4, 0], nd = 0.42, base = 392;
    const lp = this._filt('lowpass', 1800), hp = this._filt('highpass', 300), out = this._gain(0.6);
    lp.connect(hp); hp.connect(out); out.connect(dest);
    const wow = this._osc('sine', 0.6), wg = this._gain(14); wow.connect(wg); wow.start(t); wow.stop(t + dur);
    const steps = Math.floor(dur / nd);
    for (let i = 0; i < steps; i++) {
      const st = t + i * nd, f = base * Math.pow(2, mel[i % mel.length] / 12);
      const o = this._osc('triangle', f), g = this._gain(); wg.connect(o.detune);
      this.env(g.gain, st, 0.01, 0.35, nd * 0.9);
      o.connect(g); g.connect(lp); o.start(st); o.stop(st + nd + 0.05);
      if (i % 3 === 0) {   // oom-pah bass on the downbeat
        const b = this._osc('sine', base / 4 * Math.pow(2, [0, 5, 7][(i / 3 | 0) % 3] / 12)), bg = this._gain();
        this.env(bg.gain, st, 0.01, 0.3, nd * 1.5); b.connect(bg); bg.connect(lp); b.start(st); b.stop(st + nd * 2);
      }
    }
    const n = this.noise(), cr = this._filt('highpass', 3000), cg = this._gain(0.05);
    n.connect(cr); cr.connect(cg); cg.connect(dest); n.start(t); n.stop(t + dur);
  }

  clockChime(dest, count = 3) {
    for (let i = 0; i < count; i++) {
      const t = this.now + i * 1.6;
      [196, 392, 587, 784].forEach((f, k) => {
        const o = this._osc('sine', f * (1 + rnd(-0.002, 0.002))), g = this._gain();
        this.env(g.gain, t, 0.005, 0.35 / (k + 1), 2.5 / (k * 0.5 + 1));
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + 3);
      });
    }
  }

  armor(dest = this.fx, vol = 0.8) {
    // a suit of armour rattling and clanging
    const t0 = this.now;
    for (let i = 0; i < 7; i++) {
      const t = t0 + i * rnd(0.05, 0.12) + (i > 3 ? 0.25 : 0);
      [rnd(300, 500), rnd(900, 1400), rnd(2100, 3200)].forEach((f, k) => {
        const o = this._osc('square', f), bp = this._filt('bandpass', f, 12), g = this._gain();
        this.env(g.gain, t, 0.001, vol * (0.25 - k * 0.06) * (1 - i / 9), rnd(0.15, 0.5));
        o.connect(bp); bp.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.6);
      });
      const n = this.noise(), hp = this._filt('highpass', 3000), ng = this._gain();
      this.env(ng.gain, t, 0.001, vol * 0.3, 0.05); n.connect(hp); hp.connect(ng); ng.connect(dest); n.start(t, rnd(0, 1)); n.stop(t + 0.1);
    }
  }

  musicBox(dest, dur = 16) {
    // tinkling lullaby, slightly detuned
    const t = this.now, mel = [12, 7, 9, 4, 5, 0, 2, 7, 12, 11, 9, 7, 5, 4, 2, 0], nd = 0.38, base = 880;
    const steps = Math.floor(dur / nd);
    for (let i = 0; i < steps; i++) {
      const st = t + i * nd * (1 + i / steps * 0.25), f = base * Math.pow(2, mel[i % mel.length] / 12) * (1 + rnd(-0.004, 0.004));
      [1, 3.98].forEach((h, k) => {
        const o = this._osc('sine', f * h), g = this._gain();
        this.env(g.gain, st, 0.002, k ? 0.04 : 0.22, k ? 0.2 : 1.1);
        o.connect(g); g.connect(dest); o.start(st); o.stop(st + 1.3);
      });
    }
  }

  chimes(dest = this.fx, vol = 0.5) {
    const t0 = this.now, notes = [1047, 1175, 1397, 1568, 1760];
    for (let i = 0; i < 9; i++) {
      const t = t0 + rnd(0, 1.2), f = notes[(Math.random() * notes.length) | 0];
      [1, 2.76].forEach((h, k) => {
        const o = this._osc('sine', f * h), g = this._gain();
        this.env(g.gain, t, 0.002, vol * (k ? 0.04 : 0.12), rnd(1.0, 2.2));
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + 2.5);
      });
    }
  }

  splash(vol = 0.4) {
    const t = this.now, n = this.noise(), bp = this._filt('bandpass', rnd(900, 1600), 1.2), g = this._gain();
    bp.frequency.exponentialRampToValueAtTime(400, t + 0.25);
    this.env(g.gain, t, 0.01, vol, 0.3);
    n.connect(bp); bp.connect(g); g.connect(this.fx); n.start(t, rnd(0, 1)); n.stop(t + 0.4);
    for (let i = 0; i < 3; i++) {   // droplets
      const st = t + rnd(0.05, 0.3), o = this._osc('sine', rnd(900, 1800)), og = this._gain();
      o.frequency.exponentialRampToValueAtTime(rnd(2000, 3000), st + 0.04);
      this.env(og.gain, st, 0.002, vol * 0.25, 0.05); o.connect(og); og.connect(this.fx); o.start(st); o.stop(st + 0.1);
    }
  }

  squeak(vol = 0.5) {
    const t = this.now, o = this._osc('square', 900), bp = this._filt('bandpass', 1800, 4), g = this._gain();
    o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(1500, t + 0.12); o.frequency.exponentialRampToValueAtTime(1100, t + 0.25);
    this.env(g.gain, t, 0.01, vol * 0.4, 0.25);
    o.connect(bp); bp.connect(g); g.connect(this.fx); o.start(t); o.stop(t + 0.35);
  }

  phoneRing(dest, dur = 2) {
    // old bell telephone: two bells hammered at ~20 Hz
    const t = this.now;
    [[0, 0.9], [1.2, 2.1]].forEach(([a, b]) => {
      if (a > dur) return;
      const st = t + a, len = b - a;
      [1250, 1580].forEach(f => {
        const o = this._osc('triangle', f), g = this._gain(0), am = this._osc('square', 20), ag = this._gain(0.18);
        am.connect(ag); ag.connect(g.gain);
        const env = this._gain(); env.gain.setValueAtTime(0.0001, st); env.gain.linearRampToValueAtTime(0.6, st + 0.02);
        env.gain.setValueAtTime(0.6, st + len - 0.05); env.gain.linearRampToValueAtTime(0.0001, st + len);
        o.connect(g); g.connect(env); env.connect(dest);
        [o, am].forEach(s => { s.start(st); s.stop(st + len + 0.05); });
      });
    });
  }

  thunder(delay = 1.5, vol = 0.8) {
    const t = this.now + delay, n = this.noise(), lp = this._filt('lowpass', 900), g = this._gain();
    lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(120, t + 3.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.08);
    g.gain.exponentialRampToValueAtTime(vol * 0.5, t + 0.6); g.gain.exponentialRampToValueAtTime(vol * 0.7, t + 1.0);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
    n.connect(lp); lp.connect(g); g.connect(this.dry); g.connect(this.verbIn); n.start(t); n.stop(t + 4.6);
  }

  // ---------- thrown objects ----------
  oneShot(x, y, z, fn, ms = 3000) { const p = this.panner(x, y, z); fn(p); setTimeout(() => p.disconnect(), ms); }

  canClang(dest, vol = 0.6) {
    const t = this.now;
    [rnd(700, 900), rnd(1700, 2100), rnd(3100, 3600)].forEach((f, k) => {
      const o = this._osc('sine', f), g = this._gain();
      this.env(g.gain, t, 0.001, vol * (0.3 - k * 0.07), rnd(0.15, 0.4));
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.5);
    });
    const n = this.noise(), bp = this._filt('bandpass', 2500, 2), ng = this._gain();
    this.env(ng.gain, t, 0.001, vol * 0.4, 0.05); n.connect(bp); bp.connect(ng); ng.connect(dest); n.start(t, rnd(0, 1)); n.stop(t + 0.1);
  }

  thud(dest, vol = 0.7) {
    const t = this.now, o = this._osc('sine', 120), g = this._gain();
    o.frequency.exponentialRampToValueAtTime(50, t + 0.12);
    this.env(g.gain, t, 0.003, vol, 0.18); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.3);
    const n = this.noise(), lp = this._filt('lowpass', 900), ng = this._gain();
    this.env(ng.gain, t, 0.002, vol * 0.6, 0.08); n.connect(lp); lp.connect(ng); ng.connect(dest); n.start(t, rnd(0, 1)); n.stop(t + 0.15);
  }

  swish() {
    const t = this.now, n = this.noise(), bp = this._filt('bandpass', 1200, 1), g = this._gain();
    bp.frequency.exponentialRampToValueAtTime(400, t + 0.2);
    this.env(g.gain, t, 0.03, 0.12, 0.15); n.connect(bp); bp.connect(g); g.connect(this.fx); n.start(t, rnd(0, 1)); n.stop(t + 0.25);
  }

  pickup() {
    const t = this.now, o = this._osc('triangle', 520), g = this._gain();
    o.frequency.exponentialRampToValueAtTime(780, t + 0.06);
    this.env(g.gain, t, 0.003, 0.12, 0.1); o.connect(g); g.connect(this.fx); o.start(t); o.stop(t + 0.15);
  }

  // ear to the door: muffle the world, bring her sounds forward
  setListening(on) {
    if (!this.ready) return;
    this.muffle.frequency.setTargetAtTime(on ? 700 : 20000, this.now, 0.15);
    this.ladyListen.gain.setTargetAtTime(on ? 2.2 : 0, this.now, 0.15);
  }

  coin() {
    const t = this.now;
    [1568, 2093].forEach((f, i) => {
      const o = this._osc('square', f), lp = this._filt('lowpass', 4000), g = this._gain(), st = t + i * 0.07;
      this.env(g.gain, st, 0.002, 0.06, 0.18); o.connect(lp); lp.connect(g); g.connect(this.fx); o.start(st); o.stop(st + 0.25);
    });
  }

  hintPing() {
    const t = this.now;
    [660, 990, 1320].forEach((f, i) => {
      const o = this._osc('sine', f), g = this._gain(), st = t + i * 0.12;
      this.env(g.gain, st, 0.01, 0.12, 0.9); o.connect(g); g.connect(this.fx); o.start(st); o.stop(st + 1);
    });
  }

  pop(dest, vol = 0.9) {
    // a firecracker going off
    const t = this.now, n = this.noise(), hp = this._filt('highpass', 900), g = this._gain();
    this.env(g.gain, t, 0.001, vol, 0.12); n.connect(hp); hp.connect(g); g.connect(dest); n.start(t, rnd(0, 1)); n.stop(t + 0.2);
    const o = this._osc('sine', 140), og = this._gain();
    o.frequency.exponentialRampToValueAtTime(40, t + 0.1);
    this.env(og.gain, t, 0.001, vol * 0.8, 0.12); o.connect(og); og.connect(dest); o.start(t); o.stop(t + 0.2);
  }

  charm() {
    const t = this.now;
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      const o = this._osc('sine', f), g = this._gain(), st = t + i * 0.05;
      this.env(g.gain, st, 0.01, 0.18, 2.2); o.connect(g); g.connect(this.fx); o.start(st); o.stop(st + 2.4);
    });
  }

  // a recorded voice line, slowed a touch, filtered and placed in the room it comes from
  playClip(url, x, y, z, vol = 0.9, rate = 0.94) {
    if (!this.ready) return Promise.resolve();
    this.clipCache = this.clipCache || new Map();
    const get = this.clipCache.get(url) || fetch(url).then(r => r.arrayBuffer()).then(b => this.ctx.decodeAudioData(b));
    this.clipCache.set(url, get);
    return get.then(buf => new Promise(resolve => {
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
      const lp = this._filt('lowpass', 5200), g = this._gain(vol);
      const p = this.panner(x, y, z); p.refDistance = 3; p.rolloffFactor = 0.9;
      src.connect(lp); lp.connect(g); g.connect(p);
      src.onended = () => { setTimeout(() => p.disconnect(), 3000); resolve(); };
      src.start();
    }));
  }

  // the Physician's hand bell
  bell(dest, vol = 0.8) {
    for (let k = 0; k < 6; k++) {
      const t = this.now + k * 0.22;
      [1180, 2950, 4300].forEach((f, i) => {
        const o = this._osc('sine', f * (1 + rnd(-0.004, 0.004))), g = this._gain();
        this.env(g.gain, t, 0.002, vol * [0.35, 0.15, 0.06][i], 1.4 / (i + 1));
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + 1.6);
      });
    }
  }
  // a little girl giggling
  giggle(dest, vol = 0.6) {
    const t0 = this.now, n = 5 + ((Math.random() * 4) | 0);
    for (let k = 0; k < n; k++) {
      const t = t0 + k * rnd(0.11, 0.16), f = rnd(780, 980) * (1 - k * 0.025);
      const o = this._osc('triangle', f), g = this._gain(), bp = this._filt('bandpass', 2400, 2);
      o.frequency.setValueAtTime(f * 1.15, t); o.frequency.exponentialRampToValueAtTime(f * 0.85, t + 0.09);
      this.env(g.gain, t, 0.008, vol * 0.3, 0.08); o.connect(bp); bp.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.14);
      const nz = this.noise(), hp = this._filt('highpass', 3500), ng = this._gain();
      this.env(ng.gain, t, 0.005, vol * 0.08, 0.06); nz.connect(hp); hp.connect(ng); ng.connect(dest); nz.start(t, rnd(0, 1)); nz.stop(t + 0.1);
    }
  }
  // the crawler's wail
  wail(dest, vol = 0.8) {
    const t = this.now, dur = 2.2, o = this._osc('sawtooth', 160), o2 = this._osc('sawtooth', 163);
    [o, o2].forEach(x => { x.frequency.setValueAtTime(140, t); x.frequency.linearRampToValueAtTime(420, t + 0.5); x.frequency.linearRampToValueAtTime(110, t + dur); });
    const bp = this._filt('bandpass', 900, 1.5), g = this._gain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.5, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(bp); o2.connect(bp); bp.connect(g); g.connect(dest);
    [o, o2].forEach(x => { x.start(t); x.stop(t + dur + 0.05); });
  }

  // ---------- the lady ----------
  moan(dest = this.ladyP) {
    const t = this.now, dur = rnd(2.0, 3.2), f0 = rnd(190, 250);
    const o = this._osc('triangle', f0);
    o.frequency.setValueAtTime(f0 * 1.15, t); o.frequency.linearRampToValueAtTime(f0 * 0.7, t + dur);
    const vib = this._osc('sine', 5.5), vg = this._gain(f0 * 0.035); vib.connect(vg); vg.connect(o.frequency);
    const lp = this._filt('lowpass', 1000, 3), g = this._gain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.5);
    g.gain.setValueAtTime(0.5, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(dest);
    const n = this.noise(), bp = this._filt('bandpass', 1100, 2), ng = this._gain();
    this.env(ng.gain, t, 0.5, 0.15, dur - 0.5); n.connect(bp); bp.connect(ng); ng.connect(dest);
    [o, vib, n].forEach(s => { s.start(t); s.stop(t + dur + 0.1); });
  }

  whisper(dest = this.ladyP, vol = 0.9) {
    const t = this.now, dur = rnd(1.4, 2.4), n = this.noise(), g = this._gain();
    const am = new Float32Array(32).map(() => Math.pow(Math.random(), 1.5) * vol);
    am[0] = 0; am[31] = 0;
    g.gain.setValueCurveAtTime(am, t, dur);
    [rnd(500, 900), rnd(1400, 2600), rnd(3000, 4500)].forEach(f => {
      const bp = this._filt('bandpass', f, 9);
      bp.frequency.setValueCurveAtTime(new Float32Array(10).map(() => f * rnd(0.7, 1.3)), t, dur);
      n.connect(bp); bp.connect(g);
    });
    g.connect(dest); n.start(t, rnd(0, 1)); n.stop(t + dur + 0.05);
  }

  hum(dest = this.ladyP) {
    const t = this.now, notes = [0, 3, 7, 8, 7, 3, 2, 0, -2, 0], base = rnd(300, 340), nd = 0.55;
    const o = this._osc('triangle', base), lp = this._filt('lowpass', 1300), g = this._gain();
    notes.forEach((s, i) => o.frequency.setTargetAtTime(base * Math.pow(2, s / 12), t + i * nd, 0.05));
    const vib = this._osc('sine', 5), vg = this._gain(6); vib.connect(vg); vg.connect(o.frequency);
    const dur = notes.length * nd;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.3);
    g.gain.setValueAtTime(0.28, t + dur - 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(dest);
    [o, vib].forEach(s => { s.start(t); s.stop(t + dur + 0.1); });
  }

  hiss(dest = this.ladyP) {
    const t = this.now, n = this.noise(), bp = this._filt('bandpass', rnd(700, 1100), 1.5), g = this._gain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.45, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    n.connect(bp); bp.connect(g); g.connect(dest); n.start(t, rnd(0, 1)); n.stop(t + 0.9);
  }

  shuffle(vol = 0.3, dest = this.ladyP) {
    const t = this.now, n = this.noise(), lp = this._filt('lowpass', 450), g = this._gain();
    this.env(g.gain, t, 0.05, vol, 0.25);
    n.connect(lp); lp.connect(g); g.connect(dest); n.start(t, rnd(0, 1)); n.stop(t + 0.4);
  }

  scream(vol = 0.8, dest = this.ladyP, dur = 1.4) {
    const t = this.now, ws = this.ctx.createWaveShaper(); ws.curve = this.distCurve;
    const bp = this._filt('bandpass', 1700, 0.7), g = this._gain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.04);
    g.gain.setValueAtTime(vol, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    [620, 670, 735, 1240].forEach(f => {
      const o = this._osc('sawtooth', f);
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.7, t + 0.25);
      o.frequency.exponentialRampToValueAtTime(f * 0.8, t + dur);
      const vib = this._osc('sine', rnd(9, 14)), vg = this._gain(f * 0.04); vib.connect(vg); vg.connect(o.frequency);
      o.connect(ws); o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
    });
    const n = this.noise(), hp = this._filt('highpass', 2000), ng = this._gain(0.4);
    n.connect(hp); hp.connect(ng); ng.connect(g); n.start(t); n.stop(t + dur);
    ws.connect(bp); bp.connect(g); g.connect(dest);
  }

  jumpscare() {
    this.scream(1.0, this.fx, 2.0);
    this.stinger();
    const t = this.now, o = this._osc('sine', 60), g = this._gain();
    o.frequency.exponentialRampToValueAtTime(28, t + 1.2);
    this.env(g.gain, t, 0.01, 1.0, 1.4); o.connect(g); g.connect(this.dry); o.start(t); o.stop(t + 1.6);
  }

  // distant ambient scare at a world position
  knock(x, y, z) {
    const p = this.panner(x, y, z);
    for (let i = 0; i < 3; i++) {
      const t = this.now + i * rnd(0.35, 0.5), o = this._osc('sine', 80), g = this._gain();
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      this.env(g.gain, t, 0.003, 0.8, 0.2); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.3);
      const n = this.noise(), lp = this._filt('lowpass', 600), ng = this._gain();
      this.env(ng.gain, t, 0.002, 0.5, 0.08); n.connect(lp); lp.connect(ng); ng.connect(p); n.start(t); n.stop(t + 0.15);
    }
    setTimeout(() => p.disconnect(), 3000);
  }

  doorCreakAt(x, y, z, vol = 0.5) {
    const p = this.panner(x, y, z);
    this.creak(vol, p, true);
    setTimeout(() => p.disconnect(), 3000);
  }

  bigDoor() {
    this.creak(0.5, this.fx, true);
    setTimeout(() => this.creak(0.4, this.fx, true), 500);
  }
}
