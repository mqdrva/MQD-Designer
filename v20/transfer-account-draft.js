function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('mqd-transfer-signin', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}
async function draftTransaction(mode, execute) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('Could not save transfer artwork.'));
      execute(tx.objectStore('drafts'), value => { result = value; });
    });
  } finally { db.close(); }
}
export async function rememberTransferDraft(draft, storage, marker) {
  const previous = storage.getItem(marker);
  const id = crypto.randomUUID();
  await draftTransaction('readwrite', store => {
    if (previous) store.delete(previous);
    store.put({draft, created:Date.now()}, id);
  });
  storage.setItem(marker, id);
  return id;
}
export async function onceTransferDraft(storage, marker, callbackId) {
  const id = callbackId || storage.getItem(marker);
  if (!id) return null;
  const draft = await draftTransaction('readwrite', (store, result) => {
    const request = store.get(id);
    request.onsuccess = () => {
      const row = request.result;
      result(row && Date.now() - row.created < 24*60*60*1000 ? row.draft : null);
      store.delete(id);
    };
  });
  if (storage.getItem(marker) === id) storage.removeItem(marker);
  return draft;
}
