import assert from "node:assert/strict";
import test from "node:test";
import { decodeBenderSetup, defaultBenderSetup, updateBenderSettings } from "../bending/setup";
import { createWorkItem } from "../jobBoard/jobBoard";
import { BUILT_IN_PANEL_SCHEMES, makeConductorColor } from "../panelColors/phase";
import { BACKUP_FORMAT, DATA_KEYS, MAX_BACKUP_BYTES, backupSummary, makeBackup, parseBackup, type BackupRecords, type ToolboxBackup } from "./schema";
import { BackupReviewChangedError, readRecords, recoverInterruptedRestore, RecoveryRequiredError, RESTORE_JOURNAL_KEY, restoreBackup } from "./transaction";
import type { KeyValueStorage } from "../storage/access";
import { withoutBackupNotice } from "./notice";
import { createBackupTabGuard, RESTORE_REVISION_KEY } from "./tabGuard";
import { createStorageAccess } from "../storage/access";

function records(): BackupRecords {
  const data = Object.fromEntries(DATA_KEYS.map(key => [key, null])) as BackupRecords;
  data[DATA_KEYS[0]] = JSON.stringify({ lists: [{ id: "job-1", title: "Hallway", completed: false, createdAt: 1, lines: [{ id: "line-1", text: "4 - Couplings", done: false, previous: [], kind: "material" }] }] });
  data[DATA_KEYS[1]] = JSON.stringify({ customSchemes: [], selectedSchemeId: BUILT_IN_PANEL_SCHEMES[0].id });
  data[DATA_KEYS[2]] = JSON.stringify([{ id: "calc-1", expression: "5+2", result: "7", createdAt: 1, resultKind: "number", rawValue: 7, isFavorite: true }]);
  data[DATA_KEYS[3]] = JSON.stringify({ precision: 16 });
  data[DATA_KEYS[4]] = JSON.stringify(defaultBenderSetup());
  data[DATA_KEYS[5]] = JSON.stringify({ material: "copper", size: "6", ambientBand: "96-104", conductorCountBand: "4-6", lugRating: "75" });
  data[DATA_KEYS[6]] = JSON.stringify({ favoriteIds: ["emt"], recentIds: ["emt"] });
  data[DATA_KEYS[7]] = JSON.stringify({ version: 1, themeId: "forest", mode: "dark" });
  data[DATA_KEYS[8]] = JSON.stringify({ jobs: [], items: [createWorkItem("old-item", "task", "Retained task", 1)] });
  return data;
}
const backup = () => makeBackup(records(), "0.9.3", new Date("2026-09-28T00:00:00.000Z"));
function fakeStorage(initial: BackupRecords) {
  const map = new Map<string, string>(Object.entries(initial).filter((pair): pair is [string, string] => pair[1] !== null));
  let writes = 0;
  const storage: KeyValueStorage = {
    async getItem(key) { return map.get(key) ?? null; },
    async setItem(key, value) { writes++; map.set(key, value); },
    async removeItem(key) { writes++; map.delete(key); },
  };
  return { map, storage, get writes() { return writes; } };
}
test("backup round trip preserves all nine sections and review counts", () => {
  const parsed = parseBackup(JSON.stringify(backup()));
  assert.deepEqual(parsed.records, records());
  assert.deepEqual(backupSummary(parsed), { lists: 1, items: 1, panelPresets: 0, calculations: 1, favoriteTerms: 1, legacyItems: 1, legacyJobs: 0, includesLegacy: true });
});
test("ambiguous previous boards cannot be exported or restored over existing data", async () => {
  const initial = records(), fake = fakeStorage(initial);
  const item = createWorkItem("old-task", "task", "Check boxes", 1);
  const job = { id: "old-job", name: "Kitchen", createdAt: 1 };
  const line = { id: "line", quantity: 1, unit: "ea", name: "Boxes", collected: false };
  const step = { id: "step", label: "Label", done: true };
  for (const board of [
    { jobs: [job, job], items: [] },
    { jobs: [], items: [item, item] },
    { jobs: [], items: [{ ...item, materials: [line, line] }] },
    { jobs: [], items: [{ ...item, checklist: [step, step] }] },
    { jobs: [], items: [{ ...item, dueOn: "2026-02-31" }] },
  ]) {
    const data = { ...initial, [DATA_KEYS[8]]: JSON.stringify(board) };
    assert.throws(() => makeBackup(data, "0.9.5"), /previous board/);
    await assert.rejects(restoreBackup(fake.storage, { ...backup(), records: data }), /previous board/);
  }
  assert.equal(fake.writes, 0);
  assert.deepEqual(await readRecords(fake.storage), initial);
});
test("backup and restore preserve old single-draft records and deductions for inactive sizes", async () => {
  const key = DATA_KEYS[4];
  const initial = defaultBenderSetup();
  const settings = updateBenderSettings({ ...initial.settings, size: 3, deduction: 12 }, { size: 1 });
  const old = { settings: initial.settings, bend: "offset", drafts: { offset: { ...initial.drafts.offset, height: "8-1/2″" } } };
  const data = records();
  for (const setup of [old, { ...initial, settings }]) {
    data[key] = JSON.stringify(setup);
    const fake = fakeStorage(records());
    await restoreBackup(fake.storage, makeBackup(data, "0.9.5"));
    const raw = (await readRecords(fake.storage))[key]!;
    assert.equal(raw, data[key]);
    const restored = decodeBenderSetup(raw);
    if (setup === old) assert.equal(restored.drafts.offset.height, "8-1/2″");
    else assert.equal(updateBenderSettings(restored.settings, { size: 3 }).deduction, 12);
  }
});
test("damaged bender settings and malformed measurements cannot start a restore", async () => {
  const key = DATA_KEYS[4], initial = records(), fake = fakeStorage(initial);
  const setup = defaultBenderSetup();
  const { settings, drafts } = setup;
  const damaged = [
    ...["6″5", '6"5', "6--1/2", "1/0", "", "0", "12001", "n/a"].map(height =>
      ({ ...setup, drafts: { ...drafts, offset: { ...drafts.offset, height } } })),
    ...(["stub", "back"] as const).map(id =>
      ({ ...setup, drafts: { ...drafts, [id]: { ...drafts[id], location: "n/a" } } })),
    ...[{}, { ...settings, size: 4 }, { ...settings, deduction: "12" }, { ...settings, precision: "32" },
      ...[[], { 3: "12" }, { 1: 12 }, { 4: 10 }, { "01": 10 }, { 0: 55 }].map(deductionsBySize =>
        ({ ...settings, deductionsBySize }))].map(bad => ({ ...setup, settings: bad })),
  ];
  for (const value of damaged) {
    const candidate = { ...backup(), records: { ...initial, [key]: JSON.stringify(value) } };
    await assert.rejects(restoreBackup(fake.storage, candidate), /Bending setup/);
  }
  assert.equal(fake.writes, 0);
  assert.deepEqual(await readRecords(fake.storage), initial);
});
test("appearance accepts older backups and round trips list or grid without coercing invalid views", () => {
  const data = records();
  const key = DATA_KEYS[7];
  const appearance = { version: 1, themeId: "volt", mode: "dark", language: "es" };
  for (const toolView of [undefined, "list", "grid"]) {
    data[key] = JSON.stringify({ ...appearance, toolView });
    const restored = parseBackup(JSON.stringify(makeBackup(data, "0.9.5")));
    assert.equal(restored.records[key], data[key]);
  }
  for (const toolView of ["", "tiles", ["grid"], false, null, 1]) {
    data[key] = JSON.stringify({ ...appearance, toolView });
    assert.throws(() => makeBackup(data, "0.9.5"), /Appearance/);
  }
});
test("wrong app, future version, malformed JSON, oversized file, missing or extra keys are rejected", () => {
  const value = backup();
  for (const raw of ["{oops", JSON.stringify({ ...value, format: "another-app" }), JSON.stringify({ ...value, version: 2 }), JSON.stringify({ ...value, records: {} }), JSON.stringify({ ...value, records: { ...value.records, arbitrary: "{}" } }), "x".repeat(MAX_BACKUP_BYTES + 1)]) {
    assert.throws(() => parseBackup(raw));
  }
});
test("corrupt records and duplicate list ids are rejected without normalization or loss", () => {
  const data = records(); data[DATA_KEYS[2]] = "not-json";
  assert.throws(() => makeBackup(data, "0.9.3"), /Workpad history/);
  const list = JSON.parse(data[DATA_KEYS[0]]!).lists[0]; data[DATA_KEYS[2]] = null;
  data[DATA_KEYS[0]] = JSON.stringify({ lists: [list, list] });
  assert.throws(() => makeBackup(data, "0.9.3"), /Jobsite Lists/);
});
test("enum-like arrays are rejected instead of coercing into electrical preferences", () => {
  for (const field of ["ambientBand", "conductorCountBand", "lugRating"]) {
    const data = records(), wire = JSON.parse(data[DATA_KEYS[5]]!); wire[field] = [wire[field]]; data[DATA_KEYS[5]] = JSON.stringify(wire);
    assert.throws(() => makeBackup(data, "0.9.3"), /Wire Guide/);
  }
  const data = records(), bend = JSON.parse(data[DATA_KEYS[4]]!); bend.settings.method = ["geometry"]; data[DATA_KEYS[4]] = JSON.stringify(bend);
  assert.throws(() => makeBackup(data, "0.9.3"), /Bending/);
});
test("malformed retained legacy rows and panel swatches are rejected", () => {
  const data = records(); data[DATA_KEYS[8]] = JSON.stringify({ jobs: [], items: [{ id: "bad", title: "bad", checklist: [null], materials: [null] }] });
  assert.throws(() => makeBackup(data, "0.9.3"), /previous board/);
  data[DATA_KEYS[8]] = null;
  const scheme = { ...BUILT_IN_PANEL_SCHEMES[0], id: "custom-1", isBuiltIn: false, isQuickChoice: false, colors: structuredClone(BUILT_IN_PANEL_SCHEMES[0].colors) };
  const color = Object.values(scheme.colors)[0]! as unknown as { hex: unknown }; color.hex = ["#123456"];
  data[DATA_KEYS[1]] = JSON.stringify({ customSchemes: [scheme], selectedSchemeId: scheme.id });
  assert.throws(() => makeBackup(data, "0.9.3"), /Panel Colors/);
});
test("a validated restore replaces all keys, removes absent records and leaves unrelated storage alone", async () => {
  const current = records(); const next = backup(); next.records[DATA_KEYS[0]] = null; next.records[DATA_KEYS[3]] = '{"precision":8}';
  const fake = fakeStorage(current); fake.map.set("unrelated", "keep");
  await restoreBackup(fake.storage, next);
  assert.deepEqual(await readRecords(fake.storage), next.records);
  assert.equal(fake.map.get("unrelated"), "keep"); assert.equal(fake.map.has(RESTORE_JOURNAL_KEY), false);
});
test("import rejects duplicate phases, misleading swatches and unsupported panel choices before writing", async () => {
  const scheme = { ...BUILT_IN_PANEL_SCHEMES[0], id: "fixture", isBuiltIn: false, isQuickChoice: false };
  const input = (preset: typeof scheme) => ({ ...backup(), records: {
    ...records(), [DATA_KEYS[1]]: JSON.stringify({ customSchemes: [preset], selectedSchemeId: preset.id }),
  } });
  const fake = fakeStorage(records());
  for (const bad of [
    { ...scheme, colors: { ...scheme.colors, A: makeConductorColor("Red") } },
    { ...scheme, colors: { ...scheme.colors, A: { ...makeConductorColor("Black"), hex: "#D94A43" } } },
    { ...scheme, colors: { ...scheme.colors, A: { ...makeConductorColor("Black"), textHex: "#14171A" } } },
    { ...scheme, colors: { ...scheme.colors, neutral: makeConductorColor("Pink") } },
    { ...scheme, colors: { ...scheme.colors, ground: makeConductorColor("White") } },
    { ...scheme, voltageSystem: "120/240V" },
  ]) await assert.rejects(restoreBackup(fake.storage, input(bad)), /Panel Colors/);
  assert.equal(fake.writes, 0);
  for (const builtIn of BUILT_IN_PANEL_SCHEMES) {
    const valid = input({ ...builtIn, id: "fixture", isBuiltIn: false, isQuickChoice: false });
    await restoreBackup(fake.storage, valid);
    assert.deepEqual(await readRecords(fake.storage), valid.records);
  }
});
test("an interrupted replacement preserves a pre-existing unreadable section byte for byte", async () => {
  const current = records();
  current[DATA_KEYS[0]] = "{broken";
  const fake = fakeStorage(current);
  let fail = true;
  await assert.rejects(restoreBackup({ ...fake.storage, setItem: async (key, value) => {
    if (fail && key === DATA_KEYS[1]) { fail = false; throw Error("disk full"); }
    return fake.storage.setItem(key, value);
  } }, backup()), /previous saved data was recovered/);
  assert.deepEqual(await readRecords(fake.storage), current);
  await restoreBackup(fake.storage, backup());
  assert.deepEqual(await readRecords(fake.storage), records());
});
test("invalid import is rechecked at the write boundary and never mutates storage", async () => {
  const fake = fakeStorage(records());
  await assert.rejects(restoreBackup(fake.storage, { ...backup(), format: "wrong" } as unknown as ToolboxBackup));
  assert.equal(fake.writes, 0);
});
test("current read failure or journal write failure cannot replace saved data", async () => {
  for (const operation of ["read", "journal"]) {
    const current = records(), fake = fakeStorage(current), base = fake.storage;
    const broken: KeyValueStorage = { ...base,
      getItem: async key => { if (operation === "read" && key === DATA_KEYS[1]) throw Error("read failure"); return base.getItem(key); },
      setItem: async (key, value) => { if (operation === "journal" && key === RESTORE_JOURNAL_KEY) throw Error("full"); return base.setItem(key, value); },
    };
    await assert.rejects(restoreBackup(broken, backup()));
    assert.deepEqual(await readRecords(base), current);
  }
});
test("mid-restore save failure rolls back verified exact originals", async () => {
  const current = records(), fake = fakeStorage(current), next = backup(); next.records[DATA_KEYS[0]] = null;
  let failed = false;
  const broken: KeyValueStorage = { ...fake.storage, setItem: async (key, value) => {
    if (key === DATA_KEYS[3] && !failed) { failed = true; throw Error("disk full"); }
    return fake.storage.setItem(key, value);
  } };
  await assert.rejects(restoreBackup(broken, next), /previous saved data was recovered/);
  assert.deepEqual(await readRecords(fake.storage), current); assert.equal(fake.map.has(RESTORE_JOURNAL_KEY), false);
});
test("full storage cannot strand a rollback behind a newly imported large record", async () => {
  const empty = Object.fromEntries(DATA_KEYS.map(key => [key, null])) as BackupRecords;
  const initial: BackupRecords = { ...empty, [DATA_KEYS[0]]: JSON.stringify({ lists: [
    { id: "job", title: "QA".repeat(1000), createdAt: 12, completed: false, lines: [] },
  ] }) };
  const next = makeBackup({
    ...empty,
    [DATA_KEYS[6]]: JSON.stringify({ favoriteIds: ["qa".repeat(995)], recentIds: [] }),
    [DATA_KEYS[8]]: JSON.stringify({ jobs: [{ id: "one", name: "job".repeat(900), createdAt: 12 }], items: [] }),
  }, "0.9.6");
  const journal = JSON.stringify({ version: 1, original: initial });
  const quota = journal.length + initial[DATA_KEYS[0]]!.length + 500;
  const fake = fakeStorage(initial);
  const limited: KeyValueStorage = { ...fake.storage, async setItem(key, value) {
    const used = [...new Map(fake.map).set(key, value).values()].reduce((size, item) => size + item.length, 0);
    if (used > quota) throw Error("quota exceeded");
    return fake.storage.setItem(key, value);
  } };
  await assert.rejects(restoreBackup(limited, next), /previous saved data was recovered/);
  assert.deepEqual(await readRecords(limited), initial);
  assert.equal(fake.map.has(RESTORE_JOURNAL_KEY), false);

  // The same situation at startup, after a process stopped mid-restore.
  await limited.setItem(RESTORE_JOURNAL_KEY, journal);
  await limited.removeItem(DATA_KEYS[0]);
  await limited.setItem(DATA_KEYS[6], next.records[DATA_KEYS[6]]!);
  assert.equal(await recoverInterruptedRestore(limited), true);
  assert.deepEqual(await readRecords(limited), initial);
  assert.equal(fake.map.has(RESTORE_JOURNAL_KEY), false);
});

test("failed rollback retains a recovery journal and later recovery restores old data", async () => {
  const current = records(), fake = fakeStorage(current), next = backup(); next.records[DATA_KEYS[0]] = null;
  const broken: KeyValueStorage = { ...fake.storage, setItem: async (key, value) => {
    if (key === DATA_KEYS[3]) throw Error("disk unavailable"); return fake.storage.setItem(key, value);
  } };
  await assert.rejects(restoreBackup(broken, next), RecoveryRequiredError);
  assert.equal(fake.map.has(RESTORE_JOURNAL_KEY), true);
  assert.equal(await recoverInterruptedRestore(fake.storage), true);
  assert.deepEqual(await readRecords(fake.storage), current);
});
test("cleanup read failure never triggers an unjournaled rollback", async () => {
  const current = records(), fake = fakeStorage(current), next = backup(); next.records[DATA_KEYS[0]] = null; next.records[DATA_KEYS[3]] = '{"precision":8}';
  let removed = false; let rollbackWrites = 0;
  const broken: KeyValueStorage = { ...fake.storage,
    removeItem: async key => { await fake.storage.removeItem(key); if (key === RESTORE_JOURNAL_KEY) removed = true; },
    getItem: async key => { if (removed && key === RESTORE_JOURNAL_KEY) throw Error("cleanup verification read failed"); return fake.storage.getItem(key); },
    setItem: async (key, value) => { if (removed) { rollbackWrites++; throw Error("rollback would fail"); } return fake.storage.setItem(key, value); },
  };
  await assert.rejects(restoreBackup(broken, next), RecoveryRequiredError);
  assert.equal(rollbackWrites, 0);
  assert.deepEqual(await readRecords(fake.storage), next.records);
  assert.equal(await recoverInterruptedRestore(fake.storage), false);
});
test("interrupted restore replays journal before allowing current data to be used", async () => {
  const current = records(), fake = fakeStorage(current);
  fake.map.set(RESTORE_JOURNAL_KEY, JSON.stringify({ version: 1, original: current })); fake.map.delete(DATA_KEYS[0]);
  assert.equal(await recoverInterruptedRestore(fake.storage), true);
  assert.deepEqual(await readRecords(fake.storage), current);
});
test("corrupt journal does not silently reset or expose mixed saved data", async () => {
  const current = records(), fake = fakeStorage(current); fake.map.set(RESTORE_JOURNAL_KEY, "broken");
  await assert.rejects(recoverInterruptedRestore(fake.storage), RecoveryRequiredError);
  assert.deepEqual(await readRecords(fake.storage), current); assert.equal(fake.map.get(RESTORE_JOURNAL_KEY), "broken");
});
test("potentially persisted journal is cleaned or quarantined on protection failure", async () => {
  const current = records(), fake = fakeStorage(current);
  const broken: KeyValueStorage = { ...fake.storage, setItem: async (key, value) => {
    await fake.storage.setItem(key, value); if (key === RESTORE_JOURNAL_KEY) throw Error("write acknowledgment lost");
  } };
  await assert.rejects(restoreBackup(broken, backup()), /restore did not start/);
  assert.equal(fake.map.has(RESTORE_JOURNAL_KEY), false); assert.deepEqual(await readRecords(fake.storage), current);
});
test("all-empty valid backup is explicit replacement rather than a merge", () => {
  const empty = Object.fromEntries(DATA_KEYS.map(key => [key, null])) as BackupRecords;
  assert.equal(makeBackup(empty, "0.9.3").format, BACKUP_FORMAT);
  assert.equal(backupSummary(makeBackup(empty, "0.9.3")).lists, 0);
  assert.equal(backupSummary(makeBackup(empty, "0.9.3")).legacyJobs, 0);
  empty[DATA_KEYS[8]] = JSON.stringify({ jobs: [{ id: "1", name: "Hallway", createdAt: 1 }], items: [] });
  assert.equal(backupSummary(makeBackup(empty, "0.9.3")).legacyJobs, 1);
});

test("ambiguous keys, impossible calendar dates and misleading versions cannot reach review", () => {
  const sample = backup();
  const raw = JSON.stringify(sample);
  assert.throws(() => parseBackup(raw.replace('"records":{', '"records":{"electrician-toolbox:material-lists:v1":null,')));
  assert.throws(() => parseBackup(raw.replace('"version":1', '"version":2,"\\u0076ersion":1')));
  for (const createdAt of ["2026-02-31", "2025-02-29T00:00:00Z", "2", "2026-13-01"]) {
    assert.throws(() => parseBackup(JSON.stringify({ ...sample, createdAt })), /date is invalid/);
  }
  for (const appVersion of ["", "   ", "0.9\n.5", "a\u0000", "1\u202e5"]) {
    assert.throws(() => parseBackup(JSON.stringify({ ...sample, appVersion })), /version is invalid/);
  }
  const date = "2024-02-29T23:00:00-05:00";
  assert.equal(parseBackup(JSON.stringify({ ...sample, createdAt: date })).createdAt, date);
  sample.records[DATA_KEYS[3]] = '{"precision":16,"\\u0070recision":8}';
  assert.throws(() => parseBackup(JSON.stringify(sample)), /Workpad settings/);
  const notes = records();
  const lists = JSON.parse(notes[DATA_KEYS[0]]!);
  lists.lists[0].lines[0].text = 'Check \\ EMT { "key": 1, "key": 1 } and tabs\t';
  notes[DATA_KEYS[0]] = JSON.stringify(lists);
  assert.deepEqual(parseBackup(JSON.stringify(makeBackup(notes, "0.9.3"))).records, notes);
});

test("a change to any of the nine reviewed sections cancels replacement before the journal", async () => {
  for (const key of DATA_KEYS) {
    const original = records(), fake = fakeStorage(original);
    fake.map.set(key, "different bytes");
    await assert.rejects(restoreBackup(fake.storage, backup(), original), BackupReviewChangedError);
    assert.equal(fake.writes, 0);
    assert.equal(fake.map.get(key), "different bytes");
  }
});

test("a failed revision write rolls the nine sections back before deleting recovery information", async () => {
  const initial = records(), fake = fakeStorage(initial), next = backup();
  next.records[DATA_KEYS[1]] = null;
  await assert.rejects(restoreBackup(fake.storage, next, initial, () => {
    assert.ok(fake.map.has(RESTORE_JOURNAL_KEY));
    throw Error("full");
  }), /previous saved data was recovered/);
  assert.deepEqual(await readRecords(fake.storage), initial);
  assert.equal(fake.map.has(RESTORE_JOURNAL_KEY), false);
});

test("without Web Locks, a page cannot replay an old draft over an in-progress or completed restore", async () => {
  const original = records(), fake = fakeStorage(original), next = backup();
  const storage = {
    getItem(key: string) { return fake.map.get(key) ?? null; },
    setItem(key: string, value: string) { fake.map.set(key, value); },
  };
  const gate = createStorageAccess(fake.storage);
  let stale = false;
  const inactive = createBackupTabGuard(() => storage, undefined, () => { stale = true; });
  gate.setCoordinator(inactive.coordinate);
  const active = createBackupTabGuard(() => storage, undefined, () => {});
  fake.map.set(RESTORE_JOURNAL_KEY, JSON.stringify({ version: 1, original }));
  await assert.rejects(gate.setItem(DATA_KEYS[8], "old board"), /being restored/);
  fake.map.delete(RESTORE_JOURNAL_KEY);
  next.records[DATA_KEYS[8]] = null;
  await restoreBackup(fake.storage, next, original, active.markReplacement);
  assert.ok(fake.map.has(RESTORE_REVISION_KEY));
  for (const key of DATA_KEYS) await assert.rejects(gate.setItem(key, "old work"), /Another tab/);
  assert.equal(stale, true);
  await assert.rejects(gate.exclusively(readRecords), /Another tab/);
  await gate.setItem("unrelated", "separate");
  assert.equal(fake.map.get("unrelated"), "separate");
  assert.deepEqual(await readRecords(fake.storage), next.records);
  gate.quarantine(true);
  await gate.exclusively(recoverInterruptedRestore);
  gate.quarantine(false);
  assert.equal(await gate.getItem(DATA_KEYS[8]), null);
});
test("acknowledging restore clears its notice without changing epoch or recovery state", () => {
  const before = { status: "ready", epoch: 4, noticeTitle: "Backup restored", notice: "Your saved work is ready.", error: "" };
  const after = withoutBackupNotice(before);
  assert.deepEqual(after, { ...before, noticeTitle: "", notice: "" });
  assert.equal(before.noticeTitle, "Backup restored");
  assert.equal(after.epoch, before.epoch);
  assert.deepEqual(withoutBackupNotice(after), after);
});
test("new favorites and finish settings round-trip in the existing appearance section only", () => {
  const data = records();
  const key = DATA_KEYS[7];
  const settings = { version: 1, themeId: "signature", language: "es", mode: "light", toolView: "grid",
    favorites: ["bending", "job-board", "trade-talk", "wire-guide"], favoriteLayout: "grid", startScreen: "favorites" };
  data[key] = JSON.stringify(settings);
  assert.deepEqual(parseBackup(JSON.stringify(makeBackup(data, "0.9.5"))).records, data);
  for (const invalid of [{ favorites: [] }, { favoriteLayout: null }, { startScreen: "bad" }, { favorites: ["bending", "bending", "job-board", "wire-guide"] }]) {
    data[key] = JSON.stringify({ ...settings, ...invalid });
    assert.throws(() => makeBackup(data, "0.9.5"), /Appearance/);
  }
});
