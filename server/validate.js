// Server-side plausibility checks. The server never trusts position/speed/finish; it only accepts keystrokes.
export const MIN_INT = 25, FUTURE = 250, STALE = 5000, MAX_BATCH = 100;
export class KeyValidator {
  constructor() { this.cursor = 0; this.last = -1; this.fast = 0; this.dts = [] }
  // Atomic: a batch is fully accepted or fully rejected. Returns {err} or {accepted, flags}.
  check(ks, elapsedMs) {
    if (!Array.isArray(ks) || ks.length === 0 || ks.length > MAX_BATCH) return { err: 'batch' };
    let cursor = this.cursor, last = this.last, fast = this.fast; const dts = this.dts.slice(), flags = new Set(), out = [];
    for (const k of ks) {
      if (!k || !Number.isInteger(k.i) || typeof k.c !== 'string' || k.c.length !== 1 || !Number.isFinite(k.t)) return { err: 'shape' };
      const code = k.c.charCodeAt(0);
      if (!(k.c === '\b' || (code >= 32 && code <= 126))) return { err: 'char' };
      if (k.t < 0) return { err: 'before-start' };
      if (k.t > elapsedMs + FUTURE) return { err: 'future' };
      if (k.t < last) return { err: 'order' };
      if (k.t < elapsedMs - STALE) flags.add('stale');
      const bs = k.c === '\b';
      if (bs ? (cursor === 0 || k.i !== cursor - 1) : k.i !== cursor) return { err: 'index' };
      if (last >= 0) {
        const dt = k.t - last; fast = dt < MIN_INT ? fast + 1 : 0;
        if (fast >= 8) flags.add('sustained-fast');
        dts.push(dt); if (dts.length > 120) dts.shift()
      }
      cursor += bs ? -1 : 1; last = k.t; out.push(k)
    }
    if (dts.length >= 100) { const m = dts.reduce((a, b) => a + b, 0) / dts.length, sd = Math.sqrt(dts.reduce((a, b) => a + (b - m) ** 2, 0) / dts.length); if (sd < 3) flags.add('uniform') }
    this.cursor = cursor; this.last = last; this.fast = fast; this.dts = dts;
    return { accepted: out, flags: [...flags] }
  }
}
export class Limiter { // sliding-window rate limit per socket
  constructor(max, perMs) { this.max = max; this.per = perMs; this.t = [] }
  allow(now) { while (this.t.length && this.t[0] <= now - this.per) this.t.shift(); if (this.t.length >= this.max) return false; this.t.push(now); return true }
}
