import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
import { Rooms, AVATARS } from '../server/rooms.js'; import { deleteAccount } from '../server/account.js';
let pass = 0, fail = 0; const T = async (n, f) => { try { await f(); pass++; console.log('PASS', n) } catch (e) { fail++; console.log('FAIL', n, '\n   ', e.message) } };
const html = fs.readFileSync(process.env.CLIENT_HTML || new URL('../../typerush-multiplayer.html', import.meta.url), 'utf8');
const between = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
await T('avatars: only the fixed set is accepted; anything else falls back; visible in room state', () => {
  const R = new Rooms(), c = R.create({ name: 'Host', avatar: '🦊' }, {}, 0), g = R.join(c.code, { name: 'Guest', avatar: '<img src=x onerror=alert(1)>' }, 0), z = R.join(c.code, { name: 'Zed', avatar: 'https://evil/x.png' }, 0);
  const pl = R.publicState(R.s.get(c.code)).players; assert.equal(pl[0].avatar, '🦊'); assert.equal(pl[1].avatar, AVATARS[0]); assert.equal(pl[2].avatar, AVATARS[0]); assert.ok(g.playerId && z.playerId);
});
await T('deleteAccount: verifies the caller first, deletes only their own id, rejects bad tokens, survives failures', async () => {
  const ID = '123e4567-e89b-12d3-a456-426614174000', calls = [];
  const f = async (u, o = {}) => { calls.push([u, o.method || 'GET']); if (u.endsWith('/auth/v1/user')) return o.headers.Authorization === 'Bearer good' ? { ok: true, json: async () => ({ id: ID }) } : { ok: false }; if (o.method === 'DELETE') return { ok: true }; return { ok: false } };
  assert.equal((await deleteAccount('https://x.supabase.co', 'SVC', 'bad', f)).status, 401); assert.ok(!calls.some(c => c[1] === 'DELETE'), 'no delete without valid token');
  const ok = await deleteAccount('https://x.supabase.co/', 'SVC', 'good', f); assert.equal(ok.status, 200); assert.deepEqual(calls.at(-1), [`https://x.supabase.co/auth/v1/admin/users/${ID}`, 'DELETE']);
  assert.equal((await deleteAccount('https://x', 'SVC', '', f)).status, 401); assert.equal((await deleteAccount('', '', 'good', f)).status, 501);
  assert.equal((await deleteAccount('https://x', 'SVC', 'good', async u => u.endsWith('/user') ? { ok: true, json: async () => ({ id: '../../etc' }) } : { ok: true })).status, 401, 'malformed id never reaches the URL');
  assert.equal((await deleteAccount('https://x', 'SVC', 'good', async u => u.endsWith('/user') ? { ok: true, json: async () => ({ id: ID }) } : { ok: false })).status, 502);
  assert.equal((await deleteAccount('https://x', 'SVC', 'good', async () => { throw new Error('net') })).status, 502);
});
await T('SQL: friendships has RLS, own-rows policies, no rewriting of parties, cascades; avatars constrained', () => {
  const q = fs.readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'), m = fs.readFileSync(new URL('../supabase/migrate_phase7.sql', import.meta.url), 'utf8');
  for (const s of [q, m]) { assert.match(s, /alter table public\.friendships enable row level security/); assert.match(s, /with check \(auth\.uid\(\) = requester and status = 'pending'\)/); assert.match(s, /revoke update on public\.friendships/); assert.match(s, /grant update \(status\) on public\.friendships/); assert.match(s, /references auth\.users on delete cascade/); assert.match(s, /check \(requester <> addressee\)/) }
  assert.match(q, /avatar text not null default/); assert.match(q, /group by p\.username, p\.avatar/); assert.ok(!/insert[^;]*race_results[^;]*using/i.test(q), 'still no client write policy on race_results');
});
await T('client friend helpers (extracted from the real HTML): friends/incoming split + safe PostgREST filter quoting', () => {
  const c = {}; vm.createContext(c); vm.runInContext(between('/*FR*/', '/*FR-end*/') + ';this.friendIds=friendIds;this.inFilter=inFilter', c); const J = x => JSON.parse(JSON.stringify(x));
  const rows = [{ requester: 'me', addressee: 'a', status: 'accepted' }, { requester: 'b', addressee: 'me', status: 'accepted' }, { requester: 'c', addressee: 'me', status: 'pending' }, { requester: 'me', addressee: 'd', status: 'pending' }];
  assert.deepEqual(J(c.friendIds(rows, 'me')), { friends: ['a', 'b'], incoming: ['c'] }); assert.equal(c.inFilter(['Ann Lee', 'Bo_1']), 'in.("Ann Lee","Bo_1")'); assert.equal(c.inFilter(['x")),or=(id.neq.0']), 'in.("x)),or=(id.neq.0")', 'quotes stripped so filters cannot be injected');
});
for (const f of ['typerush-multiplayer.html']) await T('overtake bump is cosmetic and fires once per pass: ' + f, () => {
  const p = new URL('../../' + f, import.meta.url); if (!fs.existsSync(p)) { console.log('      (skipped: ' + f + ' not found next to the server folder)'); return } const h = fs.readFileSync(p, 'utf8'), fn = h.slice(h.indexOf('/*PASS*/'), h.indexOf('/*PASS-end*/'));
  let bumps = 0; const x = { human: { pos: 0, lane: 0 }, AM: { bump: () => bumps++ } }; vm.createContext(x); vm.runInContext(fn + ';this.passFx=passFx', x);
  const bot = { pos: 0, lane: 3 }, step = (hp, bp) => { x.human.pos = hp; bot.pos = bp; x.passFx(bot) };
  step(0, 0); step(1, 0); step(2, 1); assert.equal(bumps, 0, 'no bump at the start line'); step(20, 5); step(40, 25); assert.equal(bumps, 0); step(60, 56); step(70, 80); assert.equal(bumps, 1, 'one bump when passed'); step(80, 120); step(90, 160); assert.equal(bumps, 1, 'no repeats while pulling away'); step(300, 290); assert.equal(bumps, 2, 'you pass it back -> bump'); step(300, 320); assert.equal(bumps, 3, 'it passes you again -> bump');
  assert.ok(!/pos\s*[+\-]?=|speed\s*[+\-]?=/.test(fn.replace(/a\.ps=s/g, '')), 'passFx never writes pos/speed');
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
