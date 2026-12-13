import assert from "node:assert/strict";
import test from "node:test";
import { getPublicReleaseBlockers, getReleaseLinks, releaseConfiguration, type ReleaseConfiguration } from "./release";
import { createProblemReport } from "../utils/support/report";

// Synthetic planning fixture only: these values do not record project approval or test evidence.
const approvedFixture: ReleaseConfiguration = {
  ...releaseConfiguration, publicNameApproved: true, publisherIdentityReviewed: true,
  supportEmail: "support@publisher.org", supportUrl: "https://publisher.org/help",
  privacyUrl: "https://publisher.org/privacy", termsUrl: "https://publisher.org/terms",
  privacyDisclosuresReviewed: true, electricalReviewComplete: true, contentRightsReviewed: true,
  externalFieldTestComplete: true, nativeBackupAcceptanceComplete: true,
  paymentsEnabled: true,
  monetization: {
    launchModel: "free-plus-pro", offeringApproved: true, storeAndProviderReady: true,
    purchaseImplementationComplete: true, nativePurchaseAcceptanceComplete: true,
  },
};

test("the owner-selected WirIQ name is recorded while remaining launch gates stay open", () => {
  assert.equal(releaseConfiguration.workingName, "WirIQ");
  assert.equal(releaseConfiguration.publicNameApproved, true);
  assert.deepEqual(getReleaseLinks(), { supportEmail: null, supportUrl: null, privacyUrl: null, termsUrl: null });
  assert.equal(releaseConfiguration.paymentsEnabled, false);
  assert.equal(releaseConfiguration.monetization.launchModel, "free-plus-pro");
  assert.deepEqual(releaseConfiguration.monetization, {
    launchModel: "free-plus-pro", offeringApproved: false, storeAndProviderReady: false,
    purchaseImplementationComplete: false, nativePurchaseAcceptanceComplete: false,
  });
  assert.equal(getPublicReleaseBlockers().length, 13);
  assert.ok(!getPublicReleaseBlockers().includes("Confirm the public app name."));
  assert.ok(getPublicReleaseBlockers({ ...releaseConfiguration, publicNameApproved: false }).includes("Confirm the public app name."));
});

test("unsafe and placeholder contacts do not create active customer links", () => {
  for (const url of ["http://company.com", "javascript:alert(1)", "https://user:pass@company.com", "https://localhost", "https://127.0.0.1", "https://example.com/privacy", "https://company.test/privacy"]) {
    assert.equal(getReleaseLinks({ ...releaseConfiguration, privacyUrl: url }).privacyUrl, null);
  }
  for (const email of ["hello", "test@example.com", "person@company.com?subject=Other", "person@company.com\n"]) {
    assert.equal(getReleaseLinks({ ...releaseConfiguration, supportEmail: email }).supportEmail, null);
  }
});

test("legacy sign-offs cannot clear a free-plus-Pro launch with purchases unimplemented", () => {
  const blockers = getPublicReleaseBlockers({
    ...approvedFixture, paymentsEnabled: false, monetization: releaseConfiguration.monetization,
  });
  assert.equal(blockers.length, 4);
  assert.ok(blockers.some(item => item.includes("Free/Pro offering")));
  assert.ok(blockers.some(item => item.includes("purchase provider")));
  assert.ok(blockers.some(item => item.includes("Complete and enable")));
  assert.ok(blockers.some(item => item.includes("revocation acceptance")));
});

test("every monetization sign-off remains independent of the other release approvals", () => {
  for (const key of ["offeringApproved", "storeAndProviderReady", "purchaseImplementationComplete", "nativePurchaseAcceptanceComplete"] as const) {
    const config = { ...approvedFixture, monetization: { ...approvedFixture.monetization, [key]: false } };
    assert.equal(getPublicReleaseBlockers(config).length, 1, key);
  }
});

test("purchase sign-offs cannot bypass disabled payments", () => {
  const blockers = getPublicReleaseBlockers({ ...approvedFixture, paymentsEnabled: false });
  assert.deepEqual(blockers, ["Complete and enable verified Pro purchasing and Restore Purchases for the release candidate."]);
});

test("only a complete synthetic configuration clears the planning checks", () => {
  assert.deepEqual(getPublicReleaseBlockers(approvedFixture), []);
  assert.equal(releaseConfiguration.paymentsEnabled, false);
  assert.equal(releaseConfiguration.monetization.purchaseImplementationComplete, false);
});

test("electrical accuracy, content rights and installed-device backup acceptance are independent", () => {
  const blockers = getPublicReleaseBlockers({ ...releaseConfiguration, electricalReviewComplete: true });
  assert.ok(!blockers.some(item => item.includes("electrical reference review")));
  assert.ok(blockers.some(item => item.includes("content-rights")));
  assert.ok(blockers.some(item => item.includes("installed iPhone")));
});

test("feedback includes only user-entered fields and the visible non-identifying app details", () => {
  const draft = { tool: " Workpad ", details: "Long equation clips", expected: "Read every digit", privateJob: "Hospital access code" };
  const info = { appName: "Electrician Toolbox", version: "0.9.2", build: "8", platform: "ios", osVersion: "18", environment: "Installed app", deviceId: "private-identifier" };
  const report = createProblemReport(draft, info);
  assert.match(report, /Tool: Workpad/);
  assert.match(report, /Version: 0.9.2 \(build 8\)/);
  assert.doesNotMatch(report, /Hospital|private-identifier|privateJob|deviceId/);
  assert.doesNotMatch(createProblemReport({ tool: "", details: "Something happened", expected: "" }, { ...info, build: null }), /build null/);
});
