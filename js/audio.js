// Audio: narration / phoneme / word clips (audio/*.mp3) plus synthesised sound effects and shop music.
// Clip promises resolve on the game clock (so the ?speed and __step test hooks stay in sync).

export class AudioSys {
  constructor(clock) {
    this.clock = clock;           // { wait(sec) }
    this.ctx = null;
    this.cache = new Map();
    this.voiceSrc = null;
    this.voiceToken = 0;
    this.muted = /[?&]mute/.test(location.search);
    this.scareBig = true;
    this.musicMode = 'off';
    this.radio = false;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 1; this.master.connect(ctx.destination);
    this.voice = ctx.createGain(); this.voice.gain.value = 1.0; this.voice.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.42; this.sfx.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0.0; this.musicBus.connect(this.master);
    this.duck = ctx.createGain(); this.duck.gain.value = 1; this.duck.connect(this.musicBus);
    // shared noise buffer
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    // distortion curve for screams/growls
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 6); }
    this.distCurve = curve;
    this._startMusic();
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 1; }

  load(name) {
    if (!this.cache.has(name)) {
      const p = fetch('audio/' + name + '.mp3')
        .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(b => new Promise((ok, no) => {
          const ctx = this.ctx || (this._decodeCtx ||= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 24000));
          ctx.decodeAudioData(b, ok, no);
        }))
        .catch(() => null);
      this.cache.set(name, p);
    }
    return this.cache.get(name);
  }
  preload(names) { return Promise.all(names.map(n => this.load(n))); }

  stopVoice() {
    this.voiceToken++;
    if (this.voiceSrc) { try { this.voiceSrc.stop(); } catch (e) { /* already stopped */ } this.voiceSrc = null; }
    this._unduck();
  }

  // play a clip on the voice bus, interrupting whatever is speaking. Resolves true when finished,
  // false if something else interrupted it.
  async say(name, { rate = 1, keep = false, gap = 0.08 } = {}) {
    if (!keep) this.stopVoice();
    const token = this.voiceToken;
    const buf = await this.load(name);
    if (token !== this.voiceToken) return false;
    const dur = buf ? buf.duration / rate : 0.6;
    if (buf && this.ctx) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.playbackRate.value = rate;
      src.connect(this.voice); src.start();
      this.voiceSrc = src;
      this._duckOn();
    }
    await this.clock.wait(dur + gap);
    if (token !== this.voiceToken) return false;
    this.voiceSrc = null;
    this._unduck();
    return true;
  }
  // play several clips in a row; stops early (false) if interrupted
  async sayAll(names, opts) {
    for (const n of names) if (!(await this.say(n, opts))) return false;
    return true;
  }
  // a clip that does not interrupt the voice (customer babble, etc.)
  async clip(name, { rate = 1, gain = 1, bus = 'sfx' } = {}) {
    const buf = await this.load(name);
    if (!buf || !this.ctx) return;
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = gain;
    src.connect(g); g.connect(bus === 'voice' ? this.voice : this.sfx); src.start();
  }

  _duckOn() { if (this.duck) this.duck.gain.setTargetAtTime(0.3, this.ctx.currentTime, 0.08); }
  _unduck() { if (this.duck && this.ctx) this.duck.gain.setTargetAtTime(1, this.ctx.currentTime, 0.3); }

  // ---------- synth helpers ----------
  _t() { return this.ctx.currentTime; }
  tone(freq, dur, { type = 'sine', gain = 0.3, slide = null, delay = 0, attack = 0.005, out = null, detune = 0 } = {}) {
    if (!this.ctx) return;
    const t = this._t() + delay;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out || this.sfx); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  noise(dur, { freq = 1000, q = 1, type = 'bandpass', gain = 0.3, delay = 0, slide = null, attack = 0.005, out = null } = {}) {
    if (!this.ctx) return;
    const t = this._t() + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slide) f.frequency.exponentialRampToValueAtTime(slide, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out || this.sfx);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // ---------- effects ----------
  pop() { this.tone(620, 0.08, { type: 'sine', gain: 0.25, slide: 900 }); }
  tap() { this.tone(900, 0.05, { type: 'triangle', gain: 0.15 }); }
  doorbell() { this.tone(1318, 0.9, { gain: 0.28 }); this.tone(1046, 1.2, { gain: 0.28, delay: 0.32 }); }
  coin(n = 1) { for (let i = 0; i < n; i++) { this.tone(988, 0.08, { type: 'square', gain: 0.08, delay: i * 0.09 }); this.tone(1319, 0.25, { type: 'square', gain: 0.08, delay: i * 0.09 + 0.07 }); } }
  beep() { this.tone(1850, 0.09, { type: 'square', gain: 0.08 }); }
  happy() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', gain: 0.18, delay: i * 0.08 })); }
  wrong() { this.tone(200, 0.28, { type: 'square', gain: 0.08, slide: 150 }); }
  aww() { this.tone(560, 0.7, { type: 'triangle', gain: 0.16, slide: 260 }); }
  hmm(pitch = 1) { this.tone(260 * pitch, 0.16, { type: 'triangle', gain: 0.14 }); this.tone(200 * pitch, 0.22, { type: 'triangle', gain: 0.14, delay: 0.2 }); }
  babble(pitch = 1, n = 5) {
    for (let i = 0; i < n; i++) {
      const f = (240 + Math.random() * 220) * pitch;
      this.tone(f, 0.07, { type: i % 2 ? 'square' : 'triangle', gain: 0.07, slide: f * (0.8 + Math.random() * 0.5), delay: i * 0.085 });
    }
  }
  creepyBabble(pitch = 1) {
    this.babble(pitch * 0.9, 4);
    this.tone(90, 0.35, { type: 'sawtooth', gain: 0.05, delay: 0.3, slide: 60 });
  }
  footstep() { this.noise(0.06, { freq: 300, q: 0.7, type: 'lowpass', gain: 0.12 }); }
  click() { this.noise(0.03, { freq: 3000, q: 1, gain: 0.25 }); this.tone(140, 0.05, { type: 'square', gain: 0.08 }); }
  bang() { this.noise(0.18, { freq: 500, q: 0.8, type: 'lowpass', gain: 0.6 }); this.tone(90, 0.2, { gain: 0.4, slide: 50 }); }
  staticBurst(dur = 0.4, gain = 0.18) { this.noise(dur, { freq: 4000, type: 'highpass', gain, attack: 0.01 }); }
  hiss() { this.noise(0.9, { freq: 3500, q: 0.6, gain: 0.3, attack: 0.05 }); }
  meow() { this.tone(650, 0.5, { type: 'triangle', gain: 0.15, slide: 950 }); this.tone(900, 0.4, { type: 'triangle', gain: 0.12, slide: 560, delay: 0.25 }); }
  squawk() { this.tone(1400, 0.12, { type: 'sawtooth', gain: 0.08, slide: 900 }); this.tone(1600, 0.12, { type: 'sawtooth', gain: 0.08, slide: 1000, delay: 0.14 }); }
  whoosh() { this.noise(0.6, { freq: 300, q: 1.5, gain: 0.25, slide: 2500, attack: 0.2 }); }
  knock() { for (let i = 0; i < 3; i++) { this.tone(110, 0.14, { gain: 0.45, slide: 70, delay: i * 0.28 }); this.noise(0.06, { freq: 800, type: 'lowpass', gain: 0.25, delay: i * 0.28 }); } }
  switchClick() { this.tone(2200, 0.02, { type: 'square', gain: 0.12 }); this.noise(0.04, { freq: 1500, gain: 0.2 }); }
  siren() { for (let i = 0; i < 4; i++) { this.tone(720, 0.22, { type: 'square', gain: 0.07, delay: i * 0.45 }); this.tone(960, 0.22, { type: 'square', gain: 0.07, delay: i * 0.45 + 0.22 }); } }
  powerDown() { this.tone(260, 1.1, { type: 'sawtooth', gain: 0.12, slide: 35 }); this.noise(0.4, { freq: 200, type: 'lowpass', gain: 0.3 }); }
  powerUp() { this.tone(60, 0.6, { type: 'sawtooth', gain: 0.08, slide: 420 }); this.switchClick(); }
  flickerBuzz(dur = 1.2) {
    if (!this.ctx) return;
    for (let t = 0; t < dur; t += 0.07 + Math.random() * 0.08) {
      this.tone(100, 0.05, { type: 'sawtooth', gain: 0.05 + Math.random() * 0.06, delay: t });
      if (Math.random() < 0.4) this.noise(0.03, { freq: 5000, type: 'highpass', gain: 0.15, delay: t });
    }
  }
  heartbeat() { this.tone(62, 0.16, { gain: 0.55, slide: 45 }); this.tone(58, 0.16, { gain: 0.42, slide: 40, delay: 0.24 }); }
  _distorted(gain) {
    const ws = this.ctx.createWaveShaper(); ws.curve = this.distCurve;
    const g = this.ctx.createGain(); g.gain.value = gain;
    ws.connect(g); g.connect(this.sfx);
    return ws;
  }
  growl(big = true) {
    if (!this.ctx) return;
    const out = this._distorted(big ? 0.5 : 0.25);
    const t = this._t();
    const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(75, t); o.frequency.linearRampToValueAtTime(55, t + 1.2);
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 23; const lg = this.ctx.createGain(); lg.gain.value = 25;
    lfo.connect(lg); lg.connect(o.frequency);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    o.connect(g); g.connect(out); o.start(t); lfo.start(t); o.stop(t + 1.4); lfo.stop(t + 1.4);
    this.noise(1.2, { freq: 400, q: 2, gain: big ? 0.4 : 0.2, out });
  }
  scream() {
    if (!this.ctx) return;
    const big = this.scareBig;
    const out = this._distorted(big ? 0.9 : 0.25);
    const t = this._t();
    [520, 780, 1170].forEach((f, i) => {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 0.7, t); o.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.25); o.frequency.exponentialRampToValueAtTime(f * 0.9, t + 1.2);
      const vib = this.ctx.createOscillator(); vib.frequency.value = 9 + i * 3; const vg = this.ctx.createGain(); vg.gain.value = f * 0.06;
      vib.connect(vg); vg.connect(o.frequency);
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
      o.connect(g); g.connect(out); o.start(t); vib.start(t); o.stop(t + 1.4); vib.stop(t + 1.4);
    });
    this.noise(1.2, { freq: 2500, q: 0.8, gain: big ? 0.6 : 0.2, slide: 900, out });
  }
  chomp() { this.tone(160, 0.35, { gain: 0.7, slide: 40 }); this.noise(0.25, { freq: 900, type: 'lowpass', gain: 0.5 }); }
  screech() { this.tone(1500, 0.6, { type: 'sawtooth', gain: 0.06, slide: 700 }); this.noise(0.5, { freq: 3000, gain: 0.15, slide: 1200 }); }

  // ---------- music ----------
  _startMusic() {
    const ctx = this.ctx;
    // fluorescent hum
    const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 120;
    const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 260;
    const hg = ctx.createGain(); hg.gain.value = 0.05;
    hum.connect(hf); hf.connect(hg); hg.connect(this.duck); hum.start();
    this.humGain = hg;
    this.nextBeat = ctx.currentTime + 0.2;
    this.beat = 0;
    setInterval(() => this._schedule(), 120);
  }
  setMusic(mode) { // 'off' | 'shop' | 'tense' | 'dark'
    this.musicMode = mode;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(mode === 'off' ? 0 : mode === 'dark' ? 0.35 : 0.85, t, 0.4);
    this.humGain.gain.setTargetAtTime(mode === 'dark' ? 0 : 0.05, t, 0.2);
  }
  _schedule() {
    const ctx = this.ctx;
    if (!ctx || this.musicMode === 'off') { if (ctx) this.nextBeat = ctx.currentTime + 0.2; return; }
    const step = this.radio ? 0.25 : 0.5;
    while (this.nextBeat < ctx.currentTime + 0.4) {
      const b = this.beat++, t0 = this.nextBeat - ctx.currentTime;
      if (this.musicMode === 'dark') {
        if (b % 4 === 0) this.heartbeatAt(t0);
      } else {
        const chords = this.radio
          ? [[262, 330, 392], [220, 262, 330], [175, 220, 262], [196, 247, 294]]
          : [[220, 262, 330], [175, 220, 262], [262, 330, 392], [196, 247, 294]];
        const per = this.radio ? 16 : 8;
        const ch = chords[Math.floor(b / per) % 4];
        const tense = this.musicMode === 'tense';
        if (b % per === 0) ch.forEach(f => this.tone(f * (tense ? 0.5 : 1), step * per * 0.95, { type: 'triangle', gain: 0.022, attack: 0.6, delay: t0, out: this.duck, detune: tense ? -30 : 0 }));
        if (this.radio) {
          const scale = [523, 587, 659, 784, 880, 1046];
          if (b % 2 === 0 || Math.random() < 0.3) this.tone(scale[(b * 3 + Math.floor(b / 7)) % scale.length], 0.2, { type: 'square', gain: 0.018, delay: t0, out: this.duck });
          if (b % 4 === 0) this.tone(ch[0] / 2, 0.3, { type: 'triangle', gain: 0.05, delay: t0, out: this.duck });
        } else if (b % 4 === 2) {
          const f = ch[(b >> 2) % 3] * 2;
          this.tone(f, 0.9, { type: 'sine', gain: tense ? 0.012 : 0.016, delay: t0, out: this.duck, detune: tense ? 40 * Math.sin(b) : 0 });
        }
      }
      this.nextBeat += step;
    }
  }
  heartbeatAt(delay) { this.tone(62, 0.16, { gain: 0.5, slide: 45, delay, out: this.duck }); this.tone(58, 0.16, { gain: 0.4, slide: 40, delay: delay + 0.24, out: this.duck }); }
}
