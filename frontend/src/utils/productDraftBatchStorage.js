const DB_NAME = "storeall_product_draft_batch";
const DB_VERSION = 1;
const FILE_STORE = "files";
const META_KEY = "storeall_product_draft_batch_meta_v1";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(FILE_STORE)) {
        db.createObjectStore(FILE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

export async function idbPutFile(id, file) {
  const db = await openDb();
  const payload = {
    name: file.name,
    type: file.type,
    lastModified: file.lastModified,
    blob: file,
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILE_STORE, "readwrite");
    tx.objectStore(FILE_STORE).put(payload, id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function idbGetFileAsync(id) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(FILE_STORE, "readonly");
        const req = tx.objectStore(FILE_STORE).get(id);
        req.onsuccess = () => {
          db.close();
          const row = req.result;
          if (!row) {
            resolve(null);
            return;
          }
          const file = new File([row.blob], row.name, {
            type: row.type,
            lastModified: row.lastModified,
          });
          resolve(file);
        };
        req.onerror = () => {
          db.close();
          reject(req.error);
        };
      }),
  );
}

export function idbDeleteFileAsync(id) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(FILE_STORE, "readwrite");
        tx.objectStore(FILE_STORE).delete(id);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      }),
  );
}

export function idbClearFilesAsync() {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(FILE_STORE, "readwrite");
        tx.objectStore(FILE_STORE).clear();
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      }),
  );
}

export function loadDraftBatchMeta() {
  try {
    const raw = sessionStorage.getItem(META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDraftBatchMeta(draftsMeta) {
  try {
    sessionStorage.setItem(META_KEY, JSON.stringify(draftsMeta));
  } catch {
    // quota — ignorer
  }
}

export function clearDraftBatchMeta() {
  try {
    sessionStorage.removeItem(META_KEY);
  } catch {
    // ignore
  }
}

export function newDraftId() {
  return `draft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function newFileId(prefix = "f") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
