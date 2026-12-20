import type { Bend } from "../utils/bending/bending";

const returnPaths = new Set([
  "/", "/settings", "/workpad", "/panel-colors", "/job-board", "/conduit-fill", "/box-fill",
  "/wire-guide", "/trade-talk", "/bending", "/learn-practice",
]);
/** Never navigate to a URL or arbitrary path supplied through the Pro screen's query string. */
export function safeBetaReturnPath(value: unknown): string {
  if (typeof value !== "string") return "/";
  if (returnPaths.has(value)) return value;
  if (value === "/learn-practice/simple-circuit") return value;
  return /^\/learn-practice\/(?:jobsite-materials|measurements|bends|fundamentals|guides|trade-talk)(?:\/quiz)?$/.test(value) ? value : "/";
}

const featureTitles: Readonly<Record<string, string>> = {
  workpad: "Workpad", "jobsite-lists": "Jobsite Lists", practice: "Learn",
  fill: "Fill Guide", "box-fill": "Box Fill", wire: "Wire Guide", bending: "Bending", "panel-colors": "Panel Colors",
};

/** Keep upgrade destinations separate from Free-safe exits so cancellation cannot reopen a gate. */
export function getBetaProNavigation(requestedPath: unknown, originPath?: unknown): { returnTo: string; cancelTo: string } {
  const returnTo = requestedPath === undefined ? "/settings" : safeBetaReturnPath(requestedPath);
  const origin = originPath === undefined ? returnTo : safeBetaReturnPath(originPath);
  const cancelTo = ["/conduit-fill", "/box-fill", "/wire-guide"].includes(origin)
    ? "/" : origin.endsWith("/quiz") ? origin.slice(0, -5) : origin;
  return { returnTo, cancelTo };
}
export function getBetaFeatureTitle(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 120) return "WirIQ Pro";
  return Object.hasOwn(featureTitles, value) ? featureTitles[value] : value;
}

/** An offer can resume one existing advanced draft. A URL never supplies the bend or grants access. */
export function requestedBendAfterUpgrade(
  requested: unknown,
  destination: string,
  access: { ready: boolean; isPro: boolean },
): Bend | null {
  if (!access.ready || !access.isPro || destination !== "/bending") return null;
  switch (requested) {
    case "rolling":
    case "saddle3":
    case "saddle4":
    case "back":
    case "box":
      return requested;
    default:
      return null;
  }
}
