import assert from 'node:assert/strict';
import { Rooms, ALPHA, GRACE, COUNTDOWN, DELAY } from '../server/rooms.js';
import { Limiter } from '../server/validate.js';
import { TIERS, rng } from '../server/shared.js';
let pass = 0, fail = 0; const T = async (n, f) => { try { await f(); pass++; console.log('PASS', n) } catch (e) { fail++; console.log('FAIL', n, '\n   ', e.message) } };
const H = { name: 'Host', device: 'keyboard' };
function lobby(rooms, now, opt = {}) {
  const c = rooms.create(H, opt.settings || {}, now), g = rooms.join(c.code, { name: 'Guest', device: 'keyboard' }, now);
  rooms.ready(c.code, c.playerId, true, now); rooms.ready(c.code, g.playerId, true, now); return { c, g };
}
const room = (rooms, code) => rooms.s.get(code);
// perfect-typing keystroke log, deterministic, ~80 WPM with jitter
function log(text, wpm = 80, t0 = 500) { const r = rng(42), out = []; let t = t0; for (let i = 0; i < text.length; i++) { t += 60000 / (wpm * 5) * (0.8 + 0.4 * r()); out.push({ i, c: text[i], t: Math.round(t) }) } return out }
// drive one race with given latency (ms) and client batching interval (ms); returns server results
function drive(latency, batchMs) {
  const rooms = new Rooms({ seed: () => 1234 }); let now = 1e6;
  const { c, g } = lobby(rooms, now); rooms.addBot(c.code, c.playerId, 'Medium', now); rooms.ready(c.code, g.playerId, true, now);
  rooms.disconnect(c.code, g.playerId, now); // keep it a 2-racer race: host + bot
  assert.equal(rooms.start(c.code, c.playerId, now).ok, true);
  const R = room(rooms, c.code), start = R.startAt, keys = log(R.text); let sent = 0, flush = 0;
  for (let e = -COUNTDOWN; e < 90000; e += 10) {
    now = start + e; const el = e;
    if (el >= 0 && el - flush >= batchMs) { const b = []; while (sent < keys.length && keys[sent].t + latency <= el) b.push(keys[sent++]); if (b.length) assert.ok(rooms.keystrokes(c.code, c.playerId, b, now).ok); flush = el }
    rooms.tick(now); if (R.state === 'finished') break;
  }
  return R.results;
}
await T('room codes: alphabet + uniqueness over 5000 rooms', () => {
  const rooms = new Rooms(), s = new Set(); for (let i = 0; i < 5000; i++) { const c = rooms.create(H, {}, 0).code; assert.match(c, new RegExp(`^[${ALPHA}]{6}$`)); assert.ok(!s.has(c)); s.add(c) }
});
await T('join rules: full, in-progress, keyboard-only, name dedupe/sanitize, unknown room', () => {
  const rooms = new Rooms(), now = 0, c = rooms.create(H, { maxPlayers: 2, keyboardOnly: true }, now);
  assert.equal(rooms.join(c.code, { name: 'X<script>', device: 'touch' }, now).err, 'keyboard-only');
  const g = rooms.join(c.code.toLowerCase(), { name: 'Host', device: 'keyboard' }, now); assert.ok(g.playerId); assert.equal(g.state.players[1].name, 'Host2');
  assert.equal(rooms.join(c.code, { name: 'Third', device: 'keyboard' }, now).err, 'full');
  rooms.ready(c.code, c.playerId, true, now); rooms.ready(c.code, g.playerId, true, now); rooms.start(c.code, c.playerId, now);
  assert.equal(rooms.join(c.code, { name: 'Late', device: 'keyboard' }, now).err, 'in-progress'); assert.equal(rooms.join('ZZZZZZ', { name: 'Zed' }, now).err, 'no-room');
  assert.equal(rooms.create({ name: 'a' }, {}, 0).err, 'name'); { assert.equal(rooms.create(H, { customText: 'you are a bitch ok' }, 0).err, 'profanity'); assert.equal(rooms.create(H, { customText: 'too short' }, 0).err, 'text-too-short');
    const x = rooms.create(H, { customText: '  Hello   there,\u00e9 racers!\n Type this exact text now.  ' }, 0); assert.ok(x.code, 'valid custom text accepted'); assert.equal(x.state.settings.customText, true, 'lobby sees only a flag, not the text');
    rooms.addBot(x.code, x.playerId, 'Easy', 0); rooms.ready(x.code, x.playerId, true, 0); rooms.start(x.code, x.playerId, 0); assert.equal(rooms.s.get(x.code).text, 'Hello there, racers! Type this exact text now.', 'cleaned to printable ASCII, whitespace collapsed');
    assert.equal(rooms.create(H, { customText: 'x'.repeat(900) + ' valid ending' }, 0).code !== undefined, true); }
});
await T('start rules: host only, needs all ready and 2 racers; settings change resets ready', () => {
  const rooms = new Rooms(), now = 0, c = rooms.create(H, {}, now);
  assert.equal(rooms.start(c.code, c.playerId, now).err, 'need-2-racers'); rooms.addBot(c.code, c.playerId, 'Easy', now);
  assert.equal(rooms.start(c.code, c.playerId, now).err, 'not-all-ready'); rooms.ready(c.code, c.playerId, true, now);
  const g = rooms.join(c.code, { name: 'Guest' }, now); assert.equal(rooms.start(c.code, g.playerId, now).err, 'not-host');
  rooms.ready(c.code, g.playerId, true, now); rooms.settings(c.code, c.playerId, { difficulty: 'hard' }, now); assert.ok(room(rooms, c.code).players.filter(p => !p.isBot).every(p => !p.ready));
});
await T('text types: words/sentences/paragraphs generate the right kind of text; invalid type falls back; settings can switch type', () => {
  const mk = tt => { const R = new Rooms({ seed: () => 21 }), c = R.create(H, { textType: tt }, 0); R.addBot(c.code, c.playerId, 'Easy', 0); R.ready(c.code, c.playerId, true, 0); R.start(c.code, c.playerId, 0); return R.s.get(c.code).text };
  const w = mk('words'), s = mk('sentences'), p = mk('paragraphs'); assert.ok(s.length >= 560 && /\. [A-Z]/.test(s), 'sentences'); assert.ok(p.length >= 560 && p.length > s.length * .8 && /[.] [A-Z]/.test(p), 'paragraphs'); assert.ok([w, s, p].every(x => [...x].every(ch => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) <= 126)), 'ASCII only');
  assert.equal(mk('nonsense'), w, 'unknown type falls back to words'); const R = new Rooms(), c = R.create(H, {}, 0); assert.equal(R.settings(c.code, c.playerId, { textType: 'paragraphs' }, 0).ok, true); assert.equal(R.s.get(c.code).settings.textType, 'paragraphs');
});
await T('FPS/latency fairness: same keystroke log, different batching + latency => identical server results', () => {
  const a = drive(20, 33), b = drive(120, 8); assert.ok(a && b); const strip = r => r.map(({ id, ...x }) => x); assert.deepEqual(strip(a), strip(b)); assert.ok(a.find(x => !x.isBot).finishTimeMs > 0);
});
await T('cheats rejected/flagged: skipped index, future time, pre-start, out of order, bad shape, fast burst, uniform intervals, flooding, escalation', () => {
  const fresh = (afterMs = 2000) => { const rooms = new Rooms({ seed: () => 7 }), n0 = 1e6, { c } = lobby(rooms, n0); rooms.addBot(c.code, c.playerId, 'Easy', n0); rooms.start(c.code, c.playerId, n0); const R = room(rooms, c.code), now = R.startAt + afterMs; rooms.tick(now); return { rooms, c, R, now, t: R.text, p: R.players[0] } };
  const bad = (mk, err) => { const { rooms, c, now, p, R } = fresh(); const r = rooms.keystrokes(c.code, c.playerId, mk(R.text), now); assert.equal(r.err, err); assert.equal(p.r.fin, -1); assert.equal(p.r.correct, 0); assert.ok(p.r.pos < 20, "no jump from forged data"); assert.equal(p.flags, 1) };
  bad(t => [{ i: 5, c: t[5], t: 1000 }], 'index');
  bad(t => [{ i: 0, c: t[0], t: 99999 }], 'future');
  bad(t => [{ i: 0, c: t[0], t: -50 }], 'before-start');
  bad(t => [{ i: 0, c: t[0], t: 900 }, { i: 1, c: t[1], t: 800 }], 'order');
  bad(t => [{ i: 0, c: 'ab', t: 900 }], 'shape');
  bad(() => 'finished', 'batch');
  bad(() => [{ finished: true, position: 99999 }], 'shape'); // forged "I finished" / position payload moves nothing
  { const { rooms, c, now, p, R } = fresh(1500); rooms.keystrokes(c.code, c.playerId, Array.from({ length: 20 }, (_, i) => ({ i, c: R.text[i], t: 1000 + i * 5 })), now); assert.ok(p.flags >= 1 && p.evidence[0].flags.includes('sustained-fast')) }
  { const { rooms, c, now, p, R } = fresh(60000); const u = Array.from({ length: 110 }, (_, i) => ({ i, c: R.text[i], t: 1000 + i * 100 })); rooms.keystrokes(c.code, c.playerId, u.slice(0, 55), now); rooms.keystrokes(c.code, c.playerId, u.slice(55), now); assert.ok(p.evidence.some(e => e.flags.includes('uniform'))) }
  { const { rooms, c, now, p } = fresh(); for (let k = 0; k < 3; k++) rooms.keystrokes(c.code, c.playerId, [{ i: 9, c: 'x', t: 1000 }], now); assert.equal(p.status, 'dnf'); assert.equal(rooms.keystrokes(c.code, c.playerId, [{ i: 0, c: 'x', t: 1500 }], now).err, 'inactive') }
  const L = new Limiter(30, 1000); let ok = 0; for (let i = 0; i < 100; i++) if (L.allow(5000 + i)) ok++; assert.equal(ok, 30); assert.ok(L.allow(7000));
});
await T('reconnect: 10s drop resumes state; 25s drop => DNF', () => {
  for (const [gap, dnf] of [[10000, false], [25000, true]]) {
    const rooms = new Rooms({ seed: () => 3 }), now0 = 1e6, { c, g } = lobby(rooms, now0); const R = room(rooms, c.code); rooms.start(c.code, c.playerId, now0);
    const keys = log(R.text); let now = R.startAt, sent = 0;
    for (; now < R.startAt + 4000; now += 10) { const b = []; while (sent < keys.length && keys[sent].t <= now - R.startAt) b.push(keys[sent++]); if (b.length) rooms.keystrokes(c.code, c.playerId, b, now); rooms.tick(now) }
    const before = R.players[0].r.correct; assert.ok(before > 5); const dAt = now; rooms.disconnect(c.code, c.playerId, now);
    assert.equal(R.players[0].status, 'reconnecting'); assert.equal(R.hostId, g.playerId);
    for (; now < dAt + gap; now += 50) rooms.tick(now);
    const rc = rooms.reconnect(c.code, c.token ?? R.players[0].token, now); assert.ok(rc.playerId);
    if (dnf) { rooms.tick(now + 50); assert.equal(R.players[0].status, 'dnf'); } else { assert.equal(R.players[0].status, 'connected'); assert.ok(R.players[0].r.correct >= before); assert.ok(R.players[0].r.speed < 130) }
  }
});
await T('host transfer, kick, empty-room close, idle expiry, finished cleanup', () => {
  const rooms = new Rooms(), now = 0, { c, g } = lobby(rooms, now);
  rooms.disconnect(c.code, c.playerId, now); assert.equal(room(rooms, c.code).hostId, g.playerId);
  assert.equal(rooms.kick(c.code, g.playerId, g.playerId, now).err, 'self'); rooms.disconnect(c.code, g.playerId, now);
  assert.equal(room(rooms, c.code).closeAt, now + 60000); rooms.sweep(now + 59000); assert.ok(room(rooms, c.code)); rooms.sweep(now + 61000); assert.equal(room(rooms, c.code), undefined);
  const r2 = new Rooms(), x = r2.create(H, {}, 0), y = r2.join(x.code, { name: 'Guest' }, 0); assert.equal(r2.kick(x.code, x.playerId, y.playerId, 0).ok, true); assert.equal(room(r2, x.code).players.length, 1);
  r2.sweep(30 * 60e3 + 1); assert.equal(room(r2, x.code), undefined);
});
await T('rematch: host confirms, same players/bots return to lobby', () => {
  const rooms = new Rooms(), now0 = 0, { c, g } = lobby(rooms, now0); rooms.addBot(c.code, c.playerId, 'Pro', now0); rooms.start(c.code, c.playerId, now0);
  const R = room(rooms, c.code); R.state = 'finished'; assert.equal(rooms.requestRematch(c.code, g.playerId, 1).ok, true); assert.equal(R.state, 'finished');
  rooms.requestRematch(c.code, c.playerId, 2); assert.equal(R.state, 'lobby'); assert.equal(R.players.length, 3); assert.ok(R.players.filter(p => !p.isBot).every(p => !p.ready));
});
await T('server bots: mean net WPM inside each tier band over 12 races each', () => {
  for (const tier of Object.keys(TIERS)) {
    let w = 0, a = 0; const N = 12;
    for (let i = 0; i < N; i++) {
      const rooms = new Rooms({ seed: () => 500 + i }), now0 = 0, c = rooms.create(H, {}, now0); rooms.addBot(c.code, c.playerId, tier, now0); rooms.ready(c.code, c.playerId, true, now0); rooms.start(c.code, c.playerId, now0);
      const R = room(rooms, c.code); rooms.tick(R.startAt + 700000); const b = R.results.find(x => x.isBot); assert.ok(b.finishTimeMs, 'bot finishes'); w += b.wpm; a += b.accuracy;
    }
    const mean = w / N, [lo, hi] = TIERS[tier]; assert.ok(mean >= lo - 2 && mean <= hi + 2, `${tier} ${mean.toFixed(1)} not in [${lo},${hi}]`); console.log(`      ${tier}: ${mean.toFixed(1)} WPM, acc ${(a / N).toFixed(1)}%`);
  }
});
await T('timed mode ends at the limit with distance ranking; events + snapshots are emitted', () => {
  const rooms = new Rooms({ seed: () => 9 }), now0 = 0, c = rooms.create(H, { mode: 'timed', durationSec: 15 }, now0); rooms.addBot(c.code, c.playerId, 'Pro', now0); rooms.addBot(c.code, c.playerId, 'Easy', now0); rooms.ready(c.code, c.playerId, true, now0); rooms.start(c.code, c.playerId, now0);
  const R = room(rooms, c.code); rooms.drain(); rooms.tick(R.startAt + 1000); assert.ok(rooms.drain().some(e => e.ev === 'race:snapshot'));
  rooms.tick(R.startAt + 16000 + DELAY + 100); assert.equal(R.state, 'finished'); assert.equal(R.tick, 900); assert.equal(R.results[0].rank, 1); assert.ok(R.results.find(x => x.name !== 'Host').dnf === false);
  assert.ok(R.results[0].isBot && R.results.every((x, i, a) => i === 0 || a[i - 1].rank < x.rank));
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
