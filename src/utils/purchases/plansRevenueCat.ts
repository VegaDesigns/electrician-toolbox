import type { ProPlansResult } from "./plans";

// Browser/static previews cannot query Apple's native products or configure a simulated customer.
export async function loadProPlans(): Promise<ProPlansResult> {
  return { status: "preview", reason: "unsupported-platform" };
}
