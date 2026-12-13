import { TN, TRACK, TRACK_AUDIO_FILES } from './shared';

export class AudioManager {
  constructor(getCfg, onToast) {
    this.getCfg = getCfg;
    this.onToast = onToast;
    this.x = null;
    this.mg = null;
    this.eo = null;
    this.eg = null;
    this.mus = null;
    this.musSrc = null;
    this.musKey = '';
    this.musBuf = {};
    this.lastP = 0;
    this.lastN = 0;
    this.lastE = 0;
    this.lastS = '';
    this.lastC = -1;
    this.mt = 0;
    this.paused = false;

    this._unlock = this._unlock.bind(this);
    window.addEventListener('pointerdown', this._unlock, { passive: true });
    window.addEventListener('keydown', this._unlock);
  }

  destroy() {
    window.removeEventListener('pointerdown', this._unlock);
    window.removeEventListener('keydown', this._unlock);
    this.stopMusic();
    if (this.x) {
      try {
        this.x.close();
      } catch {}
    }
  }

  _init() {
    if (this.x) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.x = new Ctx();
    } catch {
      return;
    }
    this.mg = this.x.createGain();
    this.mg.connect(this.x.destination);
    this.mus = this.x.createGain();
    this.mus.connect(this.mg);
    this.eo = this.x.createOscillator();
    this.eo.type = 'sawtooth';
    this.eg = this.x.createGain();
    this.eg.gain.value = 0;
    const f = this.x.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 700;
    this.eo.connect(f);
    f.connect(this.eg);
    this.eg.connect(this.mg);
    this.eo.start();
  }

  _unlock() {
    this._init();
    if (this.x && this.x.state === 'suspended' && !this.paused) {
      this.x.resume();
    }
  }

  tone(f, d, type = 'square', v = 0.2, t0 = 0, f2) {
    if (!this.x) return;
    const t = this.x.currentTime + t0;
    const o = this.x.createOscillator();
    const g = this.x.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    g.connect(this.mg);
    o.start(t);
    o.stop(t + d + 0.02);
  }

  noise(d, fq, v) {
    if (!this.x) return;
    const n = (this.x.sampleRate * d) | 0;
    const b = this.x.createBuffer(1, n, this.x.sampleRate);
    const a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;
    const s = this.x.createBufferSource();
    const f = this.x.createBiquadFilter();
    const g = this.x.createGain();
    s.buffer = b;
    f.type = 'bandpass';
    f.frequency.value = fq;
    g.gain.value = v;
    g.gain.linearRampToValueAtTime(0, this.x.currentTime + d);
    s.connect(f);
    f.connect(g);
    g.connect(this.mg);
    s.start();
  }

  stopMusic() {
    if (this.musSrc) {
      const s = this.musSrc;
      const g = s.__g;
      this.musSrc = null;
      try {
        g.gain.setTargetAtTime(0, this.x.currentTime, 0.25);
      } catch {}
      setTimeout(() => {
        try {
          s.stop();
        } catch {}
      }, 900);
    }
    this.musKey = '';
  }

  playMusic(k) {
    if (!this.x || this.musKey === k) return;
    const url = TRACK_AUDIO_FILES[k];
    if (!url) {
      this.stopMusic();
      return;
    }
    this.stopMusic();
    this.musKey = k;

    const go = (b) => {
      if (this.musKey !== k || this.musSrc) return;
      const s = this.x.createBufferSource();
      const g = this.x.createGain();
      s.buffer = b;
      s.loop = true;
      g.gain.value = 0;
      s.connect(g);
      g.connect(this.mus);
      s.__g = g;
      s.start();
      this.musSrc = s;
      g.gain.setTargetAtTime(1, this.x.currentTime, 0.5);
      if (this.onToast && TN[k]) this.onToast(`♪ ${TN[k][0]}`, 2500);
    };

    if (this.musBuf[k]) return go(this.musBuf[k]);

    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((buf) => this.x.decodeAudioData(buf))
      .then((decoded) => {
        this.musBuf[k] = decoded;
        go(decoded);
      })
      .catch(() => {
        if (this.musKey === k) this.musKey = '';
      });
  }

  pause(p) {
    this.paused = p;
    if (this.x) {
      if (p) this.x.suspend();
      else this.x.resume();
    }
  }

  bump() {
    if (!this.x) return;
    this.noise(0.25, 300, 0.35);
    this.tone(110, 0.2, 'sawtooth', 0.2, 0, 55);
  }

  frame(dt, { state, human, cdT, curTrack }) {
    if (!this.x) return;
    const cfg = this.getCfg();
    this.mg.gain.value = cfg.mute ? 0 : cfg.vol * 0.8;
    this.mus.gain.value = cfg.mvol ?? 0.7;

    if (state === 'countdown' || state === 'race' || state === 'done') {
      this.playMusic(curTrack || 'neon');
    } else {
      this.stopMusic();
    }

    const racing = state === 'race' && human;
    this.eg.gain.value = racing || state === 'countdown' ? 0.05 + (racing ? Math.min(0.12, human.speed / 900) : 0) : 0;
    this.eo.frequency.value = 55 + (racing ? human.speed * 2.2 : 0);

    if (state !== this.lastS) {
      if (state === 'race') this.tone(880, 0.5, 'square', 0.25);
      if (state === 'done' && human) {
        if (human.rank === 1) {
          [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.25, i * 0.14));
        } else {
          this.tone(220, 0.6, 'sawtooth', 0.15, 0, 110);
        }
      }
      this.lastS = state;
    }

    if (state === 'countdown') {
      const n = Math.ceil(cdT - 1.2);
      if (n > 0 && n !== this.lastC) {
        this.tone(440, 0.18, 'square', 0.2);
        this.lastC = n;
      }
    } else {
      this.lastC = -1;
    }

    if (human) {
      if (human.pos < this.lastP) this.lastP = 0;
      for (const f of [0.25, 0.5, 0.75]) {
        if (this.lastP < TRACK * f && human.pos >= TRACK * f) {
          this.tone(1200, 0.25, 'sine', 0.2);
        }
      }
      this.lastP = human.pos;
      const nt = human.nt > 0 ? 1 : 0;
      if (nt && !this.lastN) this.noise(0.8, 1800, 0.35);
      this.lastN = nt;
      if (human.errs < this.lastE) this.lastE = 0;
      if (human.errs > this.lastE) this.noise(0.12, 3500, 0.18);
      this.lastE = human.errs;
    }

    if ((state === 'race' || state === 'countdown') && !this.musKey) {
      this.mt -= dt;
      if (this.mt <= 0) {
        const n = [55, 55, 82, 73][(Math.random() * 4) | 0];
        this.tone(n, 0.4, 'sawtooth', 0.06);
        this.tone(n * 4, 0.12, 'triangle', 0.03, 0.2);
        this.mt = 0.45;
      }
    }
  }
}
