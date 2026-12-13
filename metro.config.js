const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const fieldTest = process.env.EXPO_PUBLIC_WIRIQ_FIELD_TEST === "1";
// Keep Metro transformations separate when switching profiles without a clean build.
config.cacheVersion = [config.cacheVersion, "wiriq", fieldTest ? "field" : "store"].join(":");
const billingAdapters = new Set(["store", "plansRevenueCat", "subscriptionStatusRevenueCat", "revenueCat"]
  .map(name => path.resolve(__dirname, "src/utils/purchases", name + ".native.ts")));
const betaEntries = new Set(["index.ts", "index.tsx"].map(file => path.resolve(__dirname, "src/beta", file)));
const betaDisabled = path.resolve(__dirname, "src/beta/disabled.tsx");
const routerDir = path.dirname(require.resolve("expo-router"));
const queryString = require.resolve("query-string", { paths: [routerDir] });
const queryDecoder = path.resolve(__dirname, "src/utils/queryDecoder.js");

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // SDK 57 Router uses query-string 7, which needs a CommonJS decoder.
  // Remove this narrow alias once the Router stack includes a patched version.
  if (moduleName === "decode-uri-component" && context.originModulePath === queryString) {
    return { type: "sourceFile", filePath: queryDecoder };
  }
  const resolved = context.resolveRequest(context, moduleName, platform);
  // Testers use the same inert adapters as the browser, even on an installed iPhone.
  if (fieldTest && resolved.type === "sourceFile" && billingAdapters.has(resolved.filePath)) {
    return { type: "sourceFile", filePath: resolved.filePath.replace(/\.native\.ts$/, ".ts") };
  }
  // Test controls and their storage engine belong only in field-test bundles.
  if (!fieldTest && resolved.type === "sourceFile" && betaEntries.has(resolved.filePath)) {
    return { type: "sourceFile", filePath: betaDisabled };
  }
  return resolved;
};

module.exports = config;
