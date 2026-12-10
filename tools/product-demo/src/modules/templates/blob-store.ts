export function openMedia(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("demo.templates.media.v1", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function writeFiles(change: (store: IDBObjectStore) => void) {
  const db = await openMedia();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("files", "readwrite");
      change(tx.objectStore("files"));
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function storeFiles(files: Map<string, Blob>) {
  const added: string[] = [];
  await writeFiles((store) => {
    for (const [hash, file] of files) {
      const key = store.getKey(hash);
      key.onsuccess = () => {
        if (key.result !== undefined) return;
        store.add(file, hash);
        added.push(hash);
      };
    }
  });
  return async () => {
    if (added.length)
      await writeFiles((store) => {
        for (const hash of added) store.delete(hash);
      });
  };
}
export async function clearTemplateFiles() {
  if (typeof indexedDB !== "undefined")
    await writeFiles((store) => store.clear());
}
