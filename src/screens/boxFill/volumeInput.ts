/** Native decimal pads may use a comma. Keep the existing dot-based, two-decimal draft format. */
export function normalizeVolumeInput(value: string): string | null {
  // A single separator is decimal, never thousands grouping. Mixed or repeated separators fail validation.
  const normalized = value.replace(",", ".");
  return /^\d*\.?\d{0,2}$/.test(normalized) ? normalized : null;
}

// Stamps can have hundredths, and the ground allowance can add sixteenths.
// A nonzero shortage must remain visible even when it is less than 0.05 in³.
export function formatBoxVolume(value: number): string {
  const exact = Number(value.toFixed(4));
  return Number.isInteger(exact) ? exact.toFixed(1) : String(exact);
}
