/**
 * Past runs, kept on the machine that made them.
 *
 * ── Why not localStorage ──────────────────────────────────────────
 *
 * A full pack is nineteen files and a few megabytes of SVG.
 * localStorage is a five-megabyte string store that throws when it
 * fills, and the throw lands on whoever is saving the run rather
 * than on whoever filled it — so the first person to generate a
 * second pack loses their first one with an error they cannot act
 * on. IndexedDB holds the drawings themselves without that cliff.
 *
 * ── Why keep them at all ──────────────────────────────────────────
 *
 * The Drive copy is the record: it is shared, it survives this
 * laptop, and it is where the next person looks. This is the
 * convenience copy, so that reopening the page after lunch and
 * downloading the DXF again does not mean generating it again and
 * wondering whether it came out the same. Ten runs is enough for
 * that and small enough not to become a filing system of its own.
 */

export type StoredFile = { name: string; kind: "dxf" | "svg" | "txt" | "pdf"; body: string };

export type StoredRun = {
  id: string;
  at: string;
  project: string;
  jobId: string;
  type: string;
  detail: string;
  summary: string;
  passed: boolean;
  savedToJob: boolean;
  /** What it was generated from, so a run can be repeated. */
  params: Record<string, unknown>;
  files: StoredFile[];
};

const DB = "tm-drawings";
const STORE = "runs";
const KEEP = 10;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open the store."));
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("The store refused that."));
        t.oncomplete = () => db.close();
      }),
  );
}

/** Every run, newest first. */
export async function listRuns(): Promise<StoredRun[]> {
  try {
    const all = (await tx<StoredRun[]>("readonly", (s) => s.getAll())) ?? [];
    return all.sort((a, b) => b.at.localeCompare(a.at));
  } catch {
    // A browser with storage turned off is not a reason to break
    // the page; it just means there is no history on it.
    return [];
  }
}

export async function getRun(id: string): Promise<StoredRun | undefined> {
  try {
    return await tx<StoredRun>("readonly", (s) => s.get(id));
  } catch {
    return undefined;
  }
}

/** Save a run, dropping the oldest once there are more than ten. */
export async function saveRun(run: StoredRun): Promise<void> {
  try {
    await tx("readwrite", (s) => s.put(run));
    const all = await listRuns();
    for (const old of all.slice(KEEP)) {
      await tx("readwrite", (s) => s.delete(old.id));
    }
  } catch {
    /* No history on this browser; the Drive copy is the record. */
  }
}

/** Mark a run as having reached the job's folder. */
export async function markSaved(id: string): Promise<void> {
  const run = await getRun(id);
  if (run) await saveRun({ ...run, savedToJob: true });
}
