import assert from "node:assert/strict";
import test from "node:test";
import { DATA_KEYS, MAX_BACKUP_BYTES, MAX_BACKUP_RECORD_NODES, makeBackup, utf8Length, type BackupRecords } from "../backup/schema";
import { MAX_SAVED_FIELD_CHARS } from "../storage/limits";
import { assertListWriteFits, clearOversizedHistory, hasOversizedHistory, listBackupIssue, ListWriteLimitError } from "./listLimits";
import { editMaterialLine, restoreLine, type ListLine, type MaterialLists } from "./materialLists";

const empty: MaterialLists = { lists: [] };
const line: ListLine = { id: "one", text: "EMT", done: true, previous: [] };
const jobs = (...lines: ListLine[]): MaterialLists => ({
  lists: [{ id: "job", title: "Hallway", createdAt: 1, completed: false, lines }],
});
function backup(data: MaterialLists) {
  const records = Object.fromEntries(DATA_KEYS.map(key => [key, null])) as BackupRecords;
  records[DATA_KEYS[0]] = JSON.stringify(data);
  return makeBackup(records, "unknown");
}

test("list writes use the same node boundary as backup for optional fields and history", () => {
  // Eight nodes through the lines array and five for this material with empty history.
  const history = Array<string>(MAX_BACKUP_RECORD_NODES - 13).fill("EMT");
  const exact = jobs({ ...line, quantity: undefined, previous: history });
  const extra = jobs({ ...line, previous: [...history, "New revision"] });
  assert.equal(listBackupIssue(exact), null);
  assert.doesNotThrow(() => backup(exact));
  assert.throws(() => assertListWriteFits(extra, exact), ListWriteLimitError);
  assert.throws(() => backup(extra));
  const evenLarger = jobs({ ...line, previous: [...history, "B", "C"] });
  assert.doesNotThrow(() => assertListWriteFits(extra, evenLarger));
  assert.doesNotThrow(() => assertListWriteFits(exact, extra));
});

test("the byte limit counts the escaped backup string and multi-byte text", () => {
  for (const text of ["\\", "線"]) {
    const revision = text.repeat(90_000);
    const history = Array<string>(text === "\\" ? 15 : 20).fill(revision);
    const data = jobs({ ...line, previous: history });
    assert.ok(JSON.stringify(data).length < MAX_BACKUP_BYTES);
    assert.ok(utf8Length(JSON.stringify(JSON.stringify(data))) > MAX_BACKUP_BYTES);
    assert.throws(() => assertListWriteFits(data, empty), ListWriteLimitError);
    assert.throws(() => backup(data), /5 MB/);
    const reduced = jobs({ ...line, previous: history.slice(2) });
    assert.doesNotThrow(() => assertListWriteFits(reduced, data));
    assert.doesNotThrow(() => backup(reduced));
  }
});

test("shortening old wording keeps the oversized copy until explicit cleanup", () => {
  const limit = "Z".repeat(MAX_SAVED_FIELD_CHARS);
  const legacy = { ...line, text: limit + "1", previous: [limit, "4 - Elbows"] };
  const shortened = editMaterialLine(legacy, "2", "Elbows");
  assert.throws(() => assertListWriteFits(jobs(legacy), empty), ListWriteLimitError);
  assert.doesNotThrow(() => assertListWriteFits(jobs(shortened), jobs(legacy)));
  assert.ok(listBackupIssue(jobs(shortened)));
  assert.ok(hasOversizedHistory(shortened));
  assert.equal(shortened.previous.at(-1), legacy.text);
  const cleaned = clearOversizedHistory(shortened);
  assert.deepEqual(cleaned.previous, [limit, "4 - Elbows"]);
  assert.equal(shortened.previous.at(-1), legacy.text);
  assert.equal(hasOversizedHistory(cleaned), false);
  assert.equal(listBackupIssue(jobs(cleaned)), null);
  assert.doesNotThrow(() => backup(jobs(cleaned)));
  assert.equal(clearOversizedHistory(cleaned), cleaned);
});

test("history cleanup preserves quantity metadata and supports one repair at a time", () => {
  const old = "A".repeat(MAX_SAVED_FIELD_CHARS + 1);
  const first: ListLine = {
    ...line, quantity: "0", previous: ["Elbows", old, "2 - 3/4 straps", old],
    previousQuantities: [null, "0", "2", "0"],
  };
  const second = { ...line, id: "two", previous: [old] };
  const corrected = clearOversizedHistory(first);
  assert.deepEqual(corrected.previousQuantities, [null, "2"]);
  assert.equal(restoreLine(corrected).quantity, "2");
  assert.equal(corrected.done, true);
  const partial = jobs(corrected, second);
  assert.ok(listBackupIssue(partial));
  assert.doesNotThrow(() => assertListWriteFits(partial, jobs(first, second)));
  assert.throws(() => assertListWriteFits(jobs(first, second), partial), ListWriteLimitError);
  const final = jobs(corrected, clearOversizedHistory(second));
  assert.doesNotThrow(() => assertListWriteFits(final, partial));
  assert.doesNotThrow(() => backup(final));
});
