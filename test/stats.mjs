import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
import { Rooms } from '../server/rooms.js'; import { rowsToRecords, MemoryStats, SupabaseStats, verifyUser } from '../server/stats.js';
let pass = 0, fail = 0; const T = async (n, f) => { try { await f(); pass++; console.log('PASS', n) } catch (e) { fail++; console.log('FAIL', n, '\n   ', e.message) } };
await T('results: userId never reaches clients; internal event carries it for signed-in humans only', () => {
  const R = new Rooms({ seed: () => 5 }), c = R.create({ name: 'Host', userId: 'user-1' }, {}, 0); R.addBot(c.code, c.playerId, 'Pro', 0); R.ready(c.code, c.playerId, true, 0); R.start(c.code, c.playerId, 0);
  const room = R.s.get(c.code); R.drain(); R.tick(room.startAt + 700000); const ev = R.drain();
  const pub = ev.find(e => e.ev === 'race:results').data, internal = ev.find(e => e.ev === 'internal:results').data;
  assert.ok(pub.every(r => !('userId' in r))); assert.ok(!JSON.stringify(R.publicState(room)).includes('user-1'));
  const recs = rowsToRecords(internal); assert.equal(recs.length, 1); assert.equal(recs[0].user_id, 'user-1'); assert.equal(recs[0].players, 2); assert.ok(recs[0].wpm <= 250);
  const g = new Rooms({ seed: () => 5 }), gc = g.create({ name: 'Guest' }, {}, 0); g.addBot(gc.code, gc.playerId, 'Easy', 0); g.ready(gc.code, gc.playerId, true, 0); g.start(gc.code, gc.playerId, 0);
  g.tick(g.s.get(gc.code).startAt + 700000); assert.equal(rowsToRecords(g.drain().find(e => e.ev === 'internal:results').data).length, 0, 'guests and bots are not stored');
});
await T('SupabaseStats posts server-computed rows with the service key; throws on failure; skips empty', async () => {
  const calls = []; const f = async (u, o) => { calls.push([u, o]); return { ok: true, status: 201 } };
  const s = new SupabaseStats('https://x.supabase.co/', 'SERVICEKEY', f); await s.record([]); assert.equal(calls.length, 0);
  await s.record([{ user_id: 'u', wpm: 50 }]); assert.equal(calls[0][0], 'https://x.supabase.co/rest/v1/race_results'); assert.equal(calls[0][1].headers.Authorization, 'Bearer SERVICEKEY'); assert.equal(JSON.parse(calls[0][1].body)[0].wpm, 50);
  await assert.rejects(new SupabaseStats('https://x', 'k', async () => ({ ok: false, status: 500 })).record([{ a: 1 }]));
});
await T('verifyUser: valid token -> id, rejected token -> null', async () => {
  assert.equal(await verifyUser('https://x', 'k', 'tok', async (u, o) => { assert.equal(o.headers.Authorization, 'Bearer tok'); return { ok: true, json: async () => ({ id: 'abc' }) } }), 'abc');
  assert.equal(await verifyUser('https://x', 'k', 'bad', async () => ({ ok: false })), null);
});
await T('MemoryStats leaderboard: best WPM per user, ignores DNF and solo-vs-nobody rows', async () => {
  const m = new MemoryStats(); await m.record([{ user_id: 'a', wpm: 60, players: 2 }, { user_id: 'a', wpm: 80, players: 3 }, { user_id: 'b', wpm: 99, players: 1 }, { user_id: 'c', wpm: 90, players: 4, dnf: true }, { user_id: 'd', wpm: 70, players: 2 }]);
  assert.deepEqual(m.leaderboard().map(x => [x.user, x.best_wpm]), [['a', 80], ['d', 70]]);
});
await T('client achievements() (extracted from the real HTML) behaves', () => {
  const html = fs.readFileSync(process.env.CLIENT_HTML || new URL('../../typerush-multiplayer.html', import.meta.url), 'utf8');
  const line = html.split('\n').find(l => l.startsWith('function achievements(s)')); assert.ok(line); const ctx = {}; vm.runInNewContext(line + ';this.f=achievements', ctx);
  const got = (s) => JSON.parse(JSON.stringify(ctx.f(s))).filter(x => x.ok).map(x => x.n);
  assert.deepEqual(got({ races: 0, wins: 0, best: 0, bestAcc: 0 }), []); assert.deepEqual(got({ races: 12, wins: 1, best: 85, bestAcc: 99 }), ['First race', 'First win', '10 races', '50 WPM', '80 WPM', '98%+ accuracy race']);
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
