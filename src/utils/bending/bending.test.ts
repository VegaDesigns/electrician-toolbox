import assert from "node:assert/strict";
import test from "node:test";
import {
  ANGLES,
  BENDS,
  Bend,
  calculate,
  formatDeduction,
  inches,
  initialDraft,
  parseInches,
  tapeInches,
  tapeText,
} from "./bending";
import { fitForDraft, reviewFit } from "./feasibility";
const calc = (bend: Bend, patch = {}) =>
  calculate(bend, { ...initialDraft(bend), ...patch }, 6, "field", 16);
test("stub: measure ten, deduct six, arrow at four", () => {
  const r = calc("stub").result!;
  assert.equal(r.value, 4);
  assert.equal(r.marks[0].align, "Arrow");
});
test("offset spacing uses fractions, without an assumed first end distance", () => {
  const r = calc("offset").result!;
  assert.equal(r.value, 12);
  assert.equal(r.relative, true);
  assert.equal(
    calc("offset", { height: "3", angle: 22.5 }).result!.value,
    7.800000000000001,
  );
  assert.equal(inches(7.8), "7 13/16″");
});
test("absolute marks preserve user's first mark, no silent shrink", () => {
  assert.deepEqual(
    calc("offset", { location: "20" }).result!.marks.map((m) => m.at),
    [20, 32],
  );
});
test("saddle uses separate 2.5 multiplier and center correction", () => {
  const r = calc("saddle3", { location: "20" }).result!;
  assert.equal(r.value, 5);
  assert.deepEqual(
    r.marks.map((m) => m.at),
    [15.375, 20.375, 25.375],
  );
  assert.equal(r.marks[1].align, "45° center notch");
});
test("rolling uses combined rise and sideways travel", () => {
  const r = calc("rolling").result!;
  assert.equal(r.value, 20);
  assert.ok(Math.abs(r.rollAngle! - 53.1301) < 0.001);
});
test("four point: two offset pairs with explicit inner mark spacing", () => {
  assert.deepEqual(
    calc("saddle4").result!.marks.map((m) => m.at),
    [0, 12, 24, 36],
  );
});
test("back to back uses star and no deduction", () => {
  const r = calc("back").result!;
  assert.equal(r.value, 24);
  assert.equal(r.marks[0].align, "Star");
});
test("all supported bend defaults produce finite results", () => {
  for (const b of BENDS) {
    assert.ok(Number.isFinite(calc(b.id).result?.value));
  }
});
test("invalid and physically negative layouts do not produce marks", () => {
  for (const height of ["", "-2", "0", "oops", "1/0"]) {
    assert.ok(calc("offset", { height }).error);
  }
  assert.ok(calc("stub", { height: "5" }).error);
  assert.ok(calc("saddle3", { location: "1" }).error);
});
test("parser and tape fractions carry and reduce", () => {
  assert.equal(parseInches("6 1/2"), 6.5);
  assert.equal(parseInches("6-1/2″"), 6.5);
  assert.equal(inches(11.999), "12″");
  assert.equal(inches(0.5), "1/2″");
  assert.equal(inches(1 / 32, 32), "1/32″");
  assert.equal(parseInches("12001"), null);
});

test("only a trailing inch mark is accepted and hidden locations do not poison a stub or star", () => {
  for (const bad of ['6"5', "6″5", "6″″", "6--1/2", "1/0", "2 2/2", "6 0/8", "3/2"]) {
    assert.equal(parseInches(bad), null, bad);
  }
  for (const good of ['6-1/2"', "6 1/2″", "6.5 ″", "6.5"]) assert.equal(parseInches(good), 6.5);
  assert.equal(calc("stub", { location: "n/a" }).result?.value, 4);
  assert.equal(calc("back", { location: "n/a" }).result?.value, 24);
  assert.ok(calc("offset", { location: "n/a" }).error);
});

test("a stub preserves both inputs when the tape is coarser than the shoe", () => {
  const r = calculate("stub", initialDraft("stub"), 6 + 1/32, "field", 16).result!;
  assert.equal(r.heightText, "10″");
  assert.equal(r.deductionText, "6 1/32″");
  assert.equal(r.value, 3.96875);
  assert.equal(r.tape.value, 4);
  assert.match(r.steps[1], /6 1\/32″.*≈ 4″/);
  for (const n of [6.1, 6 + 1/3, 7 + 1/999, 1/32, 1e-7, 48]) {
    assert.equal(parseInches(formatDeduction(n)), n);
  }
});

test("field spacing uses half-up tape ticks even when a multiplier falls just below a tie", () => {
  const result = calculate("offset", { ...initialDraft("offset"), angle: 45, height: "5.3125", location: "20" }, 6, "field", 8).result!;
  assert.equal(result.tape.value, 7.5);
  assert.deepEqual(result.tape.marks.map(m => m.at), [20, 27.5]);
  assert.match(result.steps[1], /7 1\/2″/);
  // Compare every supported multiplier against exact integer tenths, including true near-misses.
  const tenths = [60, 26, 20, 14, 12];
  for (const p of [8, 16, 32] as const) for (const [i, angle] of ANGLES.entries()) {
    for (let tick = 1; tick <= 24 * 32; tick++) {
      const raw = calc("offset", { height: String(tick/32), angle }).result!.value;
      const expected = Math.floor((tick * tenths[i] * p + 160) / 320) / p;
      assert.equal(tapeInches(raw, p), expected);
    }
  }
  assert.equal(tapeInches(7.4375 - 1e-10, 8), 7.375);
});

test("saddle layout keeps both pairs equal and locates every mark from the same rounded dimensions", () => {
  const four = calc("saddle4", { angle: 45, location: "20" }).result!;
  assert.deepEqual(four.tape.marks.map(m => m.at), [20, 28.375, 40.375, 48.75]);
  assert.deepEqual(four.tape.gaps, [8.375, 12, 8.375]);
  assert.equal(tapeText(four.marks[3].at, four.tape.marks[3].at, 16), "≈ 48 3/4″");
  assert.ok(reviewFit("saddle4", four, 1, 16).issues.some(i => i.title === "Rounding adds up"));
  const coarse = calculate("saddle4", {
    ...initialDraft("saddle4"), height: "5 1/16", angle: 45, bridge: "6 1/16", location: "20 1/16",
  }, 6, "field", 8).result!;
  assert.deepEqual(coarse.tape.marks.map(m => m.at), [20.125, 27.25, 33.375, 40.5]);
  assert.match(coarse.steps[0], /20 1\/8″/);
  assert.match(coarse.steps[1], /7 1\/8″.*6 1\/8″.*7 1\/8″/);
  assert.match(coarse.steps[2], /Rotate the pipe 180° before bending marks 2 and 4/);
  const three = calc("saddle3", { height: "2 1/16", location: "24" }).result!;
  assert.deepEqual(three.tape.marks.map(m => m.at), [19.1875, 24.375, 29.5625]);
  assert.equal(three.tape.shrink, 0.375);
  assert.match(three.steps[0], /3\/8″.*24″.*24 3\/8″/);
});

test("the tape spacing equals adjacent mark differences for both methods at every precision", () => {
  for (const id of ["offset", "rolling", "box", "saddle3", "saddle4"] as const) {
    for (const method of ["field", "geometry"] as const) for (const p of [8, 16, 32] as const) {
      for (const angle of ANGLES) for (const location of ["", "43 1/32"]) {
        const d = { ...initialDraft(id), angle, location, height: "5.3125", bridge: "9.03", roll: "1 7/32" };
        const { tape } = calculate(id, d, 6, method, p).result!;
        for (const [i, gap] of tape.gaps.entries()) {
          assert.equal(tape.marks[i + 1].at - tape.marks[i].at, gap);
          assert.ok(Number.isInteger(gap * p));
        }
      }
    }
  }
});

test("a vanishing positive position, height, or deduction is withheld without reprinting a zero mark", () => {
  for (const [bend, patch, deduction] of [
    ["offset", { location: "0.01" }, 6],
    ["saddle3", { height: "4 3/4", location: "11" }, 6],
    ["offset", { height: "0.01", angle: 10 }, 6],
    ["stub", {}, 0.01],
  ] as const) {
    const r = calculate(bend, { ...initialDraft(bend), ...patch }, deduction, "field", 16).result!;
    const review = reviewFit(bend, r, 1, 16);
    assert.ok(review.issues.some(issue => issue.blocksLayout));
    for (const issue of review.issues) assert.doesNotMatch(issue.message, /0″/);
  }
  const relative = calc("saddle3").result!;
  assert.equal(relative.tape.marks[0].at, 0);
  assert.ok(!reviewFit("saddle3", relative, 1, 16).issues.some(issue => issue.blocksLayout));
});

test("the outside-back check includes one full EMT diameter in addition to two centerline radii", () => {
  for (const [size, minimum] of [9.081, 11.172, 14.163, 20.76].entries()) {
    const tight = calc("back", { span: String(minimum - 0.1) }).result!;
    const ok = calc("back", { span: String(minimum + 0.1) }).result!;
    assert.ok(reviewFit("back", tight, size, 16).issues.some(i => i.title === "Tight back-to-back bends"));
    assert.equal(reviewFit("back", ok, size, 16).issues.length, 0);
  }
  const example = calc("back", { span: "10.5" }).result!;
  assert.match(reviewFit("back", example, 1, 16).issues[0].message, /11\.172″/);
});

test("a tight fit warning distinguishes two dimensions that share a tape division", () => {
  const d = { ...initialDraft("offset"), height: "0.1", angle: 10 as const };
  const r = calculate("offset", d, 6, "field", 8).result!;
  const fit = reviewFit("offset", r, 1, 8);
  assert.match(fit.issues[0].message, /0\.1″ height is below the ≈ 0\.156″/);
});

test("a smaller angle is never promoted as a fix for a fixed limiting bridge", () => {
  for (const angle of ANGLES) {
    const d = { ...initialDraft("saddle4"), angle, bridge: "1/2" };
    const r = calculate("saddle4", d, 6, "field", 16).result!;
    const review = fitForDraft("saddle4", r, d, 1, 6, "field", 16);
    assert.equal(review.suggestedAngle, undefined);
    assert.match(review.issues[0].message, /inner marks/);
  }
});
