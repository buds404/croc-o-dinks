/**
 * All sounds are synthesized with Web Audio, so the game ships no audio files.
 * The context starts on the first user gesture, as browsers require.
 */
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('cod:muted') === '1';
    this.master = null;
    this.ambience = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(this.ctx.destination);
    this.noiseBuf = this.makeNoise();
    this.startAmbience();
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem('cod:muted', m ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  makeNoise() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  env(node, t, a, peak, decay) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + decay);
  }

  tone(freq, { type = 'sine', dur = 0.15, vol = 0.3, slide = 0, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    this.env(g, t, 0.005, vol, dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise({ dur = 0.1, vol = 0.3, freq = 2000, q = 1, type = 'bandpass', delay = 0, attack = 0.003 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    this.env(g, t, attack, vol, dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + attack + dur + 0.05);
  }

  /** The signature hollow "pock" of a pickleball paddle. */
  paddle(power = 0.7) {
    this.tone(820 + power * 260, { type: 'triangle', dur: 0.07, vol: 0.35 + power * 0.25, slide: -300 });
    this.tone(1650, { type: 'sine', dur: 0.03, vol: 0.12 });
    this.noise({ dur: 0.04, vol: 0.25 + power * 0.2, freq: 2600, q: 2 });
  }

  bounce(speed = 3) {
    const v = Math.min(1, speed / 8);
    this.tone(420, { type: 'sine', dur: 0.06, vol: 0.12 + v * 0.18, slide: -160 });
    this.noise({ dur: 0.03, vol: 0.08 + v * 0.1, freq: 1400, q: 1.5 });
  }

  net() {
    this.noise({ dur: 0.2, vol: 0.3, freq: 600, q: 0.8, type: 'lowpass' });
    this.tone(160, { type: 'sine', dur: 0.15, vol: 0.2, slide: -60 });
  }

  whistle() {
    this.tone(2100, { type: 'sine', dur: 0.25, vol: 0.12 });
    this.tone(2350, { type: 'sine', dur: 0.25, vol: 0.06 });
  }

  /** Crowd cheer: swelling filtered noise plus a chorus of ribbits. */
  cheer(level = 1) {
    this.noise({ dur: 0.9 + level * 0.8, vol: 0.12 + level * 0.18, freq: 1100, q: 0.5, attack: 0.12 });
    const n = Math.round(3 + level * 6);
    for (let i = 0; i < n; i++) this.ribbit(Math.random() * 0.9, 0.08 + Math.random() * 0.08);
  }

  groan() {
    this.noise({ dur: 0.8, vol: 0.12, freq: 380, q: 0.7, attack: 0.1 });
    this.tone(220, { type: 'sawtooth', dur: 0.5, vol: 0.03, slide: -90 });
  }

  ribbit(delay = 0, vol = 0.12) {
    if (!this.ctx) return;
    const base = 160 + Math.random() * 140;
    for (let k = 0; k < 2; k++) {
      this.tone(base, { type: 'square', dur: 0.05, vol: vol * 0.5, slide: 90, delay: delay + k * 0.07 });
    }
  }

  ui() {
    this.tone(660, { type: 'triangle', dur: 0.06, vol: 0.18 });
    this.tone(990, { type: 'triangle', dur: 0.06, vol: 0.12, delay: 0.05 });
  }

  win() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, { type: 'triangle', dur: 0.25, vol: 0.25, delay: i * 0.12 }));
    this.cheer(1.2);
  }

  lose() {
    [392, 349, 311, 262].forEach((f, i) => this.tone(f, { type: 'triangle', dur: 0.3, vol: 0.2, delay: i * 0.16 }));
  }

  /** Soft swamp bed: crickets and the odd distant bullfrog. */
  startAmbience() {
    const tick = () => {
      if (!this.ctx) return;
      if (this.ctx.state === 'running' && !document.hidden) {
        for (let i = 0; i < 3; i++) this.tone(4200 + Math.random() * 600, { dur: 0.025, vol: 0.015, delay: i * 0.06 });
        if (Math.random() < 0.25) this.tone(95 + Math.random() * 25, { type: 'sine', dur: 0.35, vol: 0.06, slide: -20, delay: 0.3 });
      }
      this.ambience = setTimeout(tick, 900 + Math.random() * 1400);
    };
    tick();
  }
}
