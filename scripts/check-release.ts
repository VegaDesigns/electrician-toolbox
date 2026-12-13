import { readFileSync } from "node:fs";
import { getPublicReleaseBlockers, releaseConfiguration } from "../src/config/release";
import { checkBuildProfile } from "./build-policy";

const eas = JSON.parse(readFileSync(new URL("../eas.json", import.meta.url), "utf8"));
const policy = checkBuildProfile(eas.build, process.env, process.argv.includes("--eas"));
if (!policy.publicRelease) {
  if (policy.errors.length) {
    policy.errors.forEach(error => console.error(error));
    process.exitCode = 1;
  }
} else {
  checkPublicRelease(policy.errors);
}

function checkPublicRelease(profileErrors: string[]) {
  const app = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8")).expo;
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const blockers = [...getPublicReleaseBlockers(), ...profileErrors];
  if (app.version !== pkg.version) blockers.push("Keep app and package versions aligned.");
  if (app.name !== releaseConfiguration.workingName) blockers.push("Keep the configured app name aligned with the approved release name.");
  if (app.ios.bundleIdentifier !== "com.brokecoderlabs.electriciantoolbox") blockers.push("Review the changed iOS app identity before shipping.");

  console.log(`${releaseConfiguration.workingName} ${app.version} public release checklist`);
  console.log(`Launch offering: ${releaseConfiguration.monetization.launchModel}. Payments are ${releaseConfiguration.paymentsEnabled ? "enabled" : "disabled"}.`);
  if (blockers.length) {
    console.log("Public release is blocked. Local previews and field-test preparation can continue.");
    blockers.forEach((blocker, i) => console.log(`${i + 1}. ${blocker}`));
    process.exitCode = 1;
  } else {
    console.log("Configuration checks passed. Verify the documented sign-offs, exact candidate build, store metadata and owner approval before submitting.");
  }
  console.log("This check does not contact Apple or the purchase provider, verify a website, certify electrical guidance, or publish anything.");
}
