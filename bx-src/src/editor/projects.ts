// The editor's projects: each is one module being written (the osrlib adventure document and its BX
// sidecar), kept in IndexedDB in this browser until it is exported as a .bxmod.
import type { AdventureDocument } from "../engine/api";
import type { Sidecar } from "../module/sidecar";

export interface Project {
  id: string;
  doc: AdventureDocument;
  bx: Sidecar;
  /** Milliseconds since the epoch. */
  updated: number;
}

export interface ProjectInfo {
  id: string;
  name: string;
  updated: number;
}

const DB = "bx-editor";
const STORE = "projects";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

export async function listProjects(): Promise<ProjectInfo[]> {
  const all = await tx<Project[]>("readonly", (s) => s.getAll() as IDBRequest<Project[]>);
  return all.map((p) => ({ id: p.id, name: p.doc.payload.name, updated: p.updated })).sort((a, b) => b.updated - a.updated);
}

export const getProject = (id: string) => tx<Project | undefined>("readonly", (s) => s.get(id) as IDBRequest<Project | undefined>);

export async function putProject(p: Project): Promise<void> {
  p.updated = Date.now();
  // Structured clone keeps the editor's live objects out of the store.
  await tx("readwrite", (s) => s.put(JSON.parse(JSON.stringify(p)) as Project));
}

export const deleteProject = (id: string) => tx("readwrite", (s) => s.delete(id));

export const newProjectId = () => `prj_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
