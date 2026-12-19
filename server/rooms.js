// Pure room + race engine. No sockets, no timers: fully testable with a fake clock.
import { randomUUID, randomInt } from 'node:crypto';
import { rng, passage, mkRacer, mkBot, key, back, nitro, simRacer, botStep, TIERS, TRACK } from './shared.js';
import { KeyValidator } from './validate.js';
export const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const GRACE = 20000, DELAY = 200, COUNTDOWN = 4000, IDLE = 1800000, DONE = 600000, EMPTY = 60000, MAXFLAGS = 3, MAX_TICKS = 36000;
const TRACKS = ['neon', 'tokyo', 'coast', 'mountain', 'dubai', 'cyber', 'nevada', 'iceland', 'venice', 'tahiti'], DIFFS = ['easy', 'medium', 'hard', 'expert'], DURS = [15, 30, 60, 120];
const BAD = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'slut', 'whore']; // small word list, not a moderation system
const TEXTTYPES = ['words', 'sentences', 'paragraphs'];
export const AVATARS = ['🏎️', '🚀', '🦊', '🐉', '⚡', '🔥', '👾', '🎯']; // fixed set: no uploads, nothing user-supplied is rendered as an image
const BOTNAMES = ['NeonFox', 'TurboKat', 'Apex9', 'Vandal', 'Glitch', 'Rexa', 'Pixel', 'Drift', 'Nova', 'Zephyr', 'Blitz', 'Ghost'];
export class MemoryStore { // swap for a Redis-backed store later (same 4 methods)
  constructor() { this.m = new Map() } get size() { return this.m.size } get(k) { return this.m.get(k) } set(k, v) { this.m.set(k, v) } delete(k) { this.m.delete(k) } values() { return [...this.m.values()] }
}
const cleanName = n => String(n || '').replace(/[^\w -]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
function cfgOf(s = {}, base = {}) {
  const o = {
    trackId: TRACKS.includes(s.trackId) ? s.trackId : base.trackId || 'neon',
    difficulty: DIFFS.includes(s.difficulty) ? s.difficulty : base.difficulty || 'medium',
    mode: (s.mode ?? base.mode) === 'timed' ? 'timed' : 'passage',
    durationSec: DURS.includes(s.durationSec) ? s.durationSec : base.durationSec || 60,
    maxPlayers: Math.min(8, Math.max(2, (s.maxPlayers | 0) || base.maxPlayers || 8)),
    keyboardOnly: s.keyboardOnly === undefined ? !!base.keyboardOnly : !!s.keyboardOnly,
    textType: TEXTTYPES.includes(s.textType) ? s.textType : base.textType || 'words'
  };
  const ct = s.customText === undefined ? base.customText : s.customText;
  if (typeof ct === 'string' && ct.trim()) {
    const t = ct.replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim().slice(0, 600);
    if (BAD.some(w => t.toLowerCase().includes(w))) return { err: 'profanity' };
    if (t.length < 10) return { err: 'text-too-short' };
    o.customText = t;
  }
  return o;
}
export class Rooms {
  constructor({ store = new MemoryStore(), seed = () => randomInt(1, 2 ** 31 - 1) } = {}) { this.s = store; this.seed = seed; this.q = [] }
  drain() { const e = this.q; this.q = []; return e }
  _emit(room, ev, data, to = null) { this.q.push({ code: room.code, ev, data, to }) }
  _code() { for (; ;) { let c = ''; for (let i = 0; i < 6; i++) c += ALPHA[randomInt(ALPHA.length)]; if (!this.s.get(c)) return c } }
  _mk(room, o, now, bot = false) {
    return { id: randomUUID().slice(0, 8), token: bot ? null : randomUUID(), name: o.name, color: o.color || '#22e6ff', carId: o.carId || 'apex', carCfg: o.carCfg || null, device: o.device === 'touch' ? 'touch' : 'keyboard',
      isBot: bot, userId: o.userId || null, avatar: AVATARS.includes(o.avatar) ? o.avatar : AVATARS[0], tier: o.tier || null, ready: bot, connected: true, connectedAt: now, discAt: 0, status: 'connected', r: mkRacer(), v: new KeyValidator(), pend: [], flags: 0, evidence: [], rematch: false, br: null }
  }
  _uniq(room, n) {
    const base = cleanName(n); if (base.length < 3) return null; let name = base, k = 1;
    while (room.players.some(p => p.name.toLowerCase() === name.toLowerCase())) name = base.slice(0, 13) + (++k); return name;
  }
  _touch(room, now) { room.activity = now }
  create(host, settings, now) {
    const st = cfgOf(settings); if (st.err) return { err: st.err };
    const room = { code: this._code(), hostId: null, settings: st, players: [], state: 'lobby', tick: 0, activity: now, closeAt: 0, finishedAt: 0, text: '', trackLen: TRACK, startAt: 0, results: null, seed: 0 };
    const name = this._uniq(room, host.name); if (!name) return { err: 'name' };
    if (st.keyboardOnly && host.device === 'touch') return { err: 'keyboard-only' };
    const p = this._mk(room, { ...host, name }, now); room.players.push(p); room.hostId = p.id; this.s.set(room.code, room);
    return { code: room.code, playerId: p.id, token: p.token, state: this.publicState(room) };
  }
  join(code, o, now) {
    const room = this.s.get(String(code || '').toUpperCase()); if (!room) return { err: 'no-room' };
    if (room.state !== 'lobby') return { err: 'in-progress' }; // documented choice: no mid-race joins/spectators
    if (room.players.length >= room.settings.maxPlayers) return { err: 'full' };
    if (room.settings.keyboardOnly && o.device === 'touch') return { err: 'keyboard-only' };
    const name = this._uniq(room, o.name); if (!name) return { err: 'name' };
    const p = this._mk(room, { ...o, name }, now); room.players.push(p); room.closeAt = 0; this._touch(room, now);
    this._emit(room, 'room:state', this.publicState(room));
    return { code: room.code, playerId: p.id, token: p.token, state: this.publicState(room) };
  }
  reconnect(code, token, now) {
    const room = this.s.get(String(code || '').toUpperCase()); if (!room) return { err: 'no-room' };
    const p = room.players.find(x => !x.isBot && x.token === token); if (!p) return { err: 'no-player' };
    p.connected = true; p.discAt = 0; if (p.status === 'reconnecting') p.status = 'connected'; room.closeAt = 0; this._touch(room, now);
    if (!room.players.some(x => x.id === room.hostId && x.connected)) room.hostId = p.id;
    this._emit(room, 'room:state', this.publicState(room));
    return { code: room.code, playerId: p.id, token: p.token, state: this.publicState(room), text: room.state === 'lobby' ? null : room.text, startAtServerMs: room.startAt, trackLen: room.trackLen };
  }
  _hostFix(room, leftId, now) {
    const humans = room.players.filter(p => !p.isBot && p.connected && p.id !== leftId);
    if (room.hostId === leftId) { humans.sort((a, b) => a.connectedAt - b.connectedAt); room.hostId = humans[0]?.id ?? null }
    room.closeAt = humans.length ? 0 : now + EMPTY;
  }
  disconnect(code, id, now) {
    const room = this.s.get(code); const p = room?.players.find(x => x.id === id); if (!p) return;
    if (room.state === 'lobby') room.players = room.players.filter(x => x.id !== id);
    else { p.connected = false; p.discAt = now; if (p.status !== 'dnf') p.status = 'reconnecting' }
    this._hostFix(room, id, now); this._touch(room, now); this._emit(room, 'room:state', this.publicState(room));
  }
  leave(code, id, now) {
    const room = this.s.get(code); const p = room?.players.find(x => x.id === id); if (!p) return;
    if (room.state === 'lobby') room.players = room.players.filter(x => x.id !== id); else { p.connected = false; p.status = 'dnf'; p.discAt = now }
    this._hostFix(room, id, now); this._touch(room, now); this._emit(room, 'room:state', this.publicState(room));
  }
  _host(code, id, now) {
    const room = this.s.get(code); if (!room) return { err: 'no-room' }; if (room.hostId !== id) return { err: 'not-host' };
    this._touch(room, now); return { room };
  }
  settings(code, id, s, now) {
    const h = this._host(code, id, now); if (h.err) return h; const { room } = h; if (room.state !== 'lobby') return { err: 'in-progress' };
    const st = cfgOf(s, room.settings); if (st.err) return { err: st.err };
    if (st.maxPlayers < room.players.length) return { err: 'too-many-players' };
    if (st.keyboardOnly && room.players.some(p => p.device === 'touch' && !p.isBot)) return { err: 'touch-players-present' };
    room.settings = st; room.players.forEach(p => { if (!p.isBot) p.ready = false }); this._emit(room, 'room:state', this.publicState(room)); return { ok: true };
  }
  ready(code, id, v, now, carInfo = null) {
    const room = this.s.get(code); const p = room?.players.find(x => x.id === id); if (!p || room.state !== 'lobby') return { err: 'bad-state' };
    if (carInfo) {
      if (carInfo.carId) p.carId = carInfo.carId;
      if (carInfo.color) p.color = carInfo.color;
      if (carInfo.carCfg) p.carCfg = carInfo.carCfg;
    }
    p.ready = !!v; this._touch(room, now); this._emit(room, 'room:state', this.publicState(room)); return { ok: true };
  }
  setCar(code, id, carInfo, now) {
    const room = this.s.get(code); const p = room?.players.find(x => x.id === id); if (!p || room.state !== 'lobby') return { err: 'bad-state' };
    if (carInfo?.carId) p.carId = carInfo.carId;
    if (carInfo?.color) p.color = carInfo.color;
    if (carInfo?.carCfg) p.carCfg = carInfo.carCfg;
    this._touch(room, now); this._emit(room, 'room:state', this.publicState(room)); return { ok: true };
  }
  addBot(code, id, tier, now) {
    const h = this._host(code, id, now); if (h.err) return h; const { room } = h;
    if (room.state !== 'lobby') return { err: 'in-progress' }; if (!TIERS[tier]) return { err: 'tier' }; if (room.players.length >= room.settings.maxPlayers) return { err: 'full' };
    const name = BOTNAMES.find(n => !room.players.some(p => p.name === n)) || 'Bot' + room.players.length;
    const p = this._mk(room, { name, tier, carId: 'car' + (room.players.length % 4), color: '#' + (0x22e6ff + room.players.length * 0x3a1f44 & 0xffffff).toString(16).padStart(6, '0') }, now, true);
    room.players.push(p); this._emit(room, 'room:state', this.publicState(room)); return { ok: true, botId: p.id };
  }
  removeBot(code, id, botId, now) {
    const h = this._host(code, id, now); if (h.err) return h; const { room } = h; if (room.state !== 'lobby') return { err: 'in-progress' };
    room.players = room.players.filter(p => !(p.isBot && p.id === botId)); this._emit(room, 'room:state', this.publicState(room)); return { ok: true };
  }
  kick(code, id, targetId, now) {
    const h = this._host(code, id, now); if (h.err) return h; const { room } = h; if (targetId === id) return { err: 'self' };
    const t = room.players.find(p => p.id === targetId); if (!t || t.isBot) return { err: 'no-player' };
    room.players = room.players.filter(p => p.id !== targetId); this._emit(room, 'room:kicked', {}, targetId); this._emit(room, 'room:state', this.publicState(room)); return { ok: true, kicked: targetId };
  }
  start(code, id, now) {
    const h = this._host(code, id, now); if (h.err) return h; const { room } = h; if (room.state !== 'lobby') return { err: 'in-progress' };
    if (room.players.length < 2) return { err: 'need-2-racers' }; if (room.players.some(p => !p.isBot && !p.ready)) return { err: 'not-all-ready' };
    const s = room.settings, timed = s.mode === 'timed'; room.seed = this.seed(); const r = rng(room.seed);
    let text = s.customText || passage(s.difficulty, r, timed ? Math.ceil(s.durationSec / 60 * 196) + 20 : 75, s.textType);
    if (s.customText && timed) while (text.length < s.durationSec * 25) text += ' ' + s.customText;
    room.text = text; room.trackLen = Math.min(TRACK, text.length * 8); room.tick = 0; room.state = 'countdown'; room.startAt = now + COUNTDOWN; room.results = null;
    room.players.forEach((p, i) => { p.r = p.isBot ? mkBot(p.tier, rng(room.seed + 101 * (i + 1))) : mkRacer(); p.br = p.isBot ? rng(room.seed + 977 * (i + 1)) : null; p.v = new KeyValidator(); p.pend = []; p.flags = 0; p.evidence = []; p.rematch = false; p.status = p.connected ? 'connected' : 'reconnecting' });
    this._emit(room, 'race:countdown', { startAtServerMs: room.startAt, text, trackLen: room.trackLen, mode: s.mode, durationSec: s.durationSec, seed: room.seed, players: this.publicState(room).players });
    this._emit(room, 'room:state', this.publicState(room)); return { ok: true };
  }
  _flag(room, p, flags, now, rejected) {
    p.flags++; p.evidence.push({ at: now, tick: room.tick, flags, rejected });
    const level = p.flags >= MAXFLAGS ? 'dnf' : p.flags === 2 ? 'penalty' : 'warn';
    if (level === 'penalty') p.r.pen = 180; if (level === 'dnf') p.status = 'dnf';
    this._emit(room, 'race:warning', { flags, level }, p.id); return level;
  }
  keystrokes(code, id, batch, now) {
    const room = this.s.get(code); const p = room?.players.find(x => x.id === id);
    if (!p || p.isBot || room.state !== 'racing') return { err: 'not-racing' }; if (p.status === 'dnf' || !p.connected) return { err: 'inactive' };
    this._touch(room, now); const res = p.v.check(batch, now - room.startAt);
    if (res.err) { this._flag(room, p, [res.err], now, true); return { err: res.err } }
    if (res.flags.length) this._flag(room, p, res.flags, now, false);
    if (p.status === 'dnf') return { err: 'dnf' };
    let last = p.pend.length ? p.pend[p.pend.length - 1].tick : 0;
    for (const k of res.accepted) { const tick = Math.max(Math.ceil(k.t * .06), room.tick + 1, last); last = tick; p.pend.push({ k, tick }) }
    return { ok: true };
  }
  nitroReq(code, id, now) {
    const room = this.s.get(code); const p = room?.players.find(x => x.id === id); if (!p || p.isBot || room.state !== 'racing' || p.status === 'dnf') return { err: 'not-racing' };
    const last = p.pend.length ? p.pend[p.pend.length - 1].tick : 0; p.pend.push({ nitro: true, tick: Math.max(room.tick + 1, last) }); return { ok: true };
  }
  _rank(room) {
    [...room.players].sort((a, b) => (a.status === 'dnf') - (b.status === 'dnf') || (a.r.fin >= 0 && b.r.fin >= 0 ? a.r.fin - b.r.fin : a.r.fin >= 0 ? -1 : b.r.fin >= 0 ? 1 : b.r.pos - a.r.pos)).forEach((p, i) => p.r.rank = i + 1);
  }
  _step(room, now) {
    const t = ++room.tick, timed = room.settings.mode === 'timed';
    for (const p of room.players) {
      const r = p.r;
      if (!p.isBot) {
        if (!p.connected && p.status !== 'dnf' && now - p.discAt > GRACE) p.status = 'dnf';
        if (!p.connected || p.status === 'dnf') p.pend = [];
        else while (p.pend.length && p.pend[0].tick <= t) { const e = p.pend.shift(); if (e.nitro) nitro(r); else if (e.k.c === '\b') back(r); else key(r, e.k.c, t, room.text) }
      } else botStep(r, t, room.text, p.br);
      simRacer(r, t, timed, room.trackLen);
      if (!timed && r.fin < 0 && r.idx >= room.text.length && r.wrong === 0) r.fin = t;
      if (!p.isBot && r.wpm > 250 && t > 300 && !p.wflag) { p.wflag = true; this._flag(room, p, ['wpm'], now, false) }
    }
    this._rank(room);
    const humans = room.players.filter(p => !p.isBot);
    if (humans.every(p => p.r.fin >= 0 || p.status === 'dnf') || (timed && t >= room.settings.durationSec * 60) || t > MAX_TICKS) this._end(room, now);
  }
  _end(room, now) {
    room.state = 'finished'; room.finishedAt = now; this._rank(room);
    room.results = [...room.players].sort((a, b) => a.r.rank - b.r.rank).map(p => {
      const r = p.r, tt = Math.max(r.fin >= 0 ? r.fin : room.tick, 60);
      return { rank: r.rank, id: p.id, name: p.name, isBot: p.isBot, device: p.device, wpm: Math.round(r.correct / 5 / (tt / 3600) * 10) / 10, accuracy: r.total ? Math.round(1000 * r.correct / r.total) / 10 : 100, finishTimeMs: r.fin >= 0 ? Math.round(r.fin * 1000 / 60) : null, dnf: p.status === 'dnf', correct: r.correct, errors: r.errs };
    });
    this._emit(room, 'race:results', room.results);
    const uid = Object.fromEntries(room.players.map(p => [p.id, p.userId])); // internal event: never forwarded to clients
    this._emit(room, 'internal:results', { code: room.code, settings: { ...room.settings, customText: undefined }, players: room.players.length, rows: room.results.map(x => ({ ...x, userId: uid[x.id] || null })) }); this._emit(room, 'room:state', this.publicState(room));
  }
  requestRematch(code, id, now) {
    const room = this.s.get(code); const p = room?.players.find(x => x.id === id); if (!p || room.state !== 'finished') return { err: 'bad-state' };
    p.rematch = true; this._touch(room, now);
    if (room.hostId === id) { // host confirms: back to lobby with the same players and bots
      room.players = room.players.filter(x => x.isBot || (x.connected && x.status !== 'dnf'));
      room.players.forEach(x => { x.ready = x.isBot; x.rematch = false; x.pend = [] }); room.state = 'lobby'; room.results = null; room.text = ''; room.tick = 0;
    }
    this._emit(room, 'room:state', this.publicState(room)); return { ok: true };
  }
  tick(now) {
    for (const room of this.s.values()) {
      if (room.state === 'countdown' && now >= room.startAt) room.state = 'racing';
      if (room.state !== 'racing') continue; room.activity = now;
      const target = Math.floor((now - room.startAt - DELAY) * .06);
      while (room.state === 'racing' && room.tick < target) this._step(room, now);
      if (room.state === 'racing') this._emit(room, 'race:snapshot', this.snapshot(room));
    }
  }
  sweep(now) {
    for (const room of this.s.values()) {
      if ((room.closeAt && now >= room.closeAt) || now - room.activity > IDLE || (room.state === 'finished' && now - room.finishedAt > DONE)) { this.s.delete(room.code); this._emit(room, 'room:closed', {}) }
    }
  }
  snapshot(room) {
    return room.players.map(p => { const r = p.r; return { id: p.id, name: p.name, carId: p.carId, color: p.color, isBot: p.isBot, device: p.device, position: r.pos, speed: r.speed, wpm: r.wpm, accuracy: r.total ? 100 * r.correct / r.total : 100, nitro: r.nitro, nitroActive: r.nt > 0, rank: r.rank, finished: r.fin >= 0, finishTimeMs: r.fin >= 0 ? Math.round(r.fin * 1000 / 60) : undefined, status: p.status } });
  }
  publicState(room) {
    return { code: room.code, hostId: room.hostId, state: room.state, settings: { ...room.settings, customText: room.settings.customText ? true : undefined }, count: room.players.length, max: room.settings.maxPlayers,
      players: room.players.map(p => ({ id: p.id, avatar: p.avatar, name: p.name, color: p.color, carId: p.carId, carCfg: p.carCfg || null, device: p.device, ready: p.ready, isBot: p.isBot, tier: p.tier, connected: p.connected, status: p.status, rematch: p.rematch })) };
  }
}
