import { readRecovery, STORAGE_VERSION } from './io/recovery.js';

const storeName = 'editor';
const conflict = () => new DOMException('Changed in another tab', 'ConflictError');

// One store, three records. All three are read and committed in the same transaction.
// Request order serializes edits even if the previous commit hasn't finished yet.
function storage(db, initial) {
  let revision = initial.revision, stopped = false;
  function save({ enabled, current, backup, verified }) {
    const expected = revision++;
    const metadata = { version: STORAGE_VERSION, revision, enabled, verified,
      savedAt: current ? Date.now() : 0 };
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      let failure;
      tx.oncomplete = () => resolve(metadata);
      tx.onabort = () => {
        stopped = true;
        reject(failure ?? tx.error ?? new Error('aborted'));
      };
      const read = store.get('meta');
      read.onsuccess = () => {
        try {
          // A burst of stale edits could otherwise count up to the other tab's
          // revision after the first rejection. Retire the entire queue.
          if (stopped) throw conflict();
          const previous = read.result;
          if (previous === undefined ? expected !== 0 :
            previous.version !== STORAGE_VERSION || previous.revision !== expected) throw conflict();
          store.put(metadata, 'meta');
          if (current) store.put(current, 'draft');
          else store.delete('draft');
          if (backup) store.put(backup, 'valid');
          else store.delete('valid');
        } catch (error) {
          stopped = true;
          failure = error;
          tx.abort();
        }
      };
    });
  }
  return { initial, save, close: () => db.close() };
}

export function openStorage(onLost) {
  return new Promise((resolve, reject) => {
    let db, finished = false;
    function fail(error) {
      db?.close();
      if (finished) return;
      clearTimeout(timer);
      finished = true;
      reject(error);
    }
    const timer = setTimeout(() => fail(new Error('timeout')), 2500);
    try {
      const request = indexedDB.open('killflash.work', 1);
      request.onblocked = () => fail(new Error('blocked'));
      request.onupgradeneeded = () => {
        if (finished) request.transaction.abort();
        else request.result.createObjectStore(storeName);
      };
      request.onerror = () => fail(request.error);
      request.onsuccess = () => {
        db = request.result;
        if (finished) { db.close(); return; }
        db.onversionchange = db.onclose = () => {
          db.close();
          if (finished) onLost();
          else fail(new Error('closed'));
        };
        try {
          const tx = db.transaction(storeName);
          const store = tx.objectStore(storeName);
          const meta = store.get('meta'), draft = store.get('draft'), valid = store.get('valid');
          tx.onabort = () => fail(tx.error);
          tx.oncomplete = () => {
            if (finished) return;
            try {
              const initial = readRecovery(meta.result, draft.result, valid.result);
              clearTimeout(timer);
              finished = true;
              resolve(storage(db, initial));
            } catch (error) { fail(error); }
          };
        } catch (error) { fail(error); }
      };
    } catch (error) { fail(error); }
  });
}
