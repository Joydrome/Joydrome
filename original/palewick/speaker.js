class Speaker extends AudioWorkletProcessor {
  constructor() { super(); this.q = []; this.at = 0; this.port.onmessage = (e) => { this.q.push(e.data); while (this.q.length > 12) { this.q.shift(); this.at = 0; } }; }
  process(_, [o]) { const l = o[0], r = o[1] || o[0]; for (let i = 0; i < l.length; i++) { const b = this.q[0]; if (!b) break; l[i] = b[this.at]; r[i] = b[this.at + 1]; this.at += 2; if (this.at >= b.length) { this.q.shift(); this.at = 0; } } return true; }
}
registerProcessor("speaker", Speaker);
