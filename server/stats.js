// Stats persistence. The SERVER writes results it computed itself; clients never submit stats.
import { verifyToken } from './db.js';

export function rowsToRecords(ev) {
  return ev.rows
    .filter((r) => r.userId && !r.isBot)
    .map((r) => ({
      user_id: r.userId,
      room_code: ev.code,
      rank: r.rank,
      players: ev.players,
      wpm: Math.min(250, r.wpm),
      accuracy: r.accuracy,
      finish_ms: r.finishTimeMs,
      dnf: !!r.dnf,
      mode: ev.settings.mode,
      difficulty: ev.settings.difficulty,
      track: ev.settings.trackId,
      device: r.device,
    }));
}

export class MemoryStats {
  constructor() {
    this.rows = [];
  }
  async record(recs) {
    this.rows.push(...recs);
  }
  leaderboard(n = 20) {
    const b = new Map();
    for (const r of this.rows) {
      if (!r.dnf && r.players >= 2) b.set(r.user_id, Math.max(b.get(r.user_id) || 0, r.wpm));
    }
    return [...b]
      .sort((a, c) => c[1] - a[1])
      .slice(0, n)
      .map(([user, wpm]) => ({ user, best_wpm: wpm }));
  }
}

export class NeonStats {
  constructor(pool) {
    this.pool = pool;
  }
  async record(recs) {
    if (!recs.length || !this.pool) return;
    for (const r of recs) {
      await this.pool.query(
        `insert into public.race_results
         (user_id, room_code, rank, players, wpm, accuracy, finish_ms, dnf, mode, difficulty, track, device)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          r.user_id,
          r.room_code,
          r.rank,
          r.players,
          r.wpm,
          r.accuracy,
          r.finish_ms,
          r.dnf,
          r.mode,
          r.difficulty,
          r.track,
          r.device,
        ]
      );
    }
  }
}

export async function verifyUser(token) {
  const user = verifyToken(token);
  return user ? user.id : null;
}
