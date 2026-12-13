const DB_NAME = 'typerush_models';
const CAR_STORE = 'glb_models';
const MAP_STORE = 'glb_maps';
const DB_VERSION = 2;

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
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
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

async function saveStoreItem(storeName, prefix, name, buffer, extra = {}) {
  const db = await openDb();
  const record = {
    id: `${prefix}_${Date.now()}`,
    name: (name || 'Custom').trim().slice(0, 32) || 'Custom',
    data: buffer,
    createdAt: Date.now(),
    ...extra,
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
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

export const listGlbModels = () => listStore(CAR_STORE);
export const getGlbModel = (id) => getStoreItem(CAR_STORE, id);
export const saveGlbModel = (name, buffer, meta = {}) =>
  saveStoreItem(CAR_STORE, 'glb', name, buffer, {
    carClass: meta.carClass || 'S',
    stars: meta.stars ?? 5,
    rank: meta.rank ?? 4500,
    flip180: !!meta.flip180,
  });
export async function updateGlbModel(id, patch) {
  const existing = await getStoreItem(CAR_STORE, id);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CAR_STORE, 'readwrite');
    tx.objectStore(CAR_STORE).put(updated);
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error);
  });
}
export const deleteGlbModel = (id) => deleteStoreItem(CAR_STORE, id);

export const listGlbMaps = () => listStore(MAP_STORE);
export const getGlbMap = (id) => getStoreItem(MAP_STORE, id);
export const saveGlbMap = (name, buffer) => saveStoreItem(MAP_STORE, 'map', name, buffer);
export const deleteGlbMap = (id) => deleteStoreItem(MAP_STORE, id);
