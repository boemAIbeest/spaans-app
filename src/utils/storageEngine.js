// Opslag op het eigen toestel. IndexedDB is de hoofdopslag, localStorage een directe spiegel:
// die is meteen leesbaar bij het opstarten en vangt het op als IndexedDB niet werkt (en andersom).

const DB = 'spaans-leren';
const STORE = 'kv';

let opening = null;

function open() {
  opening ??= new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB ontbreekt'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB is geblokkeerd'));
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => { opening = null; }; // iOS verbreekt de verbinding soms op de achtergrond
      db.onversionchange = () => { db.close(); opening = null; };
      resolve(db);
    };
    return undefined;
  });
  opening.catch(() => { opening = null; });
  return opening;
}

async function transact(mode, action, retry = true) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error ?? req.error);
    });
  } catch (e) {
    if (!retry || e?.name === 'QuotaExceededError') throw e;
    opening = null; // verbinding was verlopen: één keer opnieuw
    return transact(mode, action, false);
  }
}

export const readDurable = (key) => transact('readonly', (s) => s.get(key));
const putDurable = (key, text) => transact('readwrite', (s) => s.put(text, key));

export function readMirror(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function writeMirror(key, text) {
  try { localStorage.setItem(key, text); return true; } catch { return false; }
}

const pending = new Map(); // sleutel -> laatste tekst die nog weggeschreven moet worden
const writing = new Map(); // sleutel -> lopende schrijfronde

/** Schrijft naar IndexedDB. Komen er meer wijzigingen tegelijk, dan telt alleen de laatste. Geeft true als het lukte. */
export function writeDurable(key, text) {
  pending.set(key, text);
  if (!writing.has(key)) {
    writing.set(key, (async () => {
      let ok = true;
      while (pending.has(key)) {
        const next = pending.get(key);
        pending.delete(key);
        try { await putDurable(key, next); ok = true; } catch { ok = false; }
      }
      writing.delete(key);
      return ok;
    })());
  }
  return writing.get(key);
}

/** Vraagt de browser om de opslag nooit automatisch op te ruimen. */
export async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) return false;
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}

/** Vraagt het bij het opstarten, en nog eens bij de eerste tik: sommige browsers staan het dan pas toe. */
export function keepStoragePersistent() {
  requestPersistence();
  const onTap = () => {
    for (const e of ['pointerup', 'keydown']) window.removeEventListener(e, onTap);
    requestPersistence();
  };
  for (const e of ['pointerup', 'keydown']) window.addEventListener(e, onTap);
}

export async function storageStatus() {
  const supported = typeof navigator !== 'undefined' && !!navigator.storage;
  const [persisted, estimate, durable] = await Promise.all([
    supported && navigator.storage.persisted ? navigator.storage.persisted().catch(() => false) : false,
    supported && navigator.storage.estimate ? navigator.storage.estimate().catch(() => null) : null,
    open().then(() => true, () => false),
  ]);
  return { persisted, usage: estimate?.usage ?? null, quota: estimate?.quota ?? null, durable };
}
