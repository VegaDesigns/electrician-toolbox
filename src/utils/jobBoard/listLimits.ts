import { BACKUP_FORMAT, BACKUP_VERSION, DATA_KEYS, MAX_BACKUP_BYTES, MAX_BACKUP_RECORD_NODES, utf8Length } from "../backup/schema";
import { MAX_SAVED_FIELD_CHARS } from "../storage/limits";
import type { ListLine, MaterialLists } from "./materialLists";

const LONG_TEXT = "A job or its edit history contains oversized text. Shorten the text or review the history before backing up.";
const TOO_LARGE = "Jobsite Lists exceeds the backup limit. Copy important jobs before reducing the list size.";

// The list record is itself JSON inside a JSON string. Include the envelope, even
// when every other tool is empty. The export checks all nine sections together.
const envelopeBytes = utf8Length(JSON.stringify({
  format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: new Date(0).toISOString(),
  appVersion: "unknown", records: Object.fromEntries(DATA_KEYS.map(key => [key, key === DATA_KEYS[0] ? "" : null])),
}));

export class ListWriteLimitError extends Error {}

function measure(data: MaterialLists) {
  let nodes = 0, fieldExcess = 0, currentExcess = 0;
  // Count JSON values, including arrays and objects, exactly as backup validation
  // does. An absent optional property is omitted from the serialized object.
  const raw = JSON.stringify(data, (key, value: unknown) => {
    if (value !== undefined) nodes++;
    if (typeof value === "string" && value.length > MAX_SAVED_FIELD_CHARS) {
      const excess = value.length - MAX_SAVED_FIELD_CHARS;
      fieldExcess += excess;
      if (key === "text" || key === "title") currentExcess += excess;
    }
    return value;
  });
  // JSON.stringify already escaped control characters. The outer string uses at
  // most three bytes per UTF-16 unit. Avoid a second pass for ordinary lists.
  const byteExcess = raw.length * 3 + envelopeBytes <= MAX_BACKUP_BYTES ? 0 :
    Math.max(0, utf8Length(JSON.stringify(raw)) - 2 + envelopeBytes - MAX_BACKUP_BYTES);
  return { fieldExcess, currentExcess, byteExcess, nodeExcess: Math.max(0, nodes - MAX_BACKUP_RECORD_NODES) };
}

function issue(size: ReturnType<typeof measure>) {
  if (size.fieldExcess) return LONG_TEXT;
  return size.byteExcess || size.nodeExcess ? TOO_LARGE : null;
}

export function listBackupIssue(data: MaterialLists): string | null {
  return issue(measure(data));
}

/** Older jobs can exceed more than one limit. Permit a repair in steps, including
 * shortening a material while retaining its original wording for review. */
export function assertListWriteFits(data: MaterialLists, prior: MaterialLists): void {
  const next = measure(data);
  const problem = issue(next);
  if (!problem) return;
  const before = measure(prior);
  const limits = ["fieldExcess", "currentExcess", "byteExcess", "nodeExcess"] as const;
  if (limits.every(key => next[key] <= before[key]) && limits.some(key => next[key] < before[key])) return;
  throw new ListWriteLimitError(problem);
}

export function hasOversizedHistory(line: ListLine) {
  return line.previous.some(text => text.length > MAX_SAVED_FIELD_CHARS);
}

/** Call only on explicit confirmation. Retain every valid revision and its count. */
export function clearOversizedHistory(line: ListLine): ListLine {
  if (!hasOversizedHistory(line)) return line;
  const previous: string[] = [];
  const previousQuantities: (string | null)[] = [];
  line.previous.forEach((text, index) => {
    if (text.length > MAX_SAVED_FIELD_CHARS) return;
    previous.push(text);
    if (line.previousQuantities) previousQuantities.push(line.previousQuantities[index]);
  });
  return line.previousQuantities ? { ...line, previous, previousQuantities } : { ...line, previous };
}
