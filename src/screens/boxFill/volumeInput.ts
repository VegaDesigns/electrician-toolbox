/** Native decimal pads may use a comma. Keep the existing dot-based, two-decimal draft format. */
export function normalizeVolumeInput(value: string): string | null {
  // A single separator is decimal, never thousands grouping. Mixed or repeated separators fail validation.
  const normalized = value.replace(",", ".");
  return /^\d*\.?\d{0,2}$/.test(normalized) ? normalized : null;
}

/** Keep unsupported input visible for correction. No invalid or incomplete draft may supply capacity. */
export function readBoxVolume(draft: string): { volume: number | null; error: string | null } {
  if (draft === "") return { volume: null, error: null };
  const normalized = normalizeVolumeInput(draft);
  if (normalized?.endsWith(".")) {
    return { volume: null, error: "Finish the decimal or remove the separator." };
  }
  const volume = Number(normalized);
  if (normalized === null || !(volume > 0)) {
    return { volume: null, error: "Use a positive volume with up to two decimal places." };
  }
  // Maintain enough precision for a four-decimal shortage, including a base box.
  if (!Number.isSafeInteger(Math.round((volume + 100) * 10000))) {
    return { volume: null, error: "Volume too large. Check the marking." };
  }
  return { volume, error: null };
}

// Stamps can have hundredths, and the ground allowance can add sixteenths.
// A nonzero shortage must remain visible even when it is less than 0.05 in³.
export function formatBoxVolume(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const exact = Number(value.toFixed(4));
  return Number.isInteger(exact) ? exact.toFixed(1) : String(exact);
}
