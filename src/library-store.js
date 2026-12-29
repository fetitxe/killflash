import { LIBRARY_VERSION, readDesign, nameKey } from './io/library.js';

// Separate from killflash.work v1. Older clients and the autosave switch keep
// their original data and can still be used after rolling back the application.
export function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
}

function transaction(db, stores, mode, start) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let result, failure;
    const abort = error => {
      failure = error;
      tx.abort();
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = event => { failure ??= event.target.error; };
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('aborted'));
    try { start(tx, value => { result = value; }, abort); }
    catch (error) { abort(error); }
  });
}

function connection(db) {
  const designs = 'designs', images = 'thumbnails', meta = 'meta';
  async function list() {
    const { stamp, rows } = await transaction(db, [designs, meta], 'readonly', (tx, finish) => {
      const current = tx.objectStore(meta).get('revision');
      const items = tx.objectStore(designs).getAll();
      items.onsuccess = () => finish({ stamp: current.result, rows: items.result });
    });
    const records = [], damaged = [];
    for (const row of rows) {
      try {
        if (row.version !== LIBRARY_VERSION || typeof row.token !== 'string') throw new Error('version');
        records.push({ ...readDesign(row), token: row.token });
      } catch { damaged.push(row.id); }
    }
    return { stamp, records, damaged };
  }

  // An import first validates its complete selection in a worker. Only the
  // final short transaction may update records, previews and their revision.
  async function write(snapshot, changes, remove = []) {
    const remaining = new Map(snapshot.records.map(d => [d.id, d]));
    for (const id of remove) remaining.delete(id);
    for (const { design } of changes) {
      if (snapshot.damaged.includes(design.id)) throw new Error('damaged');
      remaining.set(design.id, design);
    }
    if (new Set(Array.from(remaining.values(), d => nameKey(d.name))).size !== remaining.size)
      throw new Error('duplicate');
    const token = newId();
    return transaction(db, [meta, designs, images], 'readwrite', (tx, finish, abort) => {
      const head = tx.objectStore(meta), entries = tx.objectStore(designs), previews = tx.objectStore(images);
      const current = head.get('revision');
      current.onsuccess = () => {
        if (snapshot.stamp !== current.result) { abort(new Error('conflict')); return; }
        try {
          for (const id of remove) {
            entries.delete(id);
            previews.delete(id);
          }
          for (const { design, thumbnail } of changes) {
            entries.put({ ...design, token, version: LIBRARY_VERSION });
            if (thumbnail === null) previews.delete(design.id);
            else if (thumbnail !== undefined) previews.put(thumbnail, design.id);
          }
          head.put(token, 'revision');
          finish(token);
        } catch (error) { abort(error); }
      };
    });
  }

  function thumbnail(id, token) {
    return transaction(db, [designs, images], 'readonly', (tx, finish) => {
      const design = tx.objectStore(designs).get(id);
      const request = tx.objectStore(images).get(id);
      request.onsuccess = () => {
        const image = request.result;
        if (design.result?.token === token && typeof image === 'string' &&
            /^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(image)) finish(image);
      };
    });
  }

  return { list, write, thumbnail, close: () => db.close() };
}

export function openLibrary() {
  return new Promise((resolve, reject) => {
    let expired = false;
    function fail(error) {
      expired = true;
      clearTimeout(timer);
      reject(error);
    }
    const timer = setTimeout(() => fail(new Error('unavailable')), 3000);
    try {
      const request = indexedDB.open('killflash.library', LIBRARY_VERSION);
      request.onblocked = () => fail(new Error('blocked'));
      request.onerror = () => fail(request.error);
      request.onupgradeneeded = () => {
        if (expired) { request.transaction.abort(); return; }
        const db = request.result;
        db.createObjectStore('meta');
        db.createObjectStore('designs', { keyPath: 'id' });
        db.createObjectStore('thumbnails');
      };
      request.onsuccess = () => {
        const db = request.result;
        if (expired) { db.close(); return; }
        clearTimeout(timer);
        db.onversionchange = () => db.close();
        resolve(connection(db));
      };
    } catch (error) { fail(error); }
  });
}
