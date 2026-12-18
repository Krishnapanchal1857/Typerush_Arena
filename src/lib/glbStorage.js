import { checkDatabaseStatus, getServerUrl } from './api';

const DB_NAME = 'typerush_models';
const CAR_STORE = 'glb_models';
const MAP_STORE = 'glb_maps';
const DB_VERSION = 2;

let _dbConfigured = false;
async function isServerDbEnabled() {
  if (_dbConfigured) return true;
  try {
    const s = await checkDatabaseStatus();
    if (s.configured) {
      _dbConfigured = true;
      return true;
    }
  } catch {}
  return false;
}

function apiBase() {
  const s = getServerUrl();
  return s === window.location.origin ? '' : s.replace(/\/$/, '');
}

function getAdminPin() {
  try {
    return sessionStorage.getItem('tra_admin_pin') || (import.meta.env.VITE_ADMIN_PIN || '1234').trim();
  } catch {
    return (import.meta.env.VITE_ADMIN_PIN || '1234').trim();
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CAR_STORE)) {
        db.createObjectStore(CAR_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(MAP_STORE)) {
        db.createObjectStore(MAP_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function listStore(storeName) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME(storeName), 'readonly');
    const req = tx.objectStore(STORE_NAME(storeName)).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function STORE_NAME(n) {
  return n;
}

async function getStoreItem(storeName, id) {
  if (!id) return null;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function putStoreItem(storeName, record) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

async function saveStoreItem(storeName, prefix, name, buffer, extra = {}) {
  const record = {
    id: `${prefix}_${Date.now()}`,
    name: (name || 'Custom').trim().slice(0, 32) || 'Custom',
    data: buffer,
    createdAt: Date.now(),
    ...extra,
  };
  return putStoreItem(storeName, record);
}

async function deleteStoreItem(storeName, id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ---------- Cars (Neon PostgreSQL when configured, IndexedDB fallback) ---------- */
export async function listGlbModels() {
  if (await isServerDbEnabled()) {
    try {
      const r = await fetch(`${apiBase()}/api/cars`);
      if (r.ok) return r.json();
    } catch {}
  }
  return listStore(CAR_STORE);
}

export async function getGlbModel(id) {
  if (!id) return null;
  const cached = await getStoreItem(CAR_STORE, id).catch(() => null);
  if (cached && cached.data) return cached;

  if (await isServerDbEnabled()) {
    const r = await fetch(`${apiBase()}/api/cars/${encodeURIComponent(id)}/glb`);
    if (!r.ok) return null;
    const data = await r.arrayBuffer();
    const rec = { id, data };
    putStoreItem(CAR_STORE, rec).catch(() => {});
    return rec;
  }
  return cached;
}

export async function saveGlbModel(name, buffer, meta = {}) {
  const payloadMeta = {
    carClass: meta.carClass || 'S',
    stars: meta.stars ?? 5,
    rank: meta.rank ?? 4500,
    flip180: !!meta.flip180,
  };

  if (await isServerDbEnabled()) {
    const qs = new URLSearchParams({
      name: (name || 'Custom Car').trim().slice(0, 32),
      carClass: payloadMeta.carClass,
      stars: String(payloadMeta.stars),
      rank: String(payloadMeta.rank),
      flip180: String(payloadMeta.flip180),
    });
    const r = await fetch(`${apiBase()}/api/admin/cars?${qs.toString()}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-admin-pin': getAdminPin(),
      },
      body: buffer,
    });
    if (!r.ok) throw new Error('Server upload failed');
    const saved = await r.json();
    const record = { ...saved, data: buffer };
    putStoreItem(CAR_STORE, record).catch(() => {});
    return record;
  }

  return saveStoreItem(CAR_STORE, 'glb', name, buffer, payloadMeta);
}

export async function updateGlbModel(id, patch) {
  if (await isServerDbEnabled()) {
    const r = await fetch(`${apiBase()}/api/admin/cars/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-pin': getAdminPin(),
      },
      body: JSON.stringify(patch),
    });
    if (!r.ok) throw new Error('Update failed');
    return r.json();
  }

  const existing = await getStoreItem(CAR_STORE, id);
  if (!existing) return null;
  return putStoreItem(CAR_STORE, { ...existing, ...patch });
}

export async function deleteGlbModel(id) {
  if (await isServerDbEnabled()) {
    const r = await fetch(`${apiBase()}/api/admin/cars/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-admin-pin': getAdminPin() },
    });
    if (!r.ok) throw new Error('Delete failed');
  }
  await deleteStoreItem(CAR_STORE, id).catch(() => {});
}

/* ---------- Maps (Neon PostgreSQL when configured, IndexedDB fallback) ---------- */
export async function listGlbMaps() {
  if (await isServerDbEnabled()) {
    try {
      const r = await fetch(`${apiBase()}/api/maps`);
      if (r.ok) return r.json();
    } catch {}
  }
  return listStore(MAP_STORE);
}

export async function getGlbMap(id) {
  if (!id) return null;
  const cached = await getStoreItem(MAP_STORE, id).catch(() => null);
  if (cached && cached.data) return cached;

  if (await isServerDbEnabled()) {
    const r = await fetch(`${apiBase()}/api/maps/${encodeURIComponent(id)}/glb`);
    if (!r.ok) return null;
    const data = await r.arrayBuffer();
    const rec = { id, data };
    putStoreItem(MAP_STORE, rec).catch(() => {});
    return rec;
  }
  return cached;
}

export async function saveGlbMap(name, buffer) {
  if (await isServerDbEnabled()) {
    const qs = new URLSearchParams({
      name: (name || 'Custom Map').trim().slice(0, 32),
    });
    const r = await fetch(`${apiBase()}/api/admin/maps?${qs.toString()}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-admin-pin': getAdminPin(),
      },
      body: buffer,
    });
    if (!r.ok) throw new Error('Server upload failed');
    const saved = await r.json();
    const record = { ...saved, data: buffer };
    putStoreItem(MAP_STORE, record).catch(() => {});
    return record;
  }

  return saveStoreItem(MAP_STORE, 'map', name, buffer);
}

export async function deleteGlbMap(id) {
  if (await isServerDbEnabled()) {
    const r = await fetch(`${apiBase()}/api/admin/maps/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-admin-pin': getAdminPin() },
    });
    if (!r.ok) throw new Error('Delete failed');
  }
  await deleteStoreItem(MAP_STORE, id).catch(() => {});
}

export async function syncLocalCarsToServer(targetBase = '') {
  const base = targetBase ? targetBase.replace(/\/$/, '') : apiBase();
  if (!targetBase && !(await isServerDbEnabled())) {
    throw new Error('Database is not connected on this server.');
  }
  const local = await listStore(CAR_STORE);
  const remoteRes = await fetch(`${base}/api/cars`);
  if (!remoteRes.ok) {
    throw new Error(`Could not fetch cars from server (${remoteRes.status})`);
  }
  const remote = await remoteRes.json();
  const remoteNames = new Set(remote.map((r) => (r.name || '').trim().toLowerCase()));
  let uploaded = 0;
  let skippedExisting = 0;
  let skippedNoData = 0;
  for (const item of local) {
    const hasBytes =
      item?.data &&
      (item.data instanceof ArrayBuffer || ArrayBuffer.isView(item.data)) &&
      item.data.byteLength > 0;
    if (!hasBytes) {
      skippedNoData++;
      continue;
    }
    const key = (item.name || '').trim().toLowerCase();
    if (key && remoteNames.has(key)) {
      skippedExisting++;
      continue;
    }
    const qs = new URLSearchParams({
      name: (item.name || 'Custom Car').trim().slice(0, 32),
      carClass: item.carClass || 'S',
      stars: String(item.stars ?? 5),
      rank: String(item.rank ?? 4500),
      flip180: String(!!item.flip180),
    });
    const r = await fetch(`${base}/api/admin/cars?${qs.toString()}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'x-admin-pin': getAdminPin(),
      },
      body: item.data,
    });
    if (!r.ok) throw new Error(`Upload failed (${r.status}) — check Admin PIN`);
    if (key) remoteNames.add(key);
    uploaded++;
  }
  return {
    totalLocal: local.length,
    uploaded,
    skippedExisting,
    skippedNoData,
    totalRemote: remote.length,
  };
}

export async function syncLocalMapsToServer() {
  if (!(await isServerDbEnabled())) {
    throw new Error('Database is not connected on this server.');
  }
  const local = await listStore(MAP_STORE);
  const remote = await listGlbMaps();
  const remoteNames = new Set(remote.map((r) => (r.name || '').trim().toLowerCase()));
  let uploaded = 0;
  let skippedExisting = 0;
  let skippedNoData = 0;
  for (const item of local) {
    const hasBytes =
      item?.data &&
      (item.data instanceof ArrayBuffer || ArrayBuffer.isView(item.data)) &&
      item.data.byteLength > 0;
    if (!hasBytes) {
      skippedNoData++;
      continue;
    }
    const key = (item.name || '').trim().toLowerCase();
    if (key && remoteNames.has(key)) {
      skippedExisting++;
      continue;
    }
    await saveGlbMap(item.name, item.data);
    if (key) remoteNames.add(key);
    uploaded++;
  }
  return {
    totalLocal: local.length,
    uploaded,
    skippedExisting,
    skippedNoData,
    totalRemote: remote.length,
  };
}
