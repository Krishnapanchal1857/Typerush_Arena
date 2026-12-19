// Socket.IO transport + Neon PostgreSQL REST API + static dist/ hosting.
try { process.loadEnvFile() } catch {}
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Server } from 'socket.io';
import { Rooms } from './rooms.js';
import { Limiter } from './validate.js';
import { attach, PROTOCOL } from './handlers.js';
import { deleteAccount } from './account.js';
import { hashPassword, initSchema, pool, signToken, verifyPassword, verifyToken } from './db.js';
import { MemoryStats, NeonStats, rowsToRecords, verifyUser } from './stats.js';

const PORT = +process.env.PORT || 8080;
const ORIGIN = (process.env.CORS_ORIGIN || '*').split(',');
const log = (level, msg, extra = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), level, msg, ...extra }));

if (pool) {
  initSchema()
    .then(() => log('info', 'neon-schema-ready'))
    .catch((e) => log('error', 'neon-schema-error', { err: String(e) }));
}

const rooms = new Rooms();
const stats = pool ? new NeonStats(pool) : new MemoryStats();
const who = async (tok) => {
  if (typeof tok !== 'string' || tok.length > 4000) return null;
  try {
    return await verifyUser(tok);
  } catch {
    return null;
  }
};

const delLim = new Map();
const corsFor = (req) => {
  const o = req.headers.origin;
  const isLocalOrigin = o && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  return {
    'access-control-allow-origin': ORIGIN.includes('*') || ORIGIN.includes(o) || isLocalOrigin ? (o || '*') : ORIGIN[0],
    'access-control-allow-headers': 'authorization, content-type, x-admin-pin',
    'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    vary: 'Origin',
  };
};

const sendJson = (res, h, status, body) => {
  res.writeHead(status, { ...h, 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 64_000) reject(new Error('too-large'));
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });

const readBinaryBody = (req, maxBytes = 32 * 1024 * 1024) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > maxBytes) {
        reject(new Error('too-large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });

const ADMIN_PIN = (process.env.VITE_ADMIN_PIN || process.env.ADMIN_PIN || '1234').trim();
const isAdminReq = (req) => String(req.headers['x-admin-pin'] || '').trim() === ADMIN_PIN;

const authFromReq = (req) => verifyToken((req.headers.authorization || '').replace(/^Bearer /, ''));

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

const serveStatic = (req, res) => {
  if (!fs.existsSync(DIST_DIR)) return false;
  const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);
  let filePath = path.join(DIST_DIR, cleanPath === '/' ? 'index.html' : cleanPath);
  if (path.resolve(filePath) !== DIST_DIR && !path.resolve(filePath).startsWith(DIST_DIR + path.sep)) {
    res.writeHead(403);
    res.end();
    return true;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  if (!fs.existsSync(filePath)) return false;
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
  return true;
};

async function handleApi(req, res, urlPath) {
  const h = corsFor(req);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, h);
    res.end();
    return true;
  }

  if (urlPath === '/api/status' && req.method === 'GET') {
    sendJson(res, h, 200, { database: 'neon', configured: Boolean(pool) });
    return true;
  }

  if (!pool) {
    sendJson(res, h, 501, { error: 'Neon DATABASE_URL is not configured in .env' });
    return true;
  }

  try {
    if (urlPath === '/api/auth/register' && req.method === 'POST') {
      const { email, password, username } = await readBody(req);
      const em = String(email || '').trim().toLowerCase();
      const pw = String(password || '');
      const cleanName = String(username || '').trim();
      if (!/^[A-Za-z0-9_ -]{3,16}$/.test(cleanName)) {
        sendJson(res, h, 400, { error: 'Username must be 3-16 characters (letters, numbers, spaces, _ or -).' });
        return true;
      }
      if (!em.includes('@') || pw.length < 6) {
        sendJson(res, h, 400, { error: 'Enter a valid email and password (6+ chars).' });
        return true;
      }

      const existing = await pool.query('select id from public.users where email = $1', [em]);
      if (existing.rows.length) {
        sendJson(res, h, 409, { error: 'An account with this email already exists.' });
        return true;
      }

      const nameTaken = await pool.query('select id from public.profiles where lower(username) = lower($1)', [cleanName]);
      if (nameTaken.rows.length) {
        sendJson(res, h, 409, { error: 'That username is already taken. Please choose another.' });
        return true;
      }

      const pwHash = hashPassword(pw);
      const uRes = await pool.query(
        'insert into public.users (email, password_hash) values ($1, $2) returning id, email',
        [em, pwHash]
      );
      const u = uRes.rows[0];
      try {
        await pool.query('insert into public.profiles (id, username) values ($1, $2)', [u.id, cleanName]);
      } catch (e) {
        await pool.query('delete from public.users where id = $1', [u.id]).catch(() => {});
        sendJson(res, h, 409, { error: 'That username is already taken. Please choose another.' });
        return true;
      }
      const token = signToken(u.id, u.email);
      sendJson(res, h, 200, { token, user: { id: u.id, email: u.email, username: cleanName, nameChanged: false } });
      return true;
    }

    if (urlPath === '/api/auth/login' && req.method === 'POST') {
      const { email, password } = await readBody(req);
      const em = String(email || '').trim().toLowerCase();
      const pw = String(password || '');
      const uRes = await pool.query(
        `select u.id, u.email, u.password_hash, p.username, p.avatar, coalesce(p.name_changed, false) as "nameChanged"
         from public.users u left join public.profiles p on p.id = u.id
         where u.email = $1`,
        [em]
      );
      const u = uRes.rows[0];
      if (!u || !verifyPassword(pw, u.password_hash)) {
        sendJson(res, h, 401, { error: 'Invalid email or password.' });
        return true;
      }
      const token = signToken(u.id, u.email);
      sendJson(res, h, 200, {
        token,
        user: { id: u.id, email: u.email, username: u.username, avatar: u.avatar, nameChanged: !!u.nameChanged },
      });
      return true;
    }

    if (urlPath === '/api/auth/me' && req.method === 'GET') {
      const auth = authFromReq(req);
      if (!auth) {
        sendJson(res, h, 401, { error: 'unauthorized' });
        return true;
      }
      const r = await pool.query(
        `select u.id, u.email, p.username, p.avatar, coalesce(p.name_changed, false) as "nameChanged"
         from public.users u left join public.profiles p on p.id = u.id
         where u.id = $1`,
        [auth.id]
      );
      if (!r.rows.length) {
        sendJson(res, h, 401, { error: 'unauthorized' });
        return true;
      }
      sendJson(res, h, 200, { user: r.rows[0] });
      return true;
    }

    if (urlPath === '/api/profile/username' && req.method === 'POST') {
      const auth = authFromReq(req);
      if (!auth) {
        sendJson(res, h, 401, { error: 'unauthorized' });
        return true;
      }
      const existingProf = await pool.query('select username, name_changed from public.profiles where id = $1', [auth.id]);
      if (existingProf.rows.length && existingProf.rows[0].name_changed) {
        sendJson(res, h, 403, { error: 'You have already used your one-time name change.' });
        return true;
      }
      const { username } = await readBody(req);
      const name = String(username || '').trim();
      if (!/^[A-Za-z0-9_ -]{3,16}$/.test(name)) {
        sendJson(res, h, 400, { error: 'Username must be 3-16 characters (letters, numbers, _ or -).' });
        return true;
      }
      const taken = await pool.query('select id from public.profiles where lower(username) = lower($1) and id <> $2', [name, auth.id]);
      if (taken.rows.length) {
        sendJson(res, h, 409, { error: 'That username is already taken.' });
        return true;
      }
      try {
        await pool.query(
          `insert into public.profiles (id, username, name_changed) values ($1, $2, true)
           on conflict (id) do update set username = excluded.username, name_changed = true`,
          [auth.id, name]
        );
        sendJson(res, h, 200, { ok: true, username: name, nameChanged: true });
      } catch (e) {
        if (e.code === '23505') sendJson(res, h, 409, { error: 'That username is already taken.' });
        else sendJson(res, h, 400, { error: 'Could not save username.' });
      }
      return true;
    }

    if (urlPath === '/api/profile/avatar' && req.method === 'PATCH') {
      const auth = authFromReq(req);
      if (!auth) {
        sendJson(res, h, 401, { error: 'unauthorized' });
        return true;
      }
      const { avatar } = await readBody(req);
      await pool.query('update public.profiles set avatar = $1 where id = $2', [avatar, auth.id]);
      sendJson(res, h, 200, { ok: true });
      return true;
    }

    if (urlPath === '/api/leaderboard' && req.method === 'GET') {
      const parsedUrl = new URL(req.url, 'http://localhost');
      const modeParam = parsedUrl.searchParams.get('mode') || 'all';
      const diffParam = parsedUrl.searchParams.get('difficulty') || 'all';
      const validModes = ['passage', 'timed'];
      const validDiffs = ['easy', 'medium', 'hard', 'expert'];
      const conds = ['not r.dnf'];
      const params = [];
      if (validModes.includes(modeParam)) {
        params.push(modeParam);
        conds.push(`r.mode = $${params.length}`);
      }
      if (validDiffs.includes(diffParam)) {
        params.push(diffParam);
        conds.push(`r.difficulty = $${params.length}`);
      }
      const isAll = params.length === 0;
      const joinType = isAll ? 'left join' : 'join';
      const r = await pool.query(
        `select p.username, p.avatar,
                coalesce(p.streak, 0)::int as streak,
                coalesce(max(r.wpm), 0)::int as best_wpm,
                round(avg(r.accuracy))::int as avg_accuracy,
                count(r.id)::int as races,
                count(r.id) filter (where r.rank = 1)::int as wins
         from public.profiles p
         ${joinType} public.race_results r on r.user_id = p.id and ${conds.join(' and ')}
         group by p.username, p.avatar, p.streak
         order by best_wpm desc, wins desc, streak desc
         limit 50`,
        params
      );
      sendJson(res, h, 200, r.rows);
      return true;
    }

    if (urlPath === '/api/races/record' && req.method === 'POST') {
      const auth = authFromReq(req);
      if (!auth) {
        sendJson(res, h, 401, { error: 'unauthorized' });
        return true;
      }
      const body = await readBody(req);
      const wpm = Math.max(0, Math.min(250, Number(body.wpm) || 0));
      const accuracy = Math.max(0, Math.min(100, Number(body.accuracy) || 100));
      const rank = Math.max(1, Math.min(16, (body.rank | 0) || 1));
      const players = Math.max(1, Math.min(16, (body.players | 0) || 2));
      const finishMs = body.finishMs != null ? Math.max(0, Math.round(Number(body.finishMs) || 0)) : null;
      const dnf = !!body.dnf;
      const mode = body.mode === 'timed' ? 'timed' : 'passage';
      const difficulty = ['easy', 'medium', 'hard', 'expert'].includes(body.difficulty) ? body.difficulty : 'medium';
      const track = String(body.track || 'neon').slice(0, 32);
      const streak = Math.max(0, Math.min(9999, body.streak | 0));

      await pool.query(
        `insert into public.race_results (user_id, room_code, rank, players, wpm, accuracy, finish_ms, dnf, mode, difficulty, track, device)
         values ($1, 'SOLO', $2, $3, $4, $5, $6, $7, $8, $9, $10, 'keyboard')`,
        [auth.id, rank, players, wpm, accuracy, finishMs, dnf, mode, difficulty, track]
      );
      if (streak > 0) {
        await pool.query('update public.profiles set streak = greatest(streak, $1) where id = $2', [streak, auth.id]);
      }
      sendJson(res, h, 200, { ok: true });
      return true;
    }

    if (urlPath === '/api/social' && req.method === 'GET') {
      const auth = authFromReq(req);
      if (!auth) {
        sendJson(res, h, 401, { error: 'unauthorized' });
        return true;
      }
      const fr = await pool.query(
        'select requester, addressee, status from public.friendships where requester = $1 or addressee = $1',
        [auth.id]
      );
      const friends = fr.rows
        .filter((r) => r.status === 'accepted')
        .map((r) => (r.requester === auth.id ? r.addressee : r.requester));
      const incoming = fr.rows
        .filter((r) => r.status === 'pending' && r.addressee === auth.id)
        .map((r) => r.requester);
      const ids = [...friends, ...incoming];
      const profilesById = {};
      if (ids.length) {
        const pr = await pool.query('select id, username, avatar from public.profiles where id = any($1::uuid[])', [ids]);
        for (const p of pr.rows) profilesById[p.id] = p;
      }
      const mine = (await pool.query('select username from public.profiles where id = $1', [auth.id])).rows[0];
      const names = [...friends.map((id) => profilesById[id]?.username), mine?.username].filter(Boolean);
      let leaderboard = [];
      if (names.length) {
        const lb = await pool.query(
          'select username, avatar, best_wpm, races, wins from public.leaderboard where username = any($1::text[]) order by best_wpm desc',
          [names]
        );
        leaderboard = lb.rows;
      }
      sendJson(res, h, 200, { friends, incoming, profilesById, leaderboard });
      return true;
    }

    if (urlPath === '/api/friends/request' && req.method === 'POST') {
      const auth = authFromReq(req);
      if (!auth) {
        sendJson(res, h, 401, { error: 'unauthorized' });
        return true;
      }
      const { username } = await readBody(req);
      const target = await pool.query('select id from public.profiles where username = $1', [String(username || '').trim()]);
      if (!target.rows.length) {
        sendJson(res, h, 404, { error: 'No player with that username.' });
        return true;
      }
      const targetId = target.rows[0].id;
      if (targetId === auth.id) {
        sendJson(res, h, 400, { error: "That's you." });
        return true;
      }
      try {
        await pool.query(
          "insert into public.friendships (requester, addressee, status) values ($1, $2, 'pending')",
          [auth.id, targetId]
        );
        sendJson(res, h, 200, { message: 'Request sent.' });
      } catch (e) {
        if (e.code === '23505') sendJson(res, h, 409, { error: 'Already requested.' });
        else sendJson(res, h, 400, { error: 'Could not send request.' });
      }
      return true;
    }

    if (urlPath === '/api/friends/accept' && req.method === 'POST') {
      const auth = authFromReq(req);
      if (!auth) {
        sendJson(res, h, 401, { error: 'unauthorized' });
        return true;
      }
      const { requesterId } = await readBody(req);
      await pool.query(
        "update public.friendships set status = 'accepted' where requester = $1 and addressee = $2",
        [requesterId, auth.id]
      );
      sendJson(res, h, 200, { ok: true });
      return true;
    }

    if (urlPath.startsWith('/api/friends/') && req.method === 'DELETE') {
      const auth = authFromReq(req);
      if (!auth) {
        sendJson(res, h, 401, { error: 'unauthorized' });
        return true;
      }
      const otherId = urlPath.slice('/api/friends/'.length);
      await pool.query(
        'delete from public.friendships where (requester = $1 and addressee = $2) or (requester = $2 and addressee = $1)',
        [auth.id, otherId]
      );
      sendJson(res, h, 200, { ok: true });
      return true;
    }

    if (urlPath === '/api/account/export' && req.method === 'GET') {
      const auth = authFromReq(req);
      if (!auth) {
        sendJson(res, h, 401, { error: 'unauthorized' });
        return true;
      }
      const profile = (await pool.query('select id, username, avatar, created_at from public.profiles where id = $1', [auth.id])).rows;
      const raceResults = (
        await pool.query('select * from public.race_results where user_id = $1 order by created_at desc', [auth.id])
      ).rows;
      const friendships = (
        await pool.query(
          'select requester, addressee, status, created_at from public.friendships where requester = $1 or addressee = $1',
          [auth.id]
        )
      ).rows;
      sendJson(res, h, 200, {
        exportedAt: new Date().toISOString(),
        account: { id: auth.id, email: auth.email },
        profile,
        raceResults,
        friendships,
      });
      return true;
    }

    if (urlPath === '/api/cars' && req.method === 'GET') {
      const r = await pool.query(
        'select id, name, car_class as "carClass", stars, rank, flip180, created_at as "createdAt" from public.custom_cars order by created_at asc'
      );
      sendJson(res, h, 200, r.rows);
      return true;
    }

    if (urlPath.startsWith('/api/cars/') && urlPath.endsWith('/glb') && req.method === 'GET') {
      const id = decodeURIComponent(urlPath.slice('/api/cars/'.length, -'/glb'.length));
      const r = await pool.query('select glb_data from public.custom_cars where id = $1', [id]);
      if (!r.rows.length) {
        sendJson(res, h, 404, { error: 'not-found' });
        return true;
      }
      res.writeHead(200, { ...h, 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=3600' });
      res.end(r.rows[0].glb_data);
      return true;
    }

    if (urlPath === '/api/admin/cars' && req.method === 'POST') {
      if (!isAdminReq(req)) {
        sendJson(res, h, 403, { error: 'forbidden' });
        return true;
      }
      const q = new URL(req.url, 'http://localhost').searchParams;
      const id = 'glb_' + Date.now();
      const name = (q.get('name') || 'Custom Car').trim().slice(0, 32) || 'Custom Car';
      const carClass = ['D', 'C', 'B', 'A', 'S'].includes(q.get('carClass')) ? q.get('carClass') : 'S';
      const stars = Math.max(1, Math.min(6, +(q.get('stars') || 5)));
      const rank = Math.max(100, Math.min(9999, +(q.get('rank') || 4500)));
      const flip180 = q.get('flip180') === 'true';
      const buf = await readBinaryBody(req);
      await pool.query(
        'insert into public.custom_cars (id, name, car_class, stars, rank, flip180, glb_data) values ($1,$2,$3,$4,$5,$6,$7)',
        [id, name, carClass, stars, rank, flip180, buf]
      );
      sendJson(res, h, 200, { id, name, carClass, stars, rank, flip180 });
      return true;
    }

    if (urlPath.startsWith('/api/admin/cars/') && req.method === 'PATCH') {
      if (!isAdminReq(req)) {
        sendJson(res, h, 403, { error: 'forbidden' });
        return true;
      }
      const id = decodeURIComponent(urlPath.slice('/api/admin/cars/'.length));
      const { name, carClass, stars, rank, flip180 } = await readBody(req);
      const r = await pool.query(
        `update public.custom_cars
         set name = coalesce($2, name),
             car_class = coalesce($3, car_class),
             stars = coalesce($4, stars),
             rank = coalesce($5, rank),
             flip180 = coalesce($6, flip180)
         where id = $1
         returning id, name, car_class as "carClass", stars, rank, flip180`,
        [id, name || null, carClass || null, stars ?? null, rank ?? null, flip180 ?? null]
      );
      if (!r.rows.length) {
        sendJson(res, h, 404, { error: 'not-found' });
        return true;
      }
      sendJson(res, h, 200, r.rows[0]);
      return true;
    }

    if (urlPath.startsWith('/api/admin/cars/') && req.method === 'DELETE') {
      if (!isAdminReq(req)) {
        sendJson(res, h, 403, { error: 'forbidden' });
        return true;
      }
      const id = decodeURIComponent(urlPath.slice('/api/admin/cars/'.length));
      await pool.query('delete from public.custom_cars where id = $1', [id]);
      sendJson(res, h, 200, { ok: true });
      return true;
    }

    if (urlPath === '/api/maps' && req.method === 'GET') {
      const r = await pool.query('select id, name, created_at as "createdAt" from public.custom_maps order by created_at asc');
      sendJson(res, h, 200, r.rows);
      return true;
    }

    if (urlPath.startsWith('/api/maps/') && urlPath.endsWith('/glb') && req.method === 'GET') {
      const id = decodeURIComponent(urlPath.slice('/api/maps/'.length, -'/glb'.length));
      const r = await pool.query('select glb_data from public.custom_maps where id = $1', [id]);
      if (!r.rows.length) {
        sendJson(res, h, 404, { error: 'not-found' });
        return true;
      }
      res.writeHead(200, { ...h, 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=3600' });
      res.end(r.rows[0].glb_data);
      return true;
    }

    if (urlPath === '/api/admin/maps' && req.method === 'POST') {
      if (!isAdminReq(req)) {
        sendJson(res, h, 403, { error: 'forbidden' });
        return true;
      }
      const q = new URL(req.url, 'http://localhost').searchParams;
      const id = 'map_' + Date.now();
      const name = (q.get('name') || 'Custom Map').trim().slice(0, 32) || 'Custom Map';
      const buf = await readBinaryBody(req);
      await pool.query('insert into public.custom_maps (id, name, glb_data) values ($1,$2,$3)', [id, name, buf]);
      sendJson(res, h, 200, { id, name });
      return true;
    }

    if (urlPath.startsWith('/api/admin/maps/') && req.method === 'DELETE') {
      if (!isAdminReq(req)) {
        sendJson(res, h, 403, { error: 'forbidden' });
        return true;
      }
      const id = decodeURIComponent(urlPath.slice('/api/admin/maps/'.length));
      await pool.query('delete from public.custom_maps where id = $1', [id]);
      sendJson(res, h, 200, { ok: true });
      return true;
    }
  } catch (err) {
    log('error', 'api-error', { path: urlPath, err: String(err) });
    sendJson(res, h, 500, { error: 'server-error' });
    return true;
  }

  return false;
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/account/delete') {
    const h = corsFor(req);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, h);
      return res.end();
    }
    if (req.method !== 'POST') {
      res.writeHead(405, h);
      return res.end();
    }
    const ip = req.socket.remoteAddress || '?';
    if (!delLim.has(ip)) delLim.set(ip, new Limiter(5, 60000));
    if (!delLim.get(ip).allow(Date.now())) {
      res.writeHead(429, h);
      return res.end();
    }
    try {
      const r = await deleteAccount(pool, (req.headers.authorization || '').replace(/^Bearer /, ''));
      log('info', 'account-delete', { status: r.status });
      sendJson(res, h, r.status, r.body);
    } catch {
      res.writeHead(500, h);
      res.end();
    }
    return;
  }

  if (urlPath === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, database: 'neon', configured: Boolean(pool), rooms: rooms.s.size, protocol: PROTOCOL }));
    return;
  }

  if (urlPath === '/metrics') {
    const mem = process.memoryUsage();
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        rooms: rooms.s.size,
        sockets: io.sockets.sockets.size,
        rssMB: Math.round(mem.rss / 1e6),
        heapUsedMB: Math.round(mem.heapUsed / 1e6),
        uptimeSec: Math.round(process.uptime()),
        database: Boolean(pool),
      })
    );
    return;
  }

  if (urlPath.startsWith('/api/')) {
    const handled = await handleApi(req, res, urlPath);
    if (handled) return;
  }

  if (!serveStatic(req, res)) {
    res.writeHead(404);
    res.end();
  }
});

const io = new Server(server, {
  cors: { origin: ORIGIN },
  perMessageDeflate: false,
  maxHttpBufferSize: 20_000,
  pingInterval: 5000,
  pingTimeout: 8000,
});
io.use((s, next) =>
  s.handshake.auth?.protocolVersion === PROTOCOL ? next() : next(new Error('protocol-mismatch: please refresh the page to update'))
);

const flush = () => {
  for (const { code, ev, data, to } of rooms.drain()) {
    if (ev === 'internal:results') {
      stats.record(rowsToRecords(data)).catch((e) => log('error', 'stats', { err: String(e) }));
      continue;
    }
    if (to) {
      for (const s of io.sockets.sockets.values()) if (s.data.pid === to) s.emit(ev, data);
    } else {
      io.to(code).emit(ev, data);
    }
  }
};

io.on('connection', (socket) => attach(socket, { rooms, flush, who, log }));
setInterval(() => {
  rooms.tick(Date.now());
  flush();
}, 50);
setInterval(() => {
  rooms.sweep(Date.now());
  if (delLim.size > 500) delLim.clear();
  flush();
}, 10_000);

server.listen(PORT, () => log('info', 'listening', { port: PORT, protocol: PROTOCOL, neon: Boolean(pool) }));
process.on('SIGTERM', () => {
  log('info', 'shutdown');
  io.close(() => process.exit(0));
});
