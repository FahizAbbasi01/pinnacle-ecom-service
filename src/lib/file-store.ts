import { checkRemoteMode } from "./remote-store";

/**
 * FILE STORE
 * Uses Supabase Storage (/api/files) when Supabase is configured,
 * falling back to browser IndexedDB in sample mode.
 */
const DB = "pinnacle-files";
const STORE = "files";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function putFile(id: string, file: Blob): Promise<void> {
  if (await checkRemoteMode()) {
    const form = new FormData();
    form.set("id", id);
    form.set("file", file);
    const res = await fetch("/api/files", { method: "POST", body: form });
    if (!res.ok) throw new Error("Upload failed");
    return;
  }
  const db = await open();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(file, id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}

export async function getFile(id: string): Promise<Blob | undefined> {
  if (await checkRemoteMode()) {
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(id)}`);
      if (!res.ok) return undefined;
      return await res.blob();
    } catch {
      return undefined;
    }
  }
  const db = await open();
  const out = await new Promise<Blob | undefined>((res, rej) => {
    const r = db.transaction(STORE).objectStore(STORE).get(id);
    r.onsuccess = () => res(r.result as Blob | undefined);
    r.onerror = () => rej(r.error);
  });
  db.close();
  return out;
}

export async function deleteFile(id: string): Promise<void> {
  if (await checkRemoteMode()) {
    try {
      await fetch(`/api/files/${encodeURIComponent(id)}`, { method: "DELETE" });
    } catch {}
    return;
  }
  const db = await open();
  await new Promise<void>((res) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => res();
  });
  db.close();
}

export const newFileId = () => `F${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
