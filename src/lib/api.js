import { loadStats } from './shared';

export function getServerUrl() {
  const fromQuery = new URLSearchParams(window.location.search).get('server');
  if (fromQuery) return fromQuery;
  const fromEnv = (import.meta.env.VITE_SERVER_URL || '').trim();
  if (fromEnv) return fromEnv;
  return window.location.origin;
}

function apiBase() {
  const s = getServerUrl();
  return s === window.location.origin ? '' : s.replace(/\/$/, '');
}

function authHeaders(tok, extra = {}) {
  const h = { 'Content-Type': 'application/json', ...extra };
  if (tok) h.Authorization = 'Bearer ' + tok;
  return h;
}

export async function checkDatabaseStatus() {
  try {
    const r = await fetch(`${apiBase()}/api/status`);
    if (!r.ok) return { database: 'neon', configured: false };
    return r.json();
  } catch {
    return { database: 'neon', configured: false };
  }
}

export async function restoreSession() {
  let tok = null;
  try {
    tok = localStorage.getItem('tra_tok');
  } catch {}
  if (!tok) return { user: null, tok: null };
  try {
    const r = await fetch(`${apiBase()}/api/auth/me`, { headers: authHeaders(tok) });
    if (r.ok) {
      const data = await r.json();
      return { user: data.user, tok };
    }
    try {
      localStorage.removeItem('tra_tok');
    } catch {}
  } catch {}
  return { user: null, tok: null };
}

export async function registerAccount(email, password, username) {
  const r = await fetch(`${apiBase()}/api/auth/register`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ email, password, username }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || 'Registration failed');
  try {
    localStorage.setItem('tra_tok', data.token);
  } catch {}
  return { user: data.user, tok: data.token };
}

export async function loginAccount(email, password) {
  const r = await fetch(`${apiBase()}/api/auth/login`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ email, password }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || 'Login failed');
  try {
    localStorage.setItem('tra_tok', data.token);
  } catch {}
  return { user: data.user, tok: data.token };
}

export async function saveUsername(tok, username) {
  const r = await fetch(`${apiBase()}/api/profile/username`, {
    method: 'POST',
    headers: authHeaders(tok),
    body: JSON.stringify({ username: username.trim() }),
  });
  const data = await r.json();
  if (!r.ok) return { ok: false, message: data.error || `Could not save (${r.status})` };
  return { ok: true, message: 'Driver name updated and locked!', username: data.username, nameChanged: true };
}

export async function fetchLeaderboard({ mode = 'all', difficulty = 'all' } = {}) {
  const qs = new URLSearchParams({ mode, difficulty });
  const r = await fetch(`${apiBase()}/api/leaderboard?${qs.toString()}`);
  if (!r.ok) throw new Error('Failed to load leaderboard');
  return r.json();
}

export async function recordSoloRaceToDb(tok, payload) {
  if (!tok || !payload) return;
  try {
    await fetch(`${apiBase()}/api/races/record`, {
      method: 'POST',
      headers: authHeaders(tok),
      body: JSON.stringify(payload),
    });
  } catch {}
}

export async function fetchSocialData(tok) {
  const r = await fetch(`${apiBase()}/api/social`, { headers: authHeaders(tok) });
  if (!r.ok) throw new Error('Failed to load social data');
  return r.json();
}

export async function saveAvatarToDb(tok, avatar) {
  await fetch(`${apiBase()}/api/profile/avatar`, {
    method: 'PATCH',
    headers: authHeaders(tok),
    body: JSON.stringify({ avatar }),
  });
}

export async function sendFriendRequest(tok, targetUsername) {
  const r = await fetch(`${apiBase()}/api/friends/request`, {
    method: 'POST',
    headers: authHeaders(tok),
    body: JSON.stringify({ username: targetUsername }),
  });
  const data = await r.json();
  return r.ok ? data.message || 'Request sent.' : data.error || 'Could not send request.';
}

export async function acceptFriendRequest(tok, requesterId) {
  await fetch(`${apiBase()}/api/friends/accept`, {
    method: 'POST',
    headers: authHeaders(tok),
    body: JSON.stringify({ requesterId }),
  });
}

export async function removeFriendship(tok, otherId) {
  await fetch(`${apiBase()}/api/friends/${encodeURIComponent(otherId)}`, {
    method: 'DELETE',
    headers: authHeaders(tok),
  });
}

export async function exportUserData(tok) {
  const r = await fetch(`${apiBase()}/api/account/export`, { headers: authHeaders(tok) });
  const data = await r.json();
  data.localStats = loadStats();
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'typerush-my-data.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function deleteUserAccount(tok) {
  return fetch(`${apiBase()}/account/delete`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + tok },
  });
}
