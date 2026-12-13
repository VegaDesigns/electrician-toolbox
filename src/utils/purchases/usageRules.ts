import type { PurchaseAccessState } from "./access";

export const FREE_USAGE_LIMITS = Object.freeze({ "workpad-pin": 3, "active-list": 1 } as const);
export type UsageResource = keyof typeof FREE_USAGE_LIMITS;
type Ownership = PurchaseAccessState["ownership"];

export type UsageRequest = Readonly<{ resource: UsageResource; ownership: Ownership }> & (
  | Readonly<{ intent: "existing-work" }>
  | Readonly<{ intent: "increase-usage"; currentCount: number }>
);
export type UsageDecision = "allowed" | "pro-required" | "verification-required" | "invalid-input";

/**
 * Shared usage rules. Ownership comes from the caller, separate from stored work.
 *
 * Callers must count unique current pins, or lists with completed === false, immediately before
 * increasing usage. A new pin, a new active list or reopening a completed list increases usage.
 * Keeping an already pinned/active item and reading, editing, exporting, unpinning, completing,
 * deleting or recovering existing work do not increase usage and must not require an upgrade.
 * Backup/Undo recovery must preserve existing work, including records above the Free allowance.
 *
 * Ownership must come from a separate trusted access source; an "allowed" decision neither
 * verifies Pro nor mutates access. Existing storage/backup capacity checks remain independent.
 */
export function getUsageDecision(request: UsageRequest): UsageDecision {
  if (!request || typeof request !== "object" || !Object.hasOwn(FREE_USAGE_LIMITS, request.resource)) return "invalid-input";
  if (request.intent === "existing-work") return "allowed";
  if (request.intent !== "increase-usage") return "invalid-input";
  const { ownership, currentCount, resource } = request;
  if (ownership !== "unknown" && ownership !== "free" && ownership !== "pro") return "invalid-input";
  if (!Number.isSafeInteger(currentCount) || currentCount < 0) return "invalid-input";
  // The Free allowance works even while billing is unavailable or still being checked.
  if (currentCount < FREE_USAGE_LIMITS[resource] || ownership === "pro") return "allowed";
  // Unknown access is not confirmed Free and must never be treated as verified Pro.
  return ownership === "unknown" ? "verification-required" : "pro-required";
}
