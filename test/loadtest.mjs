// TypeRush Arena true-burst load test — connects N players concurrently across rooms of 8.
//
// Run against Render:  node test/loadtest.mjs
// Run against local:   $env:TARGET="http://127.0.0.1:3000"; node test/loadtest.mjs
// Tune:                $env:USERS="50"; $env:DURATION_S="30"; node test/loadtest.mjs

import { io } from 'socket.io-client';

const URL = process.env.TARGET || 'https://typerush-arena.onrender.com';
const USERS = Number(process.env.USERS || 50);
const RAMP_MS = Number(process.env.RAMP_MS || 20);
const DURATION_S = Number(process.env.DURATION_S || 30);
const ROOM_SIZE = Number(process.env.ROOM_SIZE || 8);

const stats = {
  connected: 0,
  failed: 0,
  unexpectedDrops: 0,
  roomsCreated: 0,
  racesStarted: 0,
  connectMs: [],
  ackMs: [],
  receivedDuringHold: 0,
  sent: 0,
  errors: {},
};

let tearingDown = false;
let inHold = false;

const bump = (k) => (stats.errors[k] = (stats.errors[k] || 0) + 1);
const pct = (arr, p) => {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const fmt = (n) => (Number.isNaN(n) ? 'n/a' : `${n.toFixed(0)} ms`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function httpBaseline() {
  const t0 = performance.now();
  try {
    const res = await fetch(`${URL}/health`);
    const body = await res.text();
    console.log(`HTTP GET /health -> ${res.status} in ${fmt(performance.now() - t0)} (${body.slice(0, 120)})`);
  } catch (e) {
    console.log('HTTP baseline failed:', e.message);
  }
}

function emitAck(socket, ev, data) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    socket.emit(ev, data, (res) => {
      stats.ackMs.push(performance.now() - t0);
      resolve(res || {});
    });
  });
}

function launchPlayer(i, sockets, timers) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const socket = io(URL, {
      auth: { protocolVersion: 1 },
      transports: ['websocket', 'polling'],
      reconnection: false,
      timeout: 20000,
    });
    sockets.push(socket);

    socket.on('connect', () => {
      stats.connected++;
      stats.connectMs.push(performance.now() - t0);
      resolve(socket);
    });
    socket.onAny(() => {
      if (inHold) stats.receivedDuringHold++;
    });
    socket.on('connect_error', (e) => {
      stats.failed++;
      bump(`connect_error: ${e.message}`);
      resolve(null);
    });
    socket.on('disconnect', (reason) => {
      if (!tearingDown) {
        stats.unexpectedDrops++;
        bump(`disconnect: ${reason}`);
      }
    });
    socket.on('race:countdown', (d) => {
      let idx = 0;
      const text = d.text || '';
      let active = true;
      const stop = () => {
        active = false;
        clearInterval(t);
      };
      socket.once('race:results', stop);
      const t = setInterval(() => {
        if (!active || tearingDown) return;
        const elapsed = Date.now() - d.startAtServerMs;
        if (elapsed < 0 || idx >= text.length) return;
        socket.emit('race:keystrokes', [{ i: idx, c: text[idx], t: Math.max(0, elapsed) }], (ack) => {
          if (ack?.err) bump(`keystroke: ${ack.err}`);
        });
        idx++;
        stats.sent++;
      }, 200);
      timers.push(t);
    });
  });
}

async function main() {
  console.log(`Target: ${URL} | users: ${USERS} | ramp: ${RAMP_MS}ms | hold: ${DURATION_S}s | roomSize: ${ROOM_SIZE}\n`);
  await httpBaseline();

  const sockets = [];
  const timers = [];
  const mem0 = process.memoryUsage().rss;
  const start = performance.now();

  // Burst-connect all users concurrently
  const connectedSockets = await Promise.all(
    Array.from({ length: USERS }, async (_, i) => {
      await sleep(i * RAMP_MS);
      return launchPlayer(i, sockets, timers);
    })
  );

  const live = connectedSockets.filter(Boolean);
  const groups = [];
  for (let i = 0; i < live.length; i += ROOM_SIZE) {
    groups.push(live.slice(i, i + ROOM_SIZE));
  }

  // Create rooms and join players concurrently per room
  await Promise.all(
    groups.map(async (group, gi) => {
      const host = group[0];
      const hostInfo = { name: `Host_${gi}`, device: 'keyboard', carId: 'car0', color: '#22e6ff' };
      const cr = await emitAck(host, 'room:create', {
        ...hostInfo,
        settings: { trackId: 'neon', difficulty: 'medium', mode: 'timed', durationSec: 60, maxPlayers: ROOM_SIZE },
      });
      if (cr.err) {
        bump(`room:create: ${cr.err}`);
        return;
      }
      stats.roomsCreated++;
      await emitAck(host, 'room:ready', { ready: true });

      await Promise.all(
        group.slice(1).map(async (s, pi) => {
          const jr = await emitAck(s, 'room:join', {
            code: cr.code,
            name: `Bot_${gi}_${pi}`,
            device: 'keyboard',
            carId: 'car0',
            color: '#ff2bd6',
          });
          if (jr.err) bump(`room:join: ${jr.err}`);
          else await emitAck(s, 'room:ready', { ready: true });
        })
      );

      if (group.length >= 2) {
        const sr = await emitAck(host, 'race:start', {});
        if (sr.err) bump(`race:start: ${sr.err}`);
        else stats.racesStarted++;
      }
    })
  );

  console.log(
    `\nAll ${USERS} users connected & rooms started in ${((performance.now() - start) / 1000).toFixed(1)}s. Holding load for ${DURATION_S}s...`
  );

  inHold = true;
  const tick = setInterval(() => {
    const alive = sockets.filter((s) => s.connected).length;
    console.log(`  alive=${alive}/${USERS} sent=${stats.sent} holdRecv=${stats.receivedDuringHold}`);
  }, 5000);
  await sleep(DURATION_S * 1000);
  clearInterval(tick);
  inHold = false;

  const alive = sockets.filter((s) => s.connected).length;
  tearingDown = true;
  timers.forEach(clearInterval);
  sockets.forEach((s) => s.close());

  console.log('\n================ RESULTS ================');
  console.log(`Users targeted          : ${USERS}`);
  console.log(`Connected OK            : ${stats.connected} (${((stats.connected / USERS) * 100).toFixed(0)}%)`);
  console.log(`Connect failures        : ${stats.failed}`);
  console.log(`Alive at end            : ${alive}`);
  console.log(`Rooms created / started : ${stats.roomsCreated} / ${stats.racesStarted}`);
  console.log(`Unexpected drops        : ${stats.unexpectedDrops}`);
  console.log(`Connect time p50/p95/p99: ${fmt(pct(stats.connectMs, 50))} / ${fmt(pct(stats.connectMs, 95))} / ${fmt(pct(stats.connectMs, 99))}`);
  console.log(`Ack time     p50/p95/p99: ${fmt(pct(stats.ackMs, 50))} / ${fmt(pct(stats.ackMs, 95))} / ${fmt(pct(stats.ackMs, 99))}`);
  console.log(`Keystroke batches sent  : ${stats.sent}`);
  console.log(`Hold-window recv rate   : ${(stats.receivedDuringHold / DURATION_S).toFixed(0)}/s`);
  console.log(`Client RSS growth       : ${((process.memoryUsage().rss - mem0) / 1e6).toFixed(0)} MB`);
  if (Object.keys(stats.errors).length) {
    console.log('Errors:');
    for (const [k, v] of Object.entries(stats.errors)) console.log(`  ${v}x ${k}`);
  }
  process.exit(0);
}

main();
