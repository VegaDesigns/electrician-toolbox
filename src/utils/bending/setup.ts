import { ANGLES, BENDS, initialDraft, parseInches, type Bend, type Draft, type Method, type Precision } from "./bending";

export type BenderSettings = {
  size: number;
  deduction: number;
  precision: Precision;
  method: Method;
  // The current size always uses deduction so a v1 setup has one authoritative value.
  deductionsBySize?: Partial<Record<number, number>>;
};
export type BenderSetup = { settings: BenderSettings; bend: Bend; drafts: Record<Bend, Draft> };

// The saved selection may still be a Pro bend while Free displays the stub.
// Compare with the visible target as well as the exact setup the editor opened.
export function isCurrentBenderEdit(
  edit: { bend: Bend; setup: BenderSetup }, visible: Bend | null, current: BenderSetup,
) {
  return visible === edit.bend && current === edit.setup;
}
export const BENDER_SIZES = [
  { name: "½″", deduct: 5 }, { name: "¾″", deduct: 6 },
  { name: "1″", deduct: 8 }, { name: "1¼″", deduct: 11 },
];

export function defaultBenderSetup(): BenderSetup {
  return { settings: { size: 1, deduction: 6, precision: 16, method: "field" }, bend: "stub",
    drafts: Object.fromEntries(BENDS.map(b => [b.id, initialDraft(b.id)])) as Record<Bend, Draft> };
}

function validSize(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < BENDER_SIZES.length;
}
function validDeduction(value: unknown): value is number {
  return typeof value === "number" && value > 0 && value <= 48;
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function check(condition: unknown): asserts condition {
  if (!condition) throw new Error("Unreadable bender setup");
}

/** Save the departing shoe before selecting a previously used size, even for old v1 records. */
export function updateBenderSettings(
  current: BenderSettings,
  change: Partial<Omit<BenderSettings, "deductionsBySize">>,
): BenderSettings {
  const size = change.size ?? current.size;
  check(validSize(size));
  const next = { ...current, ...change, size };
  if (size !== current.size) {
    const saved = { ...current.deductionsBySize, [current.size]: current.deduction };
    next.deduction = change.deduction ?? saved[size] ?? BENDER_SIZES[size].deduct;
    delete saved[size];
    next.deductionsBySize = saved;
  }
  check(validDeduction(next.deduction));
  return next;
}

function readDraft(id: Bend, value: unknown): Draft {
  check(record(value));
  const draft = initialDraft(id);
  // Older records can omit irrelevant dimensions. Never invent a dimension the bend uses.
  const required = new Set([id === "back" ? "span" : "height"]);
  if (id === "rolling") required.add("roll");
  if (id === "saddle4") required.add("bridge");
  for (const field of ["height", "roll", "bridge", "span", "location"] as const) {
    const raw = value[field];
    if (raw === undefined && !required.has(field)) continue;
    check(typeof raw === "string" && raw.length < 40);
    if (field !== "location" || raw !== "") {
      const n = parseInches(raw);
      check(n !== null && (field === "location" || n > 0));
    }
    draft[field] = raw;
  }
  if (value.angle !== undefined || !["stub", "back", "saddle3"].includes(id)) {
    const angle = ANGLES.find(a => a === value.angle);
    check(angle !== undefined);
    draft.angle = angle;
  }
  if (value.center !== undefined || id === "saddle3") {
    check(value.center === 45 || value.center === 60);
    draft.center = value.center;
  }
  return draft;
}

function readSetupFields(data: unknown) {
  check(record(data) && record(data.settings) && record(data.drafts));
  const { size, deduction, precision, method, deductionsBySize } = data.settings;
  check(validSize(size));
  check(precision === 8 || precision === 16 || precision === 32);
  check(method === "field" || method === "geometry");
  const settings: Omit<BenderSettings, "deduction"> = { size, precision, method };
  if (deductionsBySize !== undefined) {
    check(record(deductionsBySize));
    const saved: BenderSettings["deductionsBySize"] = {};
    for (const [key, n] of Object.entries(deductionsBySize)) {
      const index = Number(key);
      check(String(index) === key && validSize(index) && index !== size && validDeduction(n));
      saved[index] = n;
    }
    settings.deductionsBySize = saved;
  }
  const choice = BENDS.find(b => b.id === data.bend);
  check(choice && Object.hasOwn(data.drafts, choice.id));
  // A v1 record may contain only the selected draft. Preserve the exact stored record
  // during backup and initialize only unvisited modes in memory.
  const { drafts } = defaultBenderSetup();
  for (const { id } of BENDS) {
    if (Object.hasOwn(data.drafts, id)) drafts[id] = readDraft(id, data.drafts[id]);
  }
  return { settings, deduction, bend: choice.id, drafts };
}

/** Local reads, export and import must agree on every saved measurement and setting. */
export function parseBenderSetup(data: unknown): BenderSetup {
  const { settings, deduction, bend, drafts } = readSetupFields(data);
  check(validDeduction(deduction));
  return { settings: { ...settings, deduction }, bend, drafts };
}

export function decodeBenderSetup(raw: string): BenderSetup {
  const data: unknown = JSON.parse(raw);
  // Some old local records include a placeholder for the never-used location
  // on these two bends. Ignore it in memory. The import validator stays strict.
  if (record(data) && record(data.drafts)) {
    for (const id of ["stub", "back"]) {
      const draft = data.drafts[id];
      if (record(draft) && typeof draft.location === "string" && draft.location.length < 40 &&
        draft.location && parseInches(draft.location) === null) {
        delete draft.location;
      }
    }
  }
  return parseBenderSetup(data);
}

/** Only offer re-entry when every field except the active deduction verifies.
 * Preserve the original set of drafts and user input strings, including old partial saves. */
export function prepareDeductionRepair(raw: string) {
  const data: unknown = JSON.parse(raw);
  check(record(data) && record(data.settings));
  const originalSettings = data.settings;
  const { settings, deduction } = readSetupFields(data);
  if (validDeduction(deduction)) return null;
  return {
    size: settings.size,
    encode(n: number) {
      const repaired = { ...data, settings: { ...originalSettings, deduction: n } };
      parseBenderSetup(repaired);
      return JSON.stringify(repaired);
    },
  };
}
