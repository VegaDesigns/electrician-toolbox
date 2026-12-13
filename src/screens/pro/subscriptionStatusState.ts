import type { SubscriptionReadResult, SubscriptionRecord } from "../../utils/purchases/subscriptionStatus";

export type SubscriptionStatusState = Readonly<{
  requestId: number;
  phase: "checking" | "confirmed" | "unconfirmed" | "preview";
  lastConfirmed: SubscriptionRecord | null;
}>;
export type SubscriptionStatusAction =
  | Readonly<{ type: "retry" }>
  | Readonly<{ type: "result"; requestId: number; result: SubscriptionReadResult }>;

export const initialSubscriptionStatus: SubscriptionStatusState = Object.freeze({
  requestId: 0, phase: "checking", lastConfirmed: null,
});

/** Screen-session display only. No entitlement, persistence, quota or access changes. */
export function subscriptionStatusReducer(state: SubscriptionStatusState, action: SubscriptionStatusAction): SubscriptionStatusState {
  if (action.type === "retry") return { ...state, requestId: state.requestId + 1, phase: "checking" };
  if (action.requestId !== state.requestId) return state;
  if (action.result.status !== "confirmed") return { ...state, phase: action.result.status };
  const record = action.result.record;
  // A later request can still receive an older cached snapshot. Keep the newer record as history.
  if (state.lastConfirmed && Date.parse(record.asOf) < Date.parse(state.lastConfirmed.asOf)) return { ...state, phase: "unconfirmed" };
  return { ...state, phase: "confirmed", lastConfirmed: record };
}
