/**
 * Component regression for an editor that stays open through a subscription change.
 * Run from the Expo repo with node scripts/check-panel-retry.cjs. No server or store.
 * React mounts the actual screen, provider, store session, validation and storage gate.
 * Render primitives, offer navigation and the backing storage are disposable stand-ins.
 */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { chromium } = require("playwright");

// Load only the exercised modules in a blank Playwright page. No app test flags or
// production hooks are necessary to send store notifications and fail one write.
function componentSource() {
  const modules = [];
  function define(id, source) {
    modules.push(JSON.stringify(id) + ": function(exports, require, module) {\n" + source + "\n}");
  }
  for (const [id, file] of Object.entries({
    react: "react/cjs/react.production.js",
    "react/jsx-runtime": "react/cjs/react-jsx-runtime.production.js",
    "react-dom": "react-dom/cjs/react-dom.production.js",
    "react-dom/client": "react-dom/cjs/react-dom-client.production.js",
    scheduler: "scheduler/cjs/scheduler.production.js",
  })) define(id, fs.readFileSync("node_modules/" + file, "utf8"));
  for (const fileName of [
    "src/screens/panelColors/PanelColorsScreen.tsx", "src/beta/accessContext.tsx",
    "src/beta/navigation.ts", "src/utils/purchases/storeSession.ts", "src/i18n/electricalPresentation.ts",
    "src/utils/panelColors/phase.ts", "src/utils/panelColors/presetValidation.ts",
    "src/utils/storage/panelColorPreferences.ts", "src/utils/storage/limits.ts",
    "src/utils/storage/appStorage.ts", "src/utils/storage/access.ts", "src/utils/copyText.ts",
  ]) {
    const compiled = ts.transpileModule(fs.readFileSync(fileName, "utf8"), {
      fileName, compilerOptions: {
        module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022, esModuleInterop: true,
      },
    });
    define(fileName.replace(/\.tsx?$/, ""), compiled.outputText);
  }
  return "(" + mount.toString() + ")({" + modules.join(",\n") + "})";
}

function mount(factories) {
  const cache = new Map();
  function load(id, from = "") {
    const key = id.startsWith(".") ? new URL(id, "https://local.invalid/" + from).pathname.slice(1) : id;
    if (!cache.has(key)) {
      if (!factories[key]) throw Error("Missing test module " + key);
      const entry = { exports: {} };
      cache.set(key, entry);
      factories[key](entry.exports, child => load(child, key), entry);
    }
    return cache.get(key).exports;
  }
  const React = load("react");
  const h = React.createElement;
  const path = React.createContext("/panel-colors");
  const audit = window.audit = { writes: 0, attempts: 0, record: null, offers: [] };
  const storage = {
    getItem: async () => {
      if (audit.holdRead) {
        audit.holdRead = false;
        await new Promise(resolve => { audit.resumeRead = resolve; });
      }
      return audit.record;
    },
    setItem: async (key, value) => {
      audit.attempts++;
      if (audit.failNext) {
        audit.failNext = false;
        throw Error("Simulated write failure");
      }
      audit.record = value;
      audit.writes++;
    },
  };
  const box = props => h("div", {}, props.children);
  const press = p => h("button", { "aria-label": p.accessibilityLabel, onClick: p.onPress, disabled: p.disabled }, p.children);
  const modal = p => p.visible ? h("aside", {}, p.children) : null;
  const input = p => h("input", {
    "aria-label": p.accessibilityLabel, value: p.value, onChange: e => p.onChangeText(e.target.value),
  });
  const inert = () => null;
  const t = (template, params) => template.replace(/{{(\w+)}}/g, (_, k) => params?.[k] ?? "");
  const navigate = dest => { audit.offers.push(dest); audit.route(dest.pathname); };
  for (const [id, exports] of Object.entries({
    "expo-router": { router: { navigate }, usePathname: () => React.useContext(path) },
    "expo-clipboard": {},
    "expo-haptics": { selectionAsync: async () => {}, notificationAsync: async () => {}, NotificationFeedbackType: {} },
    "react-native": {
      View: box, Text: box, TextInput: input, Modal: modal, ScrollView: box, Keyboard: { dismiss: inert },
      useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }),
    },
    "react-native-safe-area-context": {
      SafeAreaProvider: box, SafeAreaView: box, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
    },
    "@react-native-async-storage/async-storage": storage,
    "src/i18n": { useI18n: () => ({ t }) },
    "src/utils/navigation": { returnHome: inert },
    "src/components/ScreenHeader": { ScreenHeader: box, ScreenTitle: box },
    "src/components/FeedbackPressable": { FeedbackPressable: press },
    "src/components/BackButton": { BackButton: press },
    "src/components/IconButton": { IconButton: press },
    "src/components/ProBadge": { ProBadge: inert },
    "src/components/AppIcon": { AppIcon: inert },
    "src/theme": { useAppTheme: () => ({ theme: { colors: {} } }) },
    "src/screens/panelColors/styles": { useStyles: () => ({}) },
    "src/screens/panelColors/ConductorEnd": { ConductorEnd: inert },
  })) cache.set(id, { exports });

  const access = load("src/beta/accessContext");
  cache.set("src/beta", { exports: access });
  const Panel = load("src/screens/panelColors/PanelColorsScreen").default;
  const session = load("src/utils/purchases/storeSession").createStoreSession({
    read: async () => ({ status: "unconfirmed" }),
    run: async () => { throw Error("Unexpected billing request"); },
  }, false);
  audit.change = mode => session.receive(mode === "unconfirmed" ? { status: mode } : {
    status: "confirmed",
    record: { ownership: mode, environment: "apple-production", verification: "server", asOf: new Date().toISOString() },
  });
  audit.change("pro");
  function Harness() {
    const [route, setRoute] = React.useState("/panel-colors");
    audit.route = setRoute;
    const state = React.useSyncExternalStore(session.subscribe, session.getSnapshot);
    const mode = state.phase === "confirmed" ? state.lastConfirmed.ownership : state.phase;
    return h(path.Provider, { value: route }, h(access.AccessProvider, { isPro: state.isPro, ready: state.ready },
      h("output", {}, mode + " " + route), h(Panel)));
  }
  load("react-dom/client").createRoot(document.getElementById("root")).render(h(Harness));
}

async function exercise(browser, source, mode, scenario) {
  const retry = scenario === "Retry";
  const waiting = scenario === "Pending read";
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(5000);
  const editor = page.locator("aside");
  const button = name => page.getByRole("button", { name, exact: typeof name === "string" });
  const action = name => editor.getByRole("button", { name, exact: true });
  const confirm = "Save and use preset";
  const draft = ["County Annex", "LP-4"];
  const checkDraft = async () => {
    await editor.getByRole("textbox").first().waitFor();
    assert.deepEqual(await editor.getByRole("textbox").evaluateAll(fields => fields.map(e => e.value)), draft);
  };
  const expectRoute = async (ownership, route) => {
    await page.getByText(ownership + " " + route, { exact: true }).waitFor();
  };
  const checkNoSave = async () => {
    const state = await page.evaluate(() => [window.audit.writes, window.audit.attempts, window.audit.record]);
    assert.deepEqual(state, [0, Number(retry), null], "Blocked saves must not attempt a write");
  };
  try {
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({ content: source });
    await button(/^Panel colors:/).click();
    await button(/^Save a job preset/).click();
    for (const [index, value] of draft.entries()) await editor.getByRole("textbox").nth(index).fill(value);
    if (retry) {
      await page.evaluate(() => { window.audit.failNext = true; });
      await action(confirm).click();
      await action("Retry").waitFor();
      await checkDraft();
      await checkNoSave();
    }
    if (waiting) {
      // Simulate contention for the read/compare/write operation. Pro may
      // disappear after tapping Save and before storage commits the record.
      await page.evaluate(() => { window.audit.holdRead = true; });
      await action(confirm).click();
      await page.waitForFunction(() => !!window.audit.resumeRead);
    }
    await page.evaluate(next => window.audit.change(next), mode);
    await expectRoute(mode, "/panel-colors");
    if (waiting) {
      await page.evaluate(() => window.audit.resumeRead());
      if (mode !== "pro") {
        await editor.getByText(/Pro access changed/).waitFor();
        await checkDraft();
        await checkNoSave();
        await action("Retry").click();
      }
    } else await action(retry ? "Retry" : confirm).click();
    if (mode !== "pro") {
      await expectRoute(mode, "/pro");
      await checkNoSave();
      assert.equal(await page.evaluate(() => window.audit.offers.length), 1);
      if (retry) {
        // Dismiss the first offer. The interrupted editor must still contain
        // the draft, and a fresh Save must recheck the current status.
        await page.evaluate(() => window.audit.route("/panel-colors"));
        await expectRoute(mode, "/panel-colors");
        await checkDraft();
        await checkNoSave();
        await action(confirm).click();
        await expectRoute(mode, "/pro");
        await checkNoSave();
        assert.equal(await page.evaluate(() => window.audit.offers.length), 2);
      }
      await page.evaluate(() => window.audit.change("pro"));
      await expectRoute("pro", "/pro");
      await page.evaluate(() => window.audit.route("/panel-colors"));
      await expectRoute("pro", "/panel-colors");
      await checkDraft();
      await checkNoSave();
      await action(confirm).click();
    }
    await editor.waitFor({ state: "hidden" });
    const { writes, attempts, record } = await page.evaluate(() => {
      const { writes, attempts, record } = window.audit;
      return { writes, attempts, record: JSON.parse(record) };
    });
    assert.equal(writes, 1);
    assert.equal(attempts, Number(retry) + 1);
    assert.equal(record.customSchemes.length, 1);
    const [saved] = record.customSchemes;
    assert.equal(record.selectedSchemeId, saved.id);
    assert.deepEqual([saved.name, saved.panelLabel], draft);
    assert.deepEqual(errors, []);
    console.log("PASS", scenario, mode, "retains draft and writes once with confirmed access");
  } catch (error) {
    console.error({ mode, scenario, errors }, (await page.locator("body").ariaSnapshot()).slice(0, 1300));
    throw error;
  } finally {
    await page.close();
  }
}

(async () => {
  const source = componentSource();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || (process.platform === "win32" ? "msedge" : undefined) });
  try {
    for (const scenario of ["Save", "Retry", "Pending read"]) {
      for (const mode of ["pro", "free", "unconfirmed"]) await exercise(browser, source, mode, scenario);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
