// Crestline 3D — Procedural Web Audio Engine (zero external sound files)

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.muted = false;
    this.musicEnabled = true;
    this.volume = 0.75;
    this.master = null;
    this.windGain = null;
    this.windFilter = null;
    this.tireGain = null;
    this.tireFilter = null;
    this.musicTimer = 0;
    this.musicStep = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.unlocked = true;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);

      const size = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;

      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 340;
      this.windFilter.Q.value = 1.4;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter).connect(this.windGain).connect(this.master);
      windSrc.start();

      const tireSrc = this.ctx.createBufferSource();
      tireSrc.buffer = buf;
      tireSrc.loop = true;
      this.tireFilter = this.ctx.createBiquadFilter();
      this.tireFilter.type = 'lowpass';
      this.tireFilter.frequency.value = 500;
      this.tireGain = this.ctx.createGain();
      this.tireGain.gain.value = 0;
      tireSrc.connect(this.tireFilter).connect(this.tireGain).connect(this.master);
      tireSrc.start();
    } catch (_) {}
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx && !this.muted) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setMusicEnabled(en) {
    this.musicEnabled = en;
  }

  update(speed, grounded, biomeId, surface, active, dt = 0.016) {
    if (!this.ctx || !this.unlocked || this.muted || !active) {
      if (this.ctx && this.windGain && this.tireGain) {
        this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
        this.tireGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
      return;
    }
    const t = this.ctx.currentTime;
    const sp = Math.min(1, Math.max(0, speed / 34));

    const wGain = biomeId === 'rain' ? 0.036 + sp * 0.05 : 0.008 + sp * 0.048;
    this.windGain.gain.setTargetAtTime(wGain, t, 0.08);
    this.windFilter.frequency.setTargetAtTime(240 + sp * 920, t, 0.08);

    let tf = 520;
    let tg = 0.025;
    if (surface === 'wood') { tf = 260; tg = 0.052; }
    else if (biomeId === 'snow') { tf = 980; tg = 0.024; }
    else if (biomeId === 'rain') { tf = 1350; tg = 0.038; }
    else if (biomeId === 'desert') { tf = 360; tg = 0.032; }
    this.tireFilter.frequency.setTargetAtTime(tf, t, 0.06);
    this.tireGain.gain.setTargetAtTime(grounded ? tg * (0.18 + sp) : 0, t, 0.05);

    // Subtle procedural ambient cycling pulse soundtrack matched to biome mood!
    if (this.musicEnabled) {
      this.musicTimer -= dt;
      if (this.musicTimer <= 0) {
        this.musicTimer = Math.max(0.28, 0.48 - sp * 0.14);
        const palettes = {
          snow: [261.63, 329.63, 392.0, 493.88],
          rain: [220.0, 261.63, 329.63, 392.0],
          plains: [293.66, 369.99, 440.0, 587.33],
          desert: [246.94, 329.63, 369.99, 493.88],
          autumn: [261.63, 293.66, 392.0, 523.25]
        };
        const scale = palettes[biomeId] || palettes.snow;
        const n = scale[this.musicStep % scale.length];
        this._tone(n, n, 0.36, 'sine', 0.026, 0);
        if (this.musicStep % 4 === 0) this._tone(n * 0.5, n * 0.5, 0.65, 'triangle', 0.024, 0);
        this.musicStep++;
      }
    }
  }

  _tone(f1, f2, dur, type, vol, delay = 0) {
    if (!this.ctx || !this.unlocked || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    if (f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master || this.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  playHop() { this._tone(160, 320, 0.12, 'triangle', 0.075); }
  playSplash() { this._tone(210, 90, 0.14, 'sawtooth', 0.036); }
  playFlow() {
    this._tone(440, 660, 0.18, 'triangle', 0.09, 0);
    this._tone(660, 880, 0.25, 'sine', 0.07, 0.06);
  }
  playLap() {
    this._tone(392, 392, 0.2, 'triangle', 0.08, 0);
    this._tone(523.25, 523.25, 0.22, 'triangle', 0.08, 0.11);
    this._tone(783.99, 783.99, 0.34, 'sine', 0.09, 0.22);
  }
  playWin() {
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => this._tone(n, n, 0.3, 'triangle', 0.09, i * 0.1));
  }
  playCrash() {
    this._tone(145, 42, 0.34, 'sawtooth', 0.14, 0);
    this._tone(90, 36, 0.28, 'square', 0.06, 0.02);
  }
  playBump() { this._tone(110, 68, 0.11, 'triangle', 0.09); }
  playCount(isGo) {
    if (isGo) {
      this._tone(659.25, 880, 0.26, 'triangle', 0.1, 0);
    } else {
      this._tone(440, 440, 0.14, 'sine', 0.075, 0);
    }
  }
}
