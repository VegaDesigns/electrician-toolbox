import test from "node:test";
import assert from "node:assert/strict";
import { createPersistentStore, StorageConflictError } from "./persistentStore";
import { resetStorageParticipants, withSettledStorage } from "./maintenance";

test("failed reads protect existing data and retry actually reloads it", async () => {
  let fail = true, writes = 0;
  const original = { favorites: ["pigtail"] };
  const store = createPersistentStore(async () => { if (fail) throw Error("read"); return original; }, async () => { writes++; }, { favorites: [] as string[] });
  await store.load();
  assert.equal(store.getSnapshot().error, "load");
  assert.equal(await store.setValue({ favorites: [] }), false);
  assert.equal(writes, 0);
  fail = false;
  await store.retry();
  assert.deepEqual(store.getSnapshot().value, original);
  assert.equal(store.getSnapshot().ready, true);
  assert.equal(writes, 0);
});
test("rapid edits save in order and retry retains the latest unsaved value", async () => {
  const saved: number[] = []; let fail = true;
  const store = createPersistentStore(async () => 1, async value => { if (fail) throw Error("write"); saved.push(value); }, 0);
  await store.load();
  await Promise.all([store.setValue(2), store.setValue(n => n + 1)]);
  assert.equal(store.getSnapshot().value, 3);
  assert.equal(store.getSnapshot().dirty, true);
  fail = false;
  await store.retry();
  await Promise.all([store.setValue(4), store.setValue(5)]);
  assert.deepEqual(saved, [3, 4, 5]);
  assert.equal(store.getSnapshot().dirty, false);
});
test("duplicate mount loads share one read and do not reset edits", async () => {
  let reads = 0;
  const store = createPersistentStore(async () => { reads++; return 5; }, async () => {}, 0);
  await Promise.all([store.load(), store.load()]);
  await store.setValue(9);
  await store.load();
  assert.equal(reads, 1);
  assert.equal(store.getSnapshot().value, 9);
});

test("a late read cannot replace a restored session or its saved baseline", async () => {
  let finish!: (value: number) => void, reads = 0;
  const baselines: number[] = [];
  const store = createPersistentStore(async () => {
    if (++reads === 1) return new Promise<number>(resolve => { finish = resolve; });
    return 42;
  }, async (_, prior) => { baselines.push(prior); }, 0);
  const oldRead = store.load();
  await Promise.resolve();
  resetStorageParticipants();
  await Promise.all([store.load(), store.load()]);
  assert.equal(reads, 2);
  finish(1);
  await oldRead;
  assert.equal(store.getSnapshot().value, 42);
  assert.equal(await store.setValue(43), true);
  assert.deepEqual(baselines, [42]);
});

test("backup waits for pending saves, blocks new edits and clears stale in-memory state", async () => {
  let saved = 1;
  let finish!: () => void;
  const store = createPersistentStore(async () => saved, async value => {
    await new Promise<void>(resolve => { finish = resolve; }); saved = value;
  }, 0);
  await store.load();
  const save = store.setValue(2);
  await Promise.resolve();
  const capture = withSettledStorage(async () => saved);
  assert.equal(await store.setValue(99), false);
  finish(); await save;
  assert.equal(await capture, 2);
  resetStorageParticipants();
  assert.equal(store.getSnapshot().ready, false);
  await store.load(); assert.equal(store.getSnapshot().value, 2);
});
test("failed saves block backups until retried rather than exporting stale data", async () => {
  let fail = true;
  const store = createPersistentStore(async () => 1, async () => { if (fail) throw Error("full"); }, 0);
  await store.load(); await store.setValue(2);
  let entered = false;
  await assert.rejects(withSettledStorage(async () => { entered = true; }), /Save or reload/);
  await assert.rejects(withSettledStorage(async () => { entered = true; }, "restore"), /Save or reload/);
  assert.equal(entered, false);
  fail = false; await store.retry();
  await withSettledStorage(async () => { entered = true; });
  assert.equal(entered, true);
});

test("a failed clean read blocks export but allows a confirmed replacement and reload", async () => {
  let raw = "{corrupt";
  const store = createPersistentStore(async () => JSON.parse(raw) as number, async value => { raw = JSON.stringify(value); }, 0);
  await store.load();
  assert.equal(store.getSnapshot().error, "load");
  assert.equal(await store.setValue(99), false);
  await assert.rejects(withSettledStorage(async () => raw), /Save or reload/);
  await withSettledStorage(async () => {
    assert.equal(raw, "{corrupt");
    raw = "42";
    resetStorageParticipants();
  }, "restore");
  await store.load();
  assert.equal(store.getSnapshot().value, 42);
  assert.equal(store.getSnapshot().error, null);
});

test("preflight rejects invalid edits before publishing and retries an accepted repair", async () => {
  let fail = true;
  const saved: number[] = [];
  const store = createPersistentStore(async () => 12, async value => {
    if (fail) throw Error("write");
    saved.push(value);
  }, 0, (value, current) => {
    if (value > 10 && value >= current) throw Error("over limit");
  });
  await store.load();
  const initial = store.getSnapshot();
  assert.throws(() => store.setValue(n => n + 1), /over limit/);
  assert.equal(store.getSnapshot(), initial);
  assert.equal(await store.setValue(11), false);
  fail = false;
  assert.equal(await store.retry(), true);
  assert.deepEqual(saved, [11]);
});

test("queued edits compare against successful saves, skipping a failed write", async () => {
  const attempts: [number, number][] = [];
  const store = createPersistentStore(async () => 1, async (next, prior) => {
    attempts.push([prior, next]);
    if (next === 3) throw Error("write");
  }, 0);
  await store.load();
  assert.deepEqual(await Promise.all([store.setValue(2), store.setValue(3), store.setValue(4)]), [true, false, true]);
  assert.deepEqual(attempts, [[1, 2], [2, 3], [2, 4]]);
  assert.equal(store.getSnapshot().dirty, false);
});

test("a stale tab cannot overwrite a saved job, even on queued edits or retry", async () => {
  let disk = "", failRead = false, writes = 0;
  const editor = () => createPersistentStore(async () => {
    if (failRead) throw Error("read failed");
    return disk;
  }, async (next, prior) => {
    if (prior !== disk) throw new StorageConflictError();
    disk = next;
    writes++;
  }, "");
  const a = editor(), b = editor();
  await Promise.all([a.load(), b.load()]);
  assert.equal(await a.setValue("Floor 4"), true);
  assert.deepEqual(await Promise.all([b.setValue("New"), b.setValue("Pending")]), [false, false]);
  assert.equal(b.getSnapshot().conflict, true);
  assert.equal(b.getSnapshot().dirty, true);
  assert.equal(b.getSnapshot().saving, false);
  assert.equal(await b.retry(), false);
  assert.equal(await b.setValue("stale"), false);
  await assert.rejects(withSettledStorage(async () => disk), /Save or reload/);
  failRead = true;
  assert.equal(await b.reloadLatest(), false);
  assert.equal(b.getSnapshot().value, "Pending");
  assert.equal(b.getSnapshot().conflict, true);
  assert.equal(writes, 1);
  assert.equal(disk, "Floor 4");
  failRead = false;
  assert.equal(await b.reloadLatest(), true);
  assert.equal(b.getSnapshot().value, "Floor 4");
  assert.equal(b.getSnapshot().error, null);
  assert.equal(b.getSnapshot().dirty, false);
  assert.equal(b.getSnapshot().conflict, false);
  assert.equal(await b.setValue(value => value + " updated"), true);
  assert.equal(disk, "Floor 4 updated");
  assert.equal(await withSettledStorage(async () => disk), disk);
});
