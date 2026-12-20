export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
  removeItem(key: string): Promise<unknown>;
}

export type StorageCoordinator = <T>(
  run: () => Promise<T>, scope: "normal" | "exclusive" | "recovery", key?: string,
) => Promise<T>;

/** Serialize actual I/O; an exclusive restore cannot interleave with an ordinary save. */
export function createStorageAccess(raw: KeyValueStorage) {
  let queue: Promise<unknown> = Promise.resolve();
  let exclusive = false;
  let quarantined = false;
  let coordinate: StorageCoordinator = run => run();
  function enqueue<T>(key: string, operation: () => Promise<T>): Promise<T> {
    if (exclusive || quarantined) return Promise.reject(new Error("Saved data is being recovered. Please try again after recovery."));
    const result = queue.catch(() => {}).then(() => coordinate(operation, "normal", key));
    queue = result;
    return result;
  }
  return {
    getItem: (key: string) => enqueue(key, () => raw.getItem(key)),
    setItem: (key: string, value: string) => enqueue(key, () => raw.setItem(key, value)),
    removeItem: (key: string) => enqueue(key, () => raw.removeItem(key)),
    setCoordinator(next: StorageCoordinator) { coordinate = next; },
    quarantine(value: boolean) { quarantined = value; },
    async exclusively<T>(operation: (storage: KeyValueStorage) => Promise<T>): Promise<T> {
      if (exclusive) throw new Error("Another backup operation is already running.");
      exclusive = true;
      try { await queue.catch(() => {}); return await coordinate(() => operation(raw), quarantined ? "recovery" : "exclusive"); }
      finally { exclusive = false; }
    },
  };
}
