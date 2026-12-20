// Field methods are referenced in docs/bending-methods.md. All lengths are inches.
export const BENDS = [
  {
    id: "stub",
    title: "90° stub-up",
    hint: "Turn up from the end of a pipe",
    icon: "└",
  },
  {
    id: "offset",
    title: "Offset",
    hint: "Change elevation with two bends",
    icon: "⌁",
  },
  {
    id: "rolling",
    title: "Rolling offset",
    hint: "Move up and sideways together",
    icon: "↗",
  },
  {
    id: "saddle3",
    title: "3-point saddle",
    hint: "Bridge a narrow obstruction",
    icon: "⌃",
  },
  {
    id: "saddle4",
    title: "4-point saddle",
    hint: "Two offsets with a bridge between",
    icon: "⊓",
  },
  {
    id: "back",
    title: "Back-to-back 90s",
    hint: "Measure from an existing 90",
    icon: "∪",
  },
  {
    id: "box",
    title: "Box offset",
    hint: "A small change into a box",
    icon: "⌁",
  },
] as const;
export type Bend = (typeof BENDS)[number]["id"];
export const ANGLES = [10, 22.5, 30, 45, 60] as const;
export type Angle = (typeof ANGLES)[number];
export type Precision = 8 | 16 | 32;
export type Method = "field" | "geometry";
export type Field = "height" | "roll" | "bridge" | "span" | "location";
export type Draft = Record<Field, string> & { angle: Angle; center: 45 | 60 };
export const DEFAULT_DRAFT: Draft = {
  height: "6",
  roll: "8",
  bridge: "12",
  span: "24",
  location: "",
  angle: 30,
  center: 45,
};
export function initialDraft(bend: Bend): Draft {
  return {
    ...DEFAULT_DRAFT,
    height:
      bend === "stub"
        ? "10"
        : bend === "box"
          ? "1/2"
          : bend === "saddle3"
            ? "2"
            : "6",
    angle: bend === "box" ? 10 : 30,
  };
}
export function parseInches(raw: string): number | null {
  // A unit may only follow a complete measurement. Never turn 6″5 into 65.
  const value = raw.trim().replace(/[″"]$/, "").trim();
  if (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) {
    const n = Number(value);
    return n <= 12000 ? n : null;
  }
  const m = value.match(/^(?:(\d+)(?: +|-))?(\d+)\/(\d+)$/);
  if (!m) return null;
  const whole = Number(m[1] ?? 0), top = Number(m[2]), bottom = Number(m[3]);
  if (![whole, top, bottom].every(Number.isSafeInteger) || top <= 0 || top >= bottom) return null;
  const n = whole + top / bottom;
  return n <= 12000 ? n : null;
}
function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}
// Round halves away from zero. Allow for binary multiplication error (e.g.
// 5.3125 × 1.4) and subtraction of a shoe deduction of up to 48 inches.
export function tapeInches(n: number, precision: Precision): number {
  const ticks = Math.abs(n) * precision;
  const low = Math.floor(ticks);
  const tolerance = 4 * Number.EPSILON * Math.max(48 * precision, ticks);
  return Math.sign(n) * (ticks - low >= 0.5 - tolerance ? low + 1 : low) / precision;
}
export function inches(n: number, precision: Precision = 16): string {
  if (!Number.isFinite(n)) return "—";
  const units = Math.abs(tapeInches(n, precision)) * precision;
  const whole = Math.floor(units / precision),
    part = units % precision;
  const d = gcd(part, precision);
  return `${n < 0 ? "−" : ""}${whole || !part ? whole : ""}${whole && part ? " " : ""}${part ? `${part / d}/${precision / d}` : ""}″`;
}
const differs = (a: number, b: number) => Math.abs(a - b) > 4 * Number.EPSILON * Math.max(48, Math.abs(a), Math.abs(b));
export const isRounded = (n: number, precision: Precision) => differs(n, tapeInches(n, precision));
export function tapeText(raw: number, displayed: number, precision: Precision): string {
  return `${differs(raw, displayed) ? "≈ " : ""}${inches(displayed, precision)}`;
}

// Deductions are persisted as numbers. Restore an exact, editable value even
// when the current tape setting is coarser than the shoe's take-up.
export function formatDeduction(n: number): string {
  if (Number.isInteger(n * 32)) return inches(n, 32).slice(0, -1);
  const text = String(n);
  if (text.includes("e-")) {
    const [digits, exponent] = text.split("e-");
    return "0." + "0".repeat(Number(exponent) - 1) + digits.replace(".", "");
  }
  if (text.length > 12) {
    const whole = Math.floor(n);
    for (let denominator = 2; denominator <= 999; denominator++) {
      const numerator = Math.round((n - whole) * denominator);
      if (whole + numerator / denominator === n)
        return `${whole ? whole + " " : ""}${numerator}/${denominator}`;
    }
  }
  return text;
}

// Tape precision governs the output. Never make two different entered values
// look identical just because they would round to the same tape mark.
export function inputInches(raw: string, precision: Precision): string {
  const value = parseInches(raw);
  if (value === null) return "—";
  if (Number.isInteger(value * precision)) return inches(value, precision);
  return `${raw.replace(/[″"]/g, "").trim()}″`;
}
const multiplier: Record<Angle, number> = {
  10: 6,
  22.5: 2.6,
  30: 2,
  45: 1.4,
  60: 1.2,
};
const shrinkFactor: Record<Angle, number> = {
  10: 1 / 16,
  22.5: 3 / 16,
  30: 1 / 4,
  45: 3 / 8,
  60: 1 / 2,
};
export interface Mark {
  label: string;
  at: number;
  angle: number;
  align: string;
}
export interface TapeLayout {
  marks: Mark[];
  value: number;
  gaps: number[];
  shrink?: number;
}
export interface Result {
  // Keep raw geometry separate from the working tape layout.
  tape: TapeLayout;
  heightText: string;
  deductionText: string;
  rollText: string;
  bridgeText: string;
  value: number;
  label: string;
  marks: Mark[];
  gaps: number[];
  steps: string[];
  warnings: string[];
  height: number;
  angle: number;
  bridge: number;
  roll: number;
  span: number;
  deduction: number;
  origin: string;
  shrink?: number;
  factor?: number;
  rollAngle?: number;
  relative: boolean;
  method: string;
}
export type Calculation =
  { result: Result; error?: never } | { error: string; result?: never };

// Round each independently measured quantity once. Reuse each tape gap on
// both sides of a saddle. Sums of binary tape fractions are exact here.
function completeLayout(r: Omit<Result, "tape">, precision: Precision, centerOnTape?: number): Calculation {
  const q = (n: number) => tapeInches(n, precision);
  const gaps = r.gaps.map(q);
  const shrink = r.shrink === undefined ? undefined : q(r.shrink);
  let at = centerOnTape === undefined ? q(r.marks[0].at) : centerOnTape - gaps[0];
  const marks = r.marks.map((mark, i) => {
    if (i > 0) at += gaps[i - 1];
    return { ...mark, at };
  });
  return { result: { ...r, tape: { marks, gaps, value: q(r.value), shrink } } };
}

export function calculate(
  bend: Bend,
  draft: Draft,
  deduction: number,
  method: Method,
  precision: Precision,
): Calculation {
  const f = (n: number) => inches(n, precision);
  const height = parseInches(draft.height),
    roll = parseInches(draft.roll),
    bridge = parseInches(draft.bridge),
    span = parseInches(draft.span);
  if (
    !(ANGLES as readonly number[]).includes(draft.angle) ||
    ![45, 60].includes(draft.center)
  )
    return { error: "Choose a supported bend angle." };
  if (bend !== "back" && (height === null || height <= 0))
    return { error: "Enter a height greater than zero, in inches." };
  const placement = bend === "stub" || bend === "back" ? "" : draft.location.trim();
  const location = placement ? parseInches(placement) : null;
  if (placement && location === null)
    return {
      error: "Check the mark location. Use inches, such as 24 or 24 1/2.",
    };
  const r: Omit<Result, "tape"> = {
    heightText: inputInches(draft.height, precision),
    deductionText: inputInches(formatDeduction(deduction), precision),
    rollText: inputInches(draft.roll, precision),
    bridgeText: inputInches(draft.bridge, precision),
    value: 0,
    label: "Distance between marks",
    marks: [],
    gaps: [],
    steps: [],
    warnings: [],
    height: height ?? 0,
    angle: draft.angle,
    bridge: bridge ?? 0,
    roll: roll ?? 0,
    span: span ?? 0,
    deduction,
    origin:
      location === null
        ? "First mark · place where needed"
        : "From starting end",
    relative: location === null,
    method: "Field method",
  };
  if (bend === "stub") {
    if (!Number.isFinite(deduction) || deduction <= 0 || deduction > 48)
      return {
        error:
          "Set a valid deduction from your bender (greater than zero, up to 48″).",
      };
    if (r.height <= deduction)
      return {
        error: `Height must exceed the ${r.deductionText} deduction. Check the bender's minimum stub length.`,
      };
    r.value = r.height - deduction;
    r.label = "Mark from the end";
    r.angle = 90;
    r.relative = false;
    r.origin = "Starting end";
    r.marks = [{ label: "Bend mark", at: r.value, angle: 90, align: "Arrow" }];
    r.steps = [
      `Measure ${r.heightText} from the end you want to turn up.`,
      `Come back ${r.deductionText} toward that end. Your bend mark is ${tapeText(r.value, tapeInches(r.value, precision), precision)} from the end.`,
      "Align the arrow with the bend mark; face the hook toward the short end.",
      "Bend and check for a resting 90° after springback. Verify finished height to the outside back of the pipe.",
    ];
    return completeLayout(r, precision);
  }
  if (bend === "back") {
    if (span === null || span <= 0)
      return { error: "Enter the outside back-to-back distance in inches." };
    r.value = span;
    r.label = "Measure from the first 90's back";
    r.angle = 90;
    r.relative = false;
    r.origin = "Back of existing 90 · not pipe tip";
    r.marks = [{ label: "Second 90", at: span, angle: 90, align: "Star" }];
    r.steps = [
      "Make and verify the first 90° before taking this measurement.",
      `Measure ${f(span)} along the straight leg from the outside back of that first 90. Mark that location.`,
      "Align the bender's star with this mark, with the hook toward the free end away from the first bend.",
      "Make the second 90° in the same plane. Check the outside back-to-back distance; trim free legs separately if needed.",
    ];
    r.warnings.push(
      "No deduction is applied with this star method. Confirm the shoe fits between bends; this is not a cut-length calculation.",
    );
    return completeLayout(r, precision);
  }
  if (bend === "saddle3") {
    const center = draft.center,
      factor = center === 45 ? 2.5 : 2;
    const gap = r.height * factor,
      correction = r.height * (center === 45 ? 3 / 16 : 1 / 4);
    const middle = location === null ? gap : location + correction;
    const centerOnTape = location === null ? tapeInches(gap, precision)
      : tapeInches(location, precision) + tapeInches(correction, precision);
    if (middle < gap)
      return {
        error:
          "The near return mark would fall before the pipe end. Move the saddle farther from the end.",
      };
    r.value = gap;
    r.label = "Each side of the center mark";
    r.angle = center / 2;
    r.factor = factor;
    r.shrink = correction;
    r.origin =
      location === null
        ? "Center mark · place where needed"
        : "From starting end · center correction included";
    r.marks = [
      {
        label: "Near return",
        at: middle - gap,
        angle: center / 2,
        align: "Arrow",
      },
      {
        label: "Center · bend first",
        at: middle,
        angle: center,
        align: `${center}° center notch`,
      },
      {
        label: "Far return",
        at: middle + gap,
        angle: center / 2,
        align: "Arrow",
      },
    ];
    r.gaps = [gap, gap];
    r.method = "Klein saddle field method";
    r.steps = [
      location === null
        ? "Choose the saddle center location. To use a measured distance, select Add obstacle center."
        : `Add the ${f(correction)} center-location correction to ${f(location)}: center mark ${f(centerOnTape)}.`,
      `Place a return mark ${f(gap)} on each side of the center mark.`,
      `Use the bender's matching ${center}° center notch at the center mark; bend the center first to ${center}°.`,
      `Use the arrow for both ${center / 2}° returns with the hook toward the center bend. Bend opposite the center in the same plane.`,
    ];
    r.warnings.push(
      "Use the matching saddle center notch, not the arrow for the middle bend. Height and spacing are field estimates; allow clearance and verify the fit.",
    );
    return completeLayout(r, precision, centerOnTape);
  }
  if (bend === "rolling" && (roll === null || roll <= 0))
    return { error: "Enter a sideways travel greater than zero." };
  if (bend === "saddle4" && (bridge === null || bridge <= 0))
    return { error: "Enter the spacing between the two inner marks." };
  const trueHeight =
    bend === "rolling" ? Math.hypot(r.height, r.roll) : r.height;
  const factor =
    method === "field"
      ? multiplier[draft.angle]
      : 1 / Math.sin((draft.angle * Math.PI) / 180);
  const gap = trueHeight * factor;
  r.value = gap;
  r.factor = factor;
  r.method =
    method === "field"
      ? "Rounded hand-bender multiplier"
      : "Ideal centerline geometry";
  r.shrink =
    trueHeight *
    (method === "field"
      ? shrinkFactor[draft.angle]
      : Math.tan((draft.angle * Math.PI) / 360));
  const base = location ?? 0;
  r.marks = [
    { label: "Mark 1", at: base, angle: draft.angle, align: "Arrow" },
    { label: "Mark 2", at: base + gap, angle: draft.angle, align: "Arrow" },
  ];
  r.gaps = [gap];
  r.steps = [
    location === null
      ? "Choose the first mark's location to suit the job. No end distance is assumed."
      : `Place the first mark ${f(base)} from your starting end.`,
    `Place the second mark ${f(gap)} from the first.`,
    `Align the arrow on mark 1 with the hook facing away from mark 2. Rotate the pipe 180° between the two ${draft.angle}° bends.`,
    "Check that the legs are parallel and the offset fits after springback.",
  ];
  if (bend === "rolling") {
    r.rollAngle = (Math.atan2(r.roll, r.height) * 180) / Math.PI;
    r.steps.unshift(
      `Combine rise and sideways travel: true offset ${f(trueHeight)}. Work in a plane ${r.rollAngle.toFixed(1)}° from vertical toward the sideways travel.`,
    );
    r.warnings.push(
      "Side view is in the bending plane. Mirror sideways travel to suit the job.",
    );
  }
  if (bend === "saddle4") {
    r.marks.push(
      {
        label: "Mark 3",
        at: base + gap + r.bridge,
        angle: draft.angle,
        align: "Arrow",
      },
      {
        label: "Mark 4",
        at: base + 2 * gap + r.bridge,
        angle: draft.angle,
        align: "Arrow",
      },
    );
    r.gaps = [gap, r.bridge, gap];
    r.label = "Spacing for each offset pair";
    r.steps = [
      r.steps[0],
      `Marks 1–2: ${f(gap)}. Marks 2–3: your ${f(r.bridge)} bridge-mark spacing. Marks 3–4: ${f(gap)}.`,
      `Make two ${draft.angle}° offsets. Rotate the pipe 180° before bending marks 2 and 4. The bends go up, level, down, then level.`,
      "Keep all four bends in one plane and check clearance before final installation.",
    ];
    r.warnings.push(
      "Bridge spacing means distance between inner layout marks, NOT guaranteed clear obstacle width. Shoe radius consumes clearance. Include extra room and check fit.",
    );
    r.shrink *= 2;
  }
  if (bend === "box")
    r.warnings.push(
      "Small offsets may not fit a standard shoe. Check minimum spacing and use a suitable box-offset tool if required.",
    );
  if (gap < 4)
    r.warnings.push(
      "Close bend marks: check that the bender can seat without overlapping the previous bend.",
    );
  return completeLayout(r, precision);
}
