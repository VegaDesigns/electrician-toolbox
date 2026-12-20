import assert from "node:assert/strict";
import test from "node:test";
import {
  createMaterialLine, decodeLists, editLine, editMaterialLine, restoreLine, splitLines, materialParts,
  materialText, listEntryIssue, validQuantityInput, FIELD_TOO_LONG, type ListLine,
} from "./materialLists";
import { getJobSummary, summarizeList } from "../../screens/jobBoard/jobSummary";
import { MAX_SAVED_FIELD_CHARS } from "../storage/limits";

test("notes survive storage and editing without changing legacy material rows", () => {
  const note = { id: "note", text: "Check storage", done: true, previous: [], kind: "note" as const };
  const legacy = { id: "item", text: "4 connectors", done: false, previous: [] };
  const data = { lists: [{ id: "run", title: "Run", createdAt: 1, completed: false, lines: [legacy, note] }] };
  assert.deepEqual(decodeLists(JSON.stringify(data)), data);
  assert.equal(editLine(note, "Check roof storage").kind, "note");
  assert.deepEqual(editLine(note, "Check roof storage").previous, []);
  assert.equal(editLine(note, "Check roof storage").text, "Check roof storage");
  const invalid = { lists: [{ ...data.lists[0], lines: [{ ...note, kind: "unknown" }] }] };
  assert.throws(() => decodeLists(JSON.stringify(invalid)));
});

test("optional quantities format and reopen without duplicating prefixes", () => {
  assert.equal(materialText("0", "Couplings"), "Couplings");
  assert.equal(materialText("4", "Couplings"), "4 - Couplings");
  assert.deepEqual(materialParts("4 - Couplings"), { quantity: "4", description: "Couplings" });
  assert.deepEqual(materialParts('1 1/4" couplings'), { quantity: "0", description: '1 1/4" couplings' });
});

test("invalid pasted quantities are rejected rather than changing the material count", () => {
  for (const entry of ["1.5", "1/2", "-2", "2 rolls of 100", "1,5", "1000000", "10\n"]) {
    assert.ok(listEntryIssue("rolls", entry));
    assert.equal(validQuantityInput(entry, "board"), false);
  }
  for (const entry of ["", "0", "999999"]) {
    assert.equal(listEntryIssue("rolls", entry), null);
    assert.equal(validQuantityInput(entry, "board"), false);
  }
  assert.equal(validQuantityInput("99999", "board"), true);
  assert.equal(validQuantityInput("1", "board"), true);
});

test("a note or material that would break backup validation cannot be submitted", () => {
  const limit = "x".repeat(MAX_SAVED_FIELD_CHARS);
  assert.equal(listEntryIssue(limit, null), null);
  assert.equal(listEntryIssue(limit + "y", null), FIELD_TOO_LONG);
  assert.equal(listEntryIssue(limit, "0"), null);
  assert.equal(listEntryIssue(limit, "1"), FIELD_TOO_LONG);
  assert.equal(listEntryIssue(limit.slice(4), "1"), null);
});

test("four couplings can become one remaining with recoverable wording", () => {
  const original = { id: "line", text: '4 - 1¼" couplings', done: true, previous: [] };
  const edited = editLine(original, '1 - 1¼" couplings');
  assert.equal(edited.done, false);
  assert.deepEqual(edited.previous, [original.text]);
  assert.equal(restoreLine(edited).text, original.text);
  assert.equal(restoreLine(edited).done, false);
  assert.equal(editLine(edited, edited.text), edited);
  assert.equal(editLine(edited, "  "), edited);
});

test("multiline paste keeps quantities and trade wording intact", () => {
  assert.deepEqual(splitLines(' 6 coup\r\n\r\n4 - 4" square\n 1 1/4 connector '), ["6 coup", '4 - 4" square', "1 1/4 connector"]);
});

const job = (lines: ListLine[]) => ({ id: "job", title: "Roof", createdAt: 10, completed: false, lines });
const roundTrip = (line: ListLine) => decodeLists(JSON.stringify({ lists: [job([line])] })).lists[0].lines[0];

test("separate pasted rows remain literal, independently checkable materials", () => {
  const lines = splitLines("6 coples\r4 abrazaderas\r\n\n742 - EMT strap\u2028  ")
    .map((text, index) => createMaterialLine(String(index), "0", text));
  assert.deepEqual(lines.map(line => line.text), ["6 coples", "4 abrazaderas", "742 - EMT strap"]);
  lines[0].done = true;
  assert.equal(summarizeList(job(lines)).remaining, 2);
  assert.deepEqual(materialParts(roundTrip(lines[2])), { quantity: "0", description: "742 - EMT strap" });
});

test("saving a checked part number unchanged keeps the original text, state and history", () => {
  for (const description of ["742 - EMT strap", "000742 - EMT strap", "0 - unassigned", "1234567 - coupling", "341 -   north wall"]) {
    const line = roundTrip({ ...createMaterialLine("x", "", description), done: true });
    assert.deepEqual(materialParts(line), { quantity: "0", description });
    assert.equal(editMaterialLine(line, "0", description), line);
  }
  for (const text of ["000742 - EMT strap", "0 - unassigned", "1234567 - coupling", "341 -   north wall"]) {
    const legacy = roundTrip({ id: "x", text, done: true, previous: ["older"] });
    assert.deepEqual(materialParts(legacy), { quantity: "0", description: text });
    assert.equal(editMaterialLine(legacy, "0", text), legacy);
  }
});

test("edits preserve the count distinction even when displayed text is identical", () => {
  const part = createMaterialLine("x", "0", "4 - EMT");
  const counted = editMaterialLine({ ...part, done: true }, "04", "EMT");
  assert.equal(counted.text, part.text);
  assert.equal(counted.done, false);
  assert.equal(editMaterialLine(counted, "4", "EMT"), counted);
  const edited = roundTrip(editMaterialLine(counted, "6", "742 - strap"));
  assert.deepEqual(materialParts(edited), { quantity: "6", description: "742 - strap" });
  const first = restoreLine(edited);
  assert.deepEqual(first, counted);
  assert.deepEqual(materialParts(first), { quantity: "4", description: "EMT" });
  assert.deepEqual(restoreLine(first), part);
});

test("legacy count and part history survive new edits, reload and repeated restore", () => {
  const legacy = { id: "old", text: "24 - Bushings", done: false, previous: ["000123 - Board"] };
  assert.deepEqual(materialParts(legacy), { quantity: "24", description: "Bushings" });
  const first = editMaterialLine(legacy, "0", "61 - Lamp");
  const second = editMaterialLine(first, "2", "Connectors");
  const restored = restoreLine(roundTrip(second));
  assert.deepEqual(restored, first);
  assert.deepEqual(materialParts(restored), { quantity: "0", description: "61 - Lamp" });
  const original = restoreLine(roundTrip(restored));
  assert.deepEqual(original, legacy);
  assert.deepEqual(materialParts(restoreLine(original)), { quantity: "0", description: "000123 - Board" });
});

test("list decoding blocks unusable IDs and contradictory count metadata", () => {
  const line = { ...createMaterialLine("one", "4", "EMT"), previous: ["3 - EMT"] };
  for (const id of ["", "  ", "\t"]) {
    assert.throws(() => roundTrip({ ...line, id }));
    assert.throws(() => decodeLists(JSON.stringify({ lists: [{ ...job([line]), id }] })));
  }
  for (const invalid of [
    { quantity: "5" }, { quantity: "04" }, { quantity: 4 }, { quantity: null }, { kind: "note" },
    { previousQuantities: [] }, { previousQuantities: ["4"] }, { previousQuantities: {} },
  ]) assert.throws(() => roundTrip({ ...line, ...invalid } as ListLine));
  assert.throws(() => createMaterialLine("x", "1000000", "Strap"));
});

test("progress reserves 0 and 100 percent for no collected rows and all collected rows", () => {
  const rows = Array.from({ length: 250 }, (_, n) => createMaterialLine(String(n), "1", "Box"));
  const note = { id: "n", kind: "note" as const, text: "Call", done: false, previous: [] };
  assert.equal(summarizeList(job([note])).percent, 0);
  for (const [done, percent] of [[0, 0], [1, 1], [125, 50], [249, 99], [250, 100]]) {
    const list = job([...rows.map((row, n) => ({ ...row, done: n < done })), note]);
    assert.equal(summarizeList(list).percent, percent);
    assert.equal(getJobSummary({ lists: [list] })?.percent, percent);
    assert.equal(summarizeList(list).remaining, 250 - done);
  }
});

test("saved lists retain item order, edit history and completion across reload", () => {
  const data = { lists: [{ id: "run", title: "Hallway", createdAt: 100, completed: true, lines: [
    editLine({ id: "a", text: "4 couplings", done: false, previous: [] }, "1 coupling"),
    { id: "b", text: "4 connectors", done: true, previous: [] },
  ] }] };
  assert.deepEqual(decodeLists(JSON.stringify(data)), data);
  assert.throws(() => decodeLists('{"lists":[{}]}'));
  assert.throws(() => decodeLists(JSON.stringify({ lists: [data.lists[0], data.lists[0]] })));
});
