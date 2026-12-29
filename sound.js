// Plays a game's sound without gaps. Games and sound cards never run at quite
// the same speed, so playback is nudged by a fraction of a percent, too little
// to hear, to keep a small even cushion of sound ready.
class GameSound extends AudioWorkletProcessor {
  constructor() {
    super();
    this.n = 1 << 16; this.l = new Float32Array(this.n); this.r = new Float32Array(this.n);
    this.w = 0; this.p = 0; this.rate = 44100; this.play = false; this.want = 0.055; this.gain = 0;
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.rate) this.rate = m.rate;
      if (m.stop) { this.play = false; this.w = this.p = 0; return; }
      if (!m.pcm) return;
      const d = new Int16Array(m.pcm);
      for (let i = 0; i < d.length; i += 2) { const k = this.w++ & (this.n - 1); this.l[k] = d[i] / 32768; this.r[k] = d[i + 1] / 32768; }
      if (this.w - this.p > this.rate * 0.25) this.p = this.w - this.rate * this.want; // far behind, such as after fast forward
    };
  }
  process(_, [out]) {
    const L = out[0], R = out[1] || L, want = this.rate * this.want;
    let have = this.w - this.p;
    if (!this.play && have >= want) this.play = true;
    const step = this.rate / sampleRate * (1 + Math.max(-0.006, Math.min(0.006, (have - want) / want * 0.006)));
    for (let i = 0; i < L.length; i++) {
      const on = this.play && this.w - this.p > 3;
      this.gain += ((on ? 1 : 0) - this.gain) * 0.01; // fades instead of clicking
      if (!on) { if (this.play && this.w - this.p <= 3) this.play = false; L[i] = R[i] = (this.last || 0) * this.gain; continue; }
      const k = Math.floor(this.p), f = this.p - k, m = this.n - 1, a = this.l, b = this.r;
      const c = (s) => { const y0 = s[(k - 1) & m], y1 = s[k & m], y2 = s[(k + 1) & m], y3 = s[(k + 2) & m]; return y1 + 0.5 * f * (y2 - y0 + f * (2 * y0 - 5 * y1 + 4 * y2 - y3 + f * (3 * (y1 - y2) + y3 - y0))); };
      L[i] = c(a) * this.gain; R[i] = c(b) * this.gain; this.last = L[i];
      this.p += step;
    }
    return true;
  }
}
registerProcessor("game-sound", GameSound);
