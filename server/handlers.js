// Transport-agnostic socket handlers. `socket` needs: on, emit, join, leave, data. Used by Socket.IO (index.js) and by the test ws adapter.
import { Limiter } from './validate.js';
export const PROTOCOL = 1;
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const cleanCarCfg = (c) => c && typeof c === 'object' ? {
  car: Math.max(0, Math.min(7, c.car | 0)),
  col: Math.max(-1, Math.min(7, c.col ?? 0)),
  wh: Math.max(0, Math.min(2, c.wh | 0)),
  sk: Math.max(0, Math.min(3, c.sk | 0)),
  ug: Math.max(-1, Math.min(7, c.ug ?? -1)),
  customGlbId: typeof c.customGlbId === 'string' ? c.customGlbId.slice(0, 64) : null,
  flip180: !!c.flip180,
} : null;
export function attach(socket, { rooms, flush, who, log }) {
  const lim = { ks: new Limiter(30, 1000), any: new Limiter(20, 1000) };
  const ack = (cb, r) => { typeof cb === 'function' && cb(r) };
  const bind = (r) => { socket.data.code = r.code; socket.data.pid = r.playerId; socket.join(r.code) };
  const guard = (kind, cb, fn) => (...a) => { const l = kind === 'ks' ? lim.ks : lim.any; if (!l.allow(Date.now())) { ack(a[a.length - 1], { err: 'rate-limited' }); return } try { fn(...a) } catch (e) { log('error', 'handler', { err: String(e) }); ack(a[a.length - 1], { err: 'server' }) } finally { flush() } };
  const me = () => ({ code: socket.data.code, id: socket.data.pid });
  socket.on('sync:ping', (c, cb) => ack(cb, { client: c, server: Date.now() }));
  socket.on('room:create', guard('any', null, async (d, cb) => { const userId = await who(d?.authToken); const r = rooms.create({ userId, avatar: str(d?.avatar, 8), name: str(d?.name, 40), device: d?.device, color: str(d?.color, 9), carId: str(d?.carId, 16), carCfg: cleanCarCfg(d?.carCfg) }, d?.settings, Date.now()); if (!r.err) bind(r); ack(cb, r); flush() }));
  socket.on('room:join', guard('any', null, async (d, cb) => {
    const userId = d?.token ? null : await who(d?.authToken);
    const r = d?.token ? rooms.reconnect(str(d.code, 6).toUpperCase(), str(d.token, 64), Date.now()) : rooms.join(str(d?.code, 6), { userId, avatar: str(d?.avatar, 8), name: str(d?.name, 40), device: d?.device, color: str(d?.color, 9), carId: str(d?.carId, 16), carCfg: cleanCarCfg(d?.carCfg) }, Date.now());
    if (!r.err) bind(r); ack(cb, r); flush()
  }));
  socket.on('room:watch', guard('any', null, (d, cb) => {
    const c = str(d?.code, 6).toUpperCase(), room = rooms.s.get(c);
    if (!room) { ack(cb, { err: 'no-room' }); return }
    socket.join(c);
    const cd = (room.state === 'countdown' || room.state === 'racing') ? { startAtServerMs: room.startAt, text: room.text, trackLen: room.trackLen, mode: room.settings.mode, durationSec: room.settings.durationSec, seed: room.seed, players: rooms.publicState(room).players } : null;
    ack(cb, { ok: true, code: c, state: rooms.publicState(room), countdown: cd });
  }));
  const host = (ev, fn) => socket.on(ev, guard('any', null, (d, cb) => { const { code, id } = me(); ack(cb, code ? fn(code, id, d, Date.now()) : { err: 'no-room' }) }));
  host('room:settings', (c, i, d, n) => rooms.settings(c, i, d || {}, n));
  socket.on('room:ready', guard('any', null, (d, cb) => { const { code, id } = me(); ack(cb, code ? rooms.ready(code, id, !!d?.ready, Date.now(), { color: str(d?.color, 9), carId: str(d?.carId, 16), carCfg: cleanCarCfg(d?.carCfg) }) : { err: 'no-room' }) }));
  socket.on('room:car', guard('any', null, (d, cb) => { const { code, id } = me(); ack(cb, code ? rooms.setCar(code, id, { color: str(d?.color, 9), carId: str(d?.carId, 16), carCfg: cleanCarCfg(d?.carCfg) }, Date.now()) : { err: 'no-room' }) }));
  host('room:addBot', (c, i, d, n) => rooms.addBot(c, i, str(d?.tier, 12), n)); host('room:removeBot', (c, i, d, n) => rooms.removeBot(c, i, str(d?.botId, 16), n));
  host('room:kick', (c, i, d, n) => rooms.kick(c, i, str(d?.playerId, 16), n)); host('race:start', (c, i, d, n) => rooms.start(c, i, n));
  host('race:nitro', (c, i, d, n) => rooms.nitroReq(c, i, n)); host('room:rematch', (c, i, d, n) => rooms.requestRematch(c, i, n));
  socket.on('race:keystrokes', guard('ks', null, (batch, cb) => { const { code, id } = me(); const r = code ? rooms.keystrokes(code, id, batch, Date.now()) : { err: 'no-room' }; ack(cb, r?.err === 'not-racing' ? { ok: true, ignored: true } : r) }));
  socket.on('room:leave', guard('any', null, () => { const { code, id } = me(); if (code) { rooms.leave(code, id, Date.now()); socket.leave(code); socket.data.code = null } }));
  socket.on('disconnect', () => { const { code, id } = me(); if (code) { rooms.disconnect(code, id, Date.now()); flush() } });
}
