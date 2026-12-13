export type PurchaseAccessState = Readonly<{
  ownership: "unknown" | "free" | "pro";
  status: "idle" | "checking" | "purchasing" | "restoring" | "cancelled" | "pending" | "error";
  error: "verification" | "purchase" | "restore" | null;
}>;

/**
 * Trust boundary for the future native billing adapter. This module does not verify
 * receipts. The adapter must obtain ownership from the selected SDK/server's
 * verified customer information, including its verified offline cache, and keep
 * sandbox access separate from production. Never implement this with an editable
 * local boolean, a restored backup, or purchase UI success alone.
 */
export type PurchaseAdapter = {
  readVerifiedOwnership(): Promise<"free" | "pro">;
  purchase(): Promise<"completed" | "cancelled" | "pending">;
  restore(): Promise<void>;
};

/** In-memory lifecycle only; not mounted in the app and not a production entitlement verifier. */
export function createPurchaseAccess(adapter: PurchaseAdapter) {
  let state: PurchaseAccessState = Object.freeze({ ownership: "unknown", status: "idle", error: null });
  let generation = 0;

  function update(next: PurchaseAccessState) {
    state = Object.freeze(next);
  }

  function begin(status: PurchaseAccessState["status"]) {
    const request = ++generation;
    update({ ...state, status, error: null });
    return request;
  }

  async function verify(request: number) {
    const ownership = await adapter.readVerifiedOwnership();
    if (request !== generation) return;
    // Protect against malformed native/adapter responses. This is shape checking,
    // not receipt validation; only a trusted adapter may provide these values.
    if (ownership !== "free" && ownership !== "pro") throw Error("Invalid ownership response");
    update({ ownership, status: "idle", error: null });
  }

  function fail(request: number, error: PurchaseAccessState["error"]) {
    if (request === generation) update({ ...state, status: "error", error });
  }

  return {
    getSnapshot: () => state,
    async refresh() {
      const request = begin("checking");
      try { await verify(request); }
      catch { fail(request, "verification"); }
      return state;
    },
    async purchase() {
      const request = begin("purchasing");
      try {
        const outcome = await adapter.purchase();
        if (request !== generation) return state;
        if (outcome === "cancelled" || outcome === "pending") {
          update({ ...state, status: outcome, error: null });
        } else if (outcome === "completed") {
          update({ ...state, status: "checking", error: null });
          try { await verify(request); }
          catch { fail(request, "verification"); }
        } else {
          fail(request, "purchase");
        }
      } catch { fail(request, "purchase"); }
      return state;
    },
    async restore() {
      const request = begin("restoring");
      try {
        await adapter.restore();
        if (request !== generation) return state;
        try { await verify(request); }
        catch { fail(request, "verification"); }
      } catch { fail(request, "restore"); }
      return state;
    },
  };
}
