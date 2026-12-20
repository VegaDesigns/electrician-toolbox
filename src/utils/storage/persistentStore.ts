import { isStoragePreparing, registerStorageParticipant } from "./maintenance";

export type StorageSnapshot<T> = {
  value: T; ready: boolean; loading: boolean; saving: boolean; dirty: boolean;
  error: "load" | "save" | null; conflict: boolean;
};

/** An older snapshot must not retry over changes made by another writer. */
export class StorageConflictError extends Error {}

/** Reads never write. A failed read must succeed before edits can be saved. */
export function createPersistentStore<T>(
  loadValue: () => Promise<T>,
  saveValue: (value: T, lastSaved: T) => Promise<void>,
  initial: T,
  validateUpdate?: (value: T, current: T) => void,
) {
  const empty: StorageSnapshot<T> = { value: initial, ready: false, loading: false, saving: false, dirty: false, error: null, conflict: false };
  let snapshot = empty;
  let lastSaved = initial;
  const listeners = new Set<() => void>();
  let loading: Promise<void> | null = null;
  let queue = Promise.resolve();
  let generation = 0;
  let revision = 0;
  function publish(next: Partial<StorageSnapshot<T>>) {
    snapshot = { ...snapshot, ...next };
    listeners.forEach(listener => listener());
  }
  function read() {
    if (loading) return loading;
    const session = generation;
    const operation = Promise.resolve().then(loadValue)
      .then(value => {
        if (session !== generation) return;
        lastSaved = value;
        publish({ value, ready: true, dirty: false, error: null, conflict: false });
      })
      .catch(() => {
        if (session === generation) publish({ error: snapshot.conflict ? "save" : "load" });
      })
      .finally(() => {
        if (session !== generation) return;
        loading = null;
        publish({ loading: false });
      });
    loading = operation;
    publish({ loading: true, error: snapshot.conflict ? "save" : null });
    return operation;
  }
  function load() { return snapshot.ready ? Promise.resolve() : read(); }
  // Only an explicit decision may discard the local draft, and only after a good read.
  async function reloadLatest() {
    if (!snapshot.conflict || snapshot.saving || isStoragePreparing()) return false;
    const session = generation;
    await read();
    return session === generation && snapshot.ready && !snapshot.conflict;
  }
  function setValue(update: T | ((current: T) => T)) {
    if (!snapshot.ready || snapshot.conflict || isStoragePreparing()) return Promise.resolve(false);
    const value = typeof update === "function" ? (update as (current: T) => T)(snapshot.value) : update;
    // A failed write retries the already validated snapshot. A partial repair
    // might still exceed a limit, so comparing that snapshot to itself is wrong.
    if (value !== snapshot.value) validateUpdate?.(value, snapshot.value);
    const session = generation, request = ++revision;
    const operation = queue.then(async () => {
      try {
        if (session !== generation || snapshot.conflict) return false;
        // Compare inside the queue so only successful writes advance the baseline.
        await saveValue(value, lastSaved);
        if (session !== generation) return false;
        lastSaved = value;
        if (request === revision) publish({ dirty: false, error: null });
        return true;
      } catch (cause) {
        if (session !== generation) return false;
        if (cause instanceof StorageConflictError) publish({ error: "save", conflict: true });
        else if (request === revision) publish({ error: "save" });
        return false;
      } finally {
        if (request === revision) publish({ saving: false });
      }
    });
    queue = operation.then(() => {});
    publish({ value, dirty: true, saving: true, error: null });
    return operation;
  }
  registerStorageParticipant({
    async settle(purpose) {
      await loading;
      await queue;
      // A confirmed restore journals the original raw bytes, even when they cannot be decoded.
      // Never skip a failed write or export a record that failed to load.
      if (snapshot.dirty || snapshot.error === "save" || (snapshot.error === "load" && purpose !== "restore")) {
        throw new Error("Save or reload your changes before making a backup or restoring one.");
      }
    },
    reset() {
      generation++;
      revision++;
      loading = null;
      lastSaved = initial;
      snapshot = empty;
      listeners.forEach(listener => listener());
    },
  });
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load, setValue, reloadLatest,
    retry: () => snapshot.ready ? setValue(snapshot.value) : load(),
  };
}
