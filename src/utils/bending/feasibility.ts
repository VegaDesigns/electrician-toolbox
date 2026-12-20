import { ANGLES, Angle, Bend, Draft, Method, Precision, Result, calculate, inches, isRounded, tapeInches, tapeText } from "./bending";

// Screening examples, not the user's identified shoe. Greenlee Site-Rite manual,
// 52034125 REV 02, p.4: 840A, 841A, 842A, 843F. See docs/bending-methods.md.
export const REFERENCE_RADII = [4.1875, 5.125, 6.5, 9.625] as const;
// Nominal steel EMT outside diameters. Wheatland Tube, Steel EMT, p. 2,
// https://www.wheatland.com/wp-content/uploads/2017/12/EMT-Flyer.pdf
export const EMT_OUTSIDE_DIAMETERS = [0.706, 0.922, 1.163, 1.510] as const;
export type FitIssue = { title: string; message: string; blocksLayout: boolean };
export type FitReview = { issues: FitIssue[]; suggestedAngle?: Angle; referenceRadius: number };
export function minimumOffsetHeight(radius: number, angle: number) {
  return 2 * radius * (1 - Math.cos(angle * Math.PI / 180));
}

// Two measurements can fall on the same tape tick and still differ enough
// to trigger a fit warning. Use decimals in that comparison only.
function comparisonText(height: number, minimum: number, precision: Precision) {
  if (tapeInches(height, precision) !== tapeInches(minimum, precision))
    return (n: number) => tapeText(n, tapeInches(n, precision), precision);
  const places = Math.max(3, 1 - Math.floor(Math.log10(minimum - height)));
  return (n: number) => {
    const value = Number(n.toFixed(places));
    return `${value === n ? "" : "≈ "}${value}″`;
  };
}

export function reviewFit(bend: Bend, r: Result, size: number, precision: Precision): FitReview {
  const radius = REFERENCE_RADII[size] ?? REFERENCE_RADII[1];
  const f = (n: number) => `${isRounded(n, precision) ? "≈ " : ""}${inches(n, precision)}`;
  const issues: FitIssue[] = [];
  const add = (title: string, message: string, blocksLayout = false) => issues.push({ title, message, blocksLayout });
  const q = (n: number) => tapeInches(n, precision);
  const height = bend === "rolling" ? Math.hypot(r.height, r.roll) : r.height;
  const { tape } = r;
  // Protect the geometric positions AND the repeated-gap tape plan. A zero
  // origin is ordinary in a relative layout; losing a positive tip mark is not.
  const collapsed = r.marks.some((m, i) => {
    const at = tape.marks[i].at;
    if (i > 0) return at <= tape.marks[i - 1].at || q(m.at) <= q(r.marks[i - 1].at);
    return !r.relative && (at < 0 || (m.at > 0 && (q(m.at) === 0 || at === 0)));
  });
  if (tape.value === 0 || tape.gaps.includes(0) || collapsed) {
    add("Marks are too close to display", "At this precision, the layout rounds to zero or puts two marks at the same location. Use finer precision or increase the dimensions.", true);
    // A secondary caution must not put a hidden mark or a rounded zero back on screen.
    add("Check tool clearance", "The dimensions still need a clearance check. Confirm the limits of the actual bender before using any revised layout.");
    return { issues, referenceRadius: radius };
  }
  if ((bend !== "back" && q(height) === 0) || (bend === "stub" && q(r.deduction) === 0)) {
    add("Measurement below tape precision", "A measurement rounds to zero. Choose finer precision or increase the dimension.", true);
    return { issues, referenceRadius: radius };
  }
  if (bend === "stub") {
    if (r.value < 1) add("Check the minimum stub", `The mark is only ${f(r.value)} from the tip. A positive mark does not guarantee the hook can grip it. Check your shoe’s minimum stub length.`);
  } else if (bend === "back") {
    // The outside backs extend half an OD beyond each centerline.
    const diameter = EMT_OUTSIDE_DIAMETERS[size] ?? EMT_OUTSIDE_DIAMETERS[1];
    const minimum = Number((2 * radius + diameter).toFixed(3));
    const span = Math.min(r.span, tape.value);
    if (span < minimum) add("Tight back-to-back bends", `The ${span}″ outside span is below ${minimum}″ for two reference bend radii plus the tube diameter. Check your shoe and clearance before the second 90°.`);
  } else {
    const minimum = minimumOffsetHeight(radius, r.angle);
    if (height < minimum - 1e-8) {
      const compare = comparisonText(height, minimum, precision);
      add("Likely too tight for the bender", `At ${r.angle}°, this ${compare(height)} height is below the ${compare(minimum)} ideal minimum for the reference shoe. The calculated ${f(r.value)} mark spacing does not prove it can be bent. ${bend === "saddle3" ? "Increase the height or use a suitable tool." : "Try a smaller angle or a suitable offset tool."}`);
    } else if (bend === "saddle4" && r.bridge < 4 && tape.gaps[1] <= tape.gaps[0]) {
      add("Check room for the bender", `The inner marks are ${f(r.bridge)} apart. Increase the spacing between marks 2 and 3 or check clearance with the actual shoe.`);
    } else if (r.gaps.some(gap => gap < 4)) {
      add("Check room for the bender", `The closest marks are ${f(Math.min(...r.gaps))} apart. Check that the shoe can seat without hitting a previous bend.${bend === "box" ? " A box-offset tool may be needed." : ""}`);
    }
    if (!r.relative && Math.min(r.marks[0].at, tape.marks[0].at) < 1) {
      add("First mark is close to the tip", `The first mark is ${tapeText(r.marks[0].at, tape.marks[0].at, precision)} from the tip. Verify hook engagement or move the layout farther along the pipe.`);
    }
    if (!r.relative && r.marks.some((m, i) => Math.abs(m.at - tape.marks[i].at) > 0.5 / precision + 1e-9)) {
      add("Rounding adds up", "Rounding shifts a mark by more than half a tape increment. Check the layout or use finer precision if available.");
    }
  }
  return { issues, referenceRadius: radius };
}

export function fitForDraft(bend: Bend, r: Result, draft: Draft, size: number, deduction: number, method: Method, precision: Precision): FitReview {
  const review = reviewFit(bend, r, size, precision);
  if (!["offset", "rolling", "box", "saddle4"].includes(bend) || !review.issues.some(i => i.blocksLayout || i.title === "Likely too tight for the bender" || i.title === "Check room for the bender")) return review;
  // A smaller angle cannot lengthen a fixed inner bridge. Only suggest a
  // change if it improves the closest tape spacing and passes both screens.
  const closest = Math.min(...r.tape.gaps);
  const candidate = [...ANGLES].reverse().find(angle => {
    if (angle >= draft.angle) return false;
    const result = calculate(bend, { ...draft, angle }, deduction, method, precision).result;
    if (!result || Math.min(...result.tape.gaps) <= closest) return false;
    const height = bend === "rolling" ? Math.hypot(result.height, result.roll) : result.height;
    return height >= minimumOffsetHeight(review.referenceRadius, angle) &&
      !reviewFit(bend, result, size, precision).issues.some(i => i.blocksLayout);
  });
  return { ...review, suggestedAngle: candidate };
}
