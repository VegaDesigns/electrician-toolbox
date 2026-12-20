import { MAX_SAVED_FIELD_CHARS } from "../storage/limits";

export type ListLine = {
  id: string; text: string; done: boolean; previous: string[]; kind?: "material" | "note";
  // Keep formatted text for sharing and existing backups. Zero marks a literal description.
  quantity?: string;
  // Parallel to previous. A missing array or null entry denotes older, text-only wording.
  previousQuantities?: (string | null)[];
};
export type MaterialList = { id: string; title: string; lines: ListLine[]; completed: boolean; createdAt: number };
export type MaterialLists = { lists: MaterialList[] };

export function editLine(line: ListLine, text: string): ListLine {
  const next = text.trim();
  if (line.kind === "note") return next ? { ...line, text: next, previous: [], done: false } : line;
  return !next || next === line.text ? line : replaceMaterial(line, next);
}

export function materialParts(source: ListLine | string): { quantity: string; description: string } {
  const text = typeof source === "string" ? source : source.text;
  if (typeof source !== "string" && source.quantity !== undefined) {
    const quantity = source.quantity;
    return { quantity, description: quantity === "0" ? text : text.slice(quantity.length + 3) };
  }
  // Only the exact prefix emitted by the old quantity field can represent a count.
  const match = text === text.trimEnd() && text.match(/^([1-9]\d{0,5}) - (\S.*)$/s);
  return match ? { quantity: match[1], description: match[2] } : { quantity: "0", description: text };
}

export function createMaterialLine(id: string, quantity: string, description: string): ListLine {
  if (!id.trim() || !description.trim() || listEntryIssue(description, quantity)) throw new Error("Invalid material");
  return {
    id, kind: "material", text: materialText(quantity, description),
    quantity: String(Number(quantity)), done: false, previous: [],
  };
}

export function editMaterialLine(line: ListLine, quantity: string, description: string): ListLine {
  if (line.kind === "note" || !description.trim() || listEntryIssue(description, quantity)) return line;
  const current = materialParts(line);
  const count = String(Number(quantity));
  if (count === current.quantity && description.trim() === current.description.trim()) return line;
  return replaceMaterial(line, materialText(count, description), count);
}

function replaceMaterial(line: ListLine, text: string, quantity?: string): ListLine {
  const edited = { ...line, text, done: false, previous: [...line.previous, line.text] };
  if (line.quantity !== undefined || line.previousQuantities) {
    edited.previousQuantities = [...(line.previousQuantities ?? line.previous.map(() => null)), line.quantity ?? null];
  }
  if (quantity === undefined) delete edited.quantity;
  else edited.quantity = quantity;
  return edited;
}

export function materialText(quantity: string, description: string): string {
  const count = Number(quantity);
  return Number.isSafeInteger(count) && count > 0 ? `${count} - ${description.trim()}` : description.trim();
}

/** Validate the entire pasted string. Removing separators can turn "1.5" into "15". */
export function validQuantityInput(value: string, kind: "list" | "board"): boolean {
  return kind === "list" ? /^\d{0,6}$/.test(value) : /^\d{1,5}$/.test(value) && Number(value) > 0;
}

export const FIELD_TOO_LONG = "This entry is too long. Shorten it to keep it in your backup.";

/** A null quantity denotes a note. Count the prefix that will be stored with a material. */
export function listEntryIssue(text: string, quantity: string | null): string | null {
  if (quantity !== null && !validQuantityInput(quantity, "list")) return "Use 0 to 999999 whole units.";
  const savedText = quantity === null ? text.trim() : materialText(quantity, text);
  return savedText.length > MAX_SAVED_FIELD_CHARS ? FIELD_TOO_LONG : null;
}

export function restoreLine(line: ListLine): ListLine {
  if (!line.previous.length) return line;
  const restored = { ...line, text: line.previous[line.previous.length - 1], previous: line.previous.slice(0, -1), done: false };
  const count = line.previousQuantities?.at(-1);
  if (count == null) delete restored.quantity;
  else restored.quantity = count;
  const history = line.previousQuantities?.slice(0, -1);
  if (history?.some(value => value !== null)) restored.previousQuantities = history;
  else delete restored.previousQuantities;
  return restored;
}

export function splitLines(text: string): string[] {
  return text.split(/[\r\n\u2028\u2029]+/).map((line) => line.trim()).filter(Boolean);
}

function validStoredQuantity(quantity: unknown, text: string) {
  return quantity === "0" ? !!text.trim() : typeof quantity === "string" && materialParts(text).quantity === quantity;
}

export function decodeLists(raw: string): MaterialLists {
  const data = JSON.parse(raw) as MaterialLists;
  if (!data || !Array.isArray(data.lists)) throw new Error("Invalid lists");
  const ids = new Set<string>();
  for (const list of data.lists) {
    if (!list || typeof list.id !== "string" || !list.id.trim() || ids.has(list.id) || typeof list.title !== "string" || typeof list.completed !== "boolean"
      || !Number.isFinite(list.createdAt) || !Array.isArray(list.lines)) throw new Error("Invalid list");
    ids.add(list.id);
    const lineIds = new Set<string>();
    for (const line of list.lines) {
      if (!line || typeof line.id !== "string" || !line.id.trim() || lineIds.has(line.id) || typeof line.text !== "string" || typeof line.done !== "boolean"
        || (line.kind !== undefined && line.kind !== "material" && line.kind !== "note")
        || !Array.isArray(line.previous) || line.previous.some((text) => typeof text !== "string")) throw new Error("Invalid line");
      if (line.kind === "note" && (line.quantity !== undefined || line.previousQuantities !== undefined)) throw new Error("Invalid note");
      if (line.quantity !== undefined && !validStoredQuantity(line.quantity, line.text)) throw new Error("Invalid quantity");
      if (line.previousQuantities !== undefined && (!Array.isArray(line.previousQuantities)
        || line.previousQuantities.length !== line.previous.length
        || line.previousQuantities.some((count, index) => count !== null && !validStoredQuantity(count, line.previous[index])))) {
        throw new Error("Invalid quantity history");
      }
      lineIds.add(line.id);
    }
  }
  return data;
}
