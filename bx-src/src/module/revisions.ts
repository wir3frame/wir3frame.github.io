import type { Sidecar } from "./sidecar";
import { cleanSidecar } from "./guard";

// The engine embeds its adventure in each save, but BX's artwork and event
// script live separately. Keep old editions out of the small localStorage shelf.
async function revision(id: string, write?: Sidecar | null): Promise<Sidecar | null | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("bx-module-revisions", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("editions");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("editions", write === undefined ? "readonly" : "readwrite");
      const store = tx.objectStore("editions");
      const request = store.get(id);
      request.onsuccess = () => {
        if (write !== undefined && request.result === undefined) store.add(write, id);
      };
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function archive(id: string, bx: Sidecar | null) {
  await revision(id, bx);
}

export async function edition(id: string | null | undefined, fallback: () => Sidecar | null) {
  if (!id || typeof indexedDB === "undefined") return fallback();
  const saved = await revision(id);
  return saved === undefined ? fallback() : saved && cleanSidecar(saved, true);
}

/** Imported saves have no adventure ID. Keep the link when restoring or saving again. */
export async function carryEdition(from: string, to: string) {
  if (typeof indexedDB === "undefined") return;
  const saved = await revision(from);
  if (saved !== undefined) await archive(to, saved);
}
