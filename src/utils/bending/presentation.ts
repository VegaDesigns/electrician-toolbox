import { Bend, Precision, Result, tapeText } from "./bending";

export type OtherBend = Exclude<Bend, "stub">;

export function tapePositions(r: Result, precision: Precision) {
  return r.tape.marks.map((mark, i) => tapeText(r.marks[i].at, mark.at, precision));
}

export interface GuideStep {
  label: string;
  instruction: string;
  finished: boolean;
  marks: number[];
  formed: number[];
  flip: boolean;
}

// Presentation only: measurement rules and complete instructions stay in calculate().
export function bendPresentation(bend: OtherBend, r: Result, p: Precision) {
  const all = r.tape.marks.map((_, i) => i);
  // A step has one source of truth for the drawing and the selected controls.
  const step = (
    label: string,
    instruction: string,
    marks: number[] = [],
    formed: number[] = [],
    flip = false,
  ): GuideStep => ({ label, instruction, marks, formed, flip, finished: formed.length === all.length });
  let steps: GuideStep[];
  switch (bend) {
    case "back":
      steps = [
        step("Start", r.steps[0]),
        step("Measure", r.steps[1], [0]),
        step("Star", r.steps[2], [0]),
        step("Bend", r.steps[3], [0], all),
        step("Check", "Check the outside back-to-back distance, both resting 90° angles and that the legs lie in the same plane.", [], all),
      ];
      break;
    case "saddle3":
      steps = [
        step("Locate", r.steps[0], [1]),
        step("Mark", r.steps[1], all),
        step("Center", r.steps[2], [1], [1]),
        step("Return 1", `Arrow on the near return mark, hook toward the center. Bend ${r.angle}° opposite the center bend in the same plane.`, [0], [1, 0]),
        step("Return 2", `Arrow on the far return mark, hook toward the center. Bend ${r.angle}° opposite the center bend in the same plane.`, [2], [1, 0, 2]),
        step("Check", "Check saddle height, parallel legs, and obstacle clearance after springback.", [], all),
      ];
      break;
    case "saddle4":
      steps = [
        step("Place", r.steps[0], [0]),
        step("Marks", r.steps[1], all),
        step("Bend 1", `Align the arrow at mark 1 and bend ${r.angle}° to start the first offset.`, [0], [0]),
        step("Bend 2", `Rotate the pipe 180° first. Align the arrow at mark 2 and bend ${r.angle}° until the first pair is parallel.`, [1], [0, 1]),
        step("Bend 3", `Align the arrow at mark 3 and bend ${r.angle}° back toward the original level.`, [2], [0, 1, 2]),
        step("Bend 4", `Rotate the pipe 180° first. Align the arrow at mark 4 and bend ${r.angle}° until the final leg is parallel.`, [3], all),
        step("Check", r.steps[3], [], all),
      ];
      break;
    default: {
      const base = bend === "rolling" ? 1 : 0;
      steps = [
        ...(bend === "rolling" ? [step("Measure", r.steps[0])] : []),
        step("Place", r.steps[base], [0]),
        step("Space", r.steps[base + 1], all),
        step("Bend 1", `Point the hook away from mark 2. Align the arrow at mark 1 and bend ${r.angle}°. Check the resting angle.`, [0], [0]),
        step("Flip", "Rotate the conduit 180° around its length. Keep the second bend in the same plane to avoid a dogleg.", [1], [0], true),
        step("Bend 2", `Arrow on the second mark. Bend ${r.angle}° in the opposite direction until both legs are parallel.`, [1], all, true),
        // Return the camera to the same orientation as the Finished tab.
        step("Check", r.steps[base + 3], [], all),
      ];
    }
  }
  const marking =
    bend === "back"
      ? "Measure from the outside back of the existing 90—not the pipe tip. Align the star with the new mark."
      : bend === "saddle3"
        ? `Bend the ${r.angle * 2}° center first using the matching notch. Use the arrow for both ${r.angle}° returns.`
        : bend === "saddle4"
          ? "Arrow on all four marks. The first pair goes up; the second pair returns to the original level."
          : "Place your first mark where the job needs it. Use the arrow for both bends, in opposite directions.";
  const finished =
    bend === "back"
      ? "Check the outside back-to-back distance and both resting 90° angles after springback."
      : bend === "saddle3" || bend === "saddle4"
        ? "Keep the bends in one plane. Check the height, parallel legs and clearance after springback."
        : bend === "rolling"
          ? `Check ${r.heightText} of rise and ${r.rollText} of sideways travel, with both legs parallel.`
          : `Check the ${r.heightText} offset and parallel legs after springback.`;
  const notice =
    bend === "back"
      ? "Star method · no deduction · not a cut length"
      : bend === "saddle4"
        ? "Inner-mark spacing is not clear obstacle width. Check shoe clearance."
        : bend === "box"
          ? "Check minimum shoe spacing; a box-offset tool may be needed."
          : bend === "saddle3"
            ? "Use the notch for your center angle; verify clearance and fit."
            : bend === "rolling"
              ? "Side view is in the bending plane. Mirror sideways travel to suit the job."
              : "Verify your shoe’s marks and the resting angles.";
  return {
    steps,
    marking,
    finished,
    notice,
    value: tapeText(r.value, r.tape.value, p),
    positions: tapePositions(r, p),
    closeMarks: r.gaps.some((gap) => gap < 4),
    summaryLabel:
      bend === "back"
        ? "Outside back to star mark"
        : bend === "saddle3"
          ? "Each side of the center mark"
          : bend === "saddle4"
            ? "Between marks 1–2 and 3–4"
            : "Between the two marks",
  };
}
