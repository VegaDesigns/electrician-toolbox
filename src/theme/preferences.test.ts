import assert from "node:assert/strict";
import test from "node:test";
import { APPEARANCE_KEY, createAppearanceStore, defaultAppearance, FavoritesConflict, parseAppearance, resolveMode, themeCollections, themeIds } from "./preferences";
import { assignFavorite, defaultFavorites, isFavoriteSet, matchesTool, toolIds } from "../toolbox";
import { themeCatalog } from "./color";

test("theme collections expose every selectable family exactly once", () => {
  const ids = themeCollections.flatMap(collection => [...collection.themes]);
  assert.equal(new Set(ids).size, themeIds.length);
  assert.deepEqual([...ids].sort(), [...themeIds].sort());
  assert.deepEqual(Object.keys(themeCatalog).sort(), [...themeIds].sort());
});

test("all Studio and Jobsite preferences survive validation in either appearance", () => {
  for (const themeId of themeIds) for (const mode of ["light", "dark"] as const) {
    const preference = { version: 1, themeId, mode };
    assert.deepEqual(parseAppearance(JSON.stringify(preference)), preference);
  }
});

test("missing, corrupt, or newer appearance data has a safe default", () => {
  for (const value of [null, "", "{", "null", "[]", '{"version":2,"themeId":"iris"}']) assert.deepEqual(parseAppearance(value), defaultAppearance);
  assert.deepEqual(parseAppearance('{"version":1,"themeId":"unknown","mode":"dark"}'), { version: 1, themeId: "forest", mode: "dark" });
  assert.deepEqual(parseAppearance('{"version":1,"themeId":"clay","mode":"unknown"}'), { version: 1, themeId: "clay", mode: "system" });
});
test("explicit modes override the device; System follows it", () => {
  assert.equal(resolveMode("dark", "light"), "dark");
  assert.equal(resolveMode("light", "dark"), "light");
  assert.equal(resolveMode("system", "dark"), "dark");
  assert.equal(resolveMode("system", "light"), "light");
  assert.equal(resolveMode("system", undefined), "light");
});
test("rapid preference changes save in order without touching tool data", async () => {
  const data = new Map([["tool-history", "keep this"]]);
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  let start!: () => void;
  const started = new Promise<void>(resolve => { start = resolve; });
  let calls = 0;
  const store = createAppearanceStore({ getItem: async key => data.get(key) ?? null, setItem: async (key, value) => { assert.equal(key, APPEARANCE_KEY); if (++calls === 1) { start(); await blocked; } data.set(key, value); } });
  const first = store.save({ themeId: "ocean", mode: "light" });
  const second = store.save({ themeId: "iris", mode: "dark" });
  await started;
  assert.equal(calls, 1);
  release(); await Promise.all([first, second]);
  assert.deepEqual(await store.load(), { version: 1, themeId: "iris", mode: "dark" });
  assert.equal(data.get("tool-history"), "keep this");
});
test("failed appearance writes can be retried", async () => {
  let fail = true; let raw: string | null = null;
  const store = createAppearanceStore({ getItem: async () => raw, setItem: async (_, value) => { if (fail) throw new Error("storage unavailable"); raw = value; } });
  await assert.rejects(store.save({ themeId: "graphite" }));
  await assert.rejects(store.settle());
  fail = false;
  await store.save({ themeId: "graphite" });
  await store.settle();
  assert.equal((await store.load()).themeId, "graphite");
});
test("a preference change preserves the latest favorites, unknown v1 fields and settings restored since load", async () => {
  let raw: string | null = null;
  const storage = { getItem: async () => raw, setItem: async (_: string, value: string) => { raw = value; } };
  const home = createAppearanceStore(storage);
  const settings = createAppearanceStore(storage);
  const original = await home.load();
  await settings.load();
  const favorites = assignFavorite(defaultFavorites, 0, "workpad");
  await home.save({ favorites, favoriteLayout: "grid" }, original);
  const updated = await settings.save({ mode: "light" });
  assert.deepEqual(updated, { ...original, favorites, favoriteLayout: "grid", mode: "light" });
  assert.deepEqual(await home.load(), updated);
  const restored = { ...defaultAppearance, themeId: "volt", language: "es", extra: "retain" };
  raw = JSON.stringify(restored);
  await home.save({ toolView: "list" });
  assert.deepEqual(JSON.parse(raw), { ...restored, toolView: "list" });
});
test("a stale favorite editor needs an explicit choice before replacing someone else's changes", async () => {
  let raw: string | null = null;
  let writes = 0;
  const store = createAppearanceStore({ getItem: async () => raw, setItem: async (_, value) => { raw = value; writes++; } });
  const original = await store.load();
  const theirs = { favorites: assignFavorite(defaultFavorites, 0, "workpad") };
  const mine = { favorites: assignFavorite(defaultFavorites, 2, "job-board") };
  const saved = await store.save(theirs, original);
  await assert.rejects(store.save(mine, original), FavoritesConflict);
  await assert.rejects(store.settle(), FavoritesConflict);
  assert.equal(writes, 1);
  assert.deepEqual(await store.save({}), saved); // Reload saved favorites.
  assert.equal(writes, 1);
  await store.settle();
  assert.deepEqual(await store.save(theirs, original), saved); // Retrying the same result is safe.
  await store.save({ favoriteLayout: "featured" });
  await assert.rejects(store.save(mine, saved), FavoritesConflict);
  await store.save(mine); // Explicitly choose the local version.
  assert.deepEqual((await store.load()).favorites, mine.favorites);
});
test("malformed and newer records are protected even if they arrive after startup", async () => {
  let raw: string | null = null;
  let writes = 0;
  const store = createAppearanceStore({ getItem: async () => raw, setItem: async () => { writes++; } });
  assert.deepEqual(await store.load(), defaultAppearance);
  for (raw of ["", "{bad", "null", "[]", '{"version":2,"custom":"keep"}']) {
    await assert.rejects(store.load());
    await assert.rejects(store.save({ mode: "light" }));
    assert.equal(writes, 0);
  }
});
function luminance(hex: string) { const c = hex.slice(1).match(/../g)!.map(x => parseInt(x, 16) / 255).map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; }
function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
for (const [id, modes] of Object.entries(themeCatalog)) for (const [mode, c] of Object.entries(modes)) {
  test(`${id} ${mode}: readable text and status combinations`, () => {
    for (const fg of [c.text, c.textMuted, c.primary]) for (const bg of [c.bg, c.surface, c.surface2, c.surface3]) assert.ok(contrast(fg, bg) >= 4.5, `${fg} on ${bg}`);
    for (const [fg, bg] of [[c.inverseText, c.action], [c.primary, c.primarySoft], [c.error, c.errorSoft], [c.success, c.successSoft], [c.warning, c.warningSoft]]) assert.ok(contrast(fg, bg) >= 4.5, `${fg} on ${bg}`);
  });
}

test("favorites can be reordered, replaced and saved without changing the defaults or losing tools", () => {
  const swapped = assignFavorite(defaultFavorites, 0, "workpad");
  const changed = assignFavorite(swapped, 3, "learn-practice");
  assert.deepEqual(changed, ["workpad", "bending", "panel-colors", "learn-practice"]);
  assert.deepEqual(defaultFavorites, ["bending", "workpad", "panel-colors", "job-board"]);
  assert.ok(isFavoriteSet(changed));
  assert.equal(toolIds.length, 8);
  const appearance = { ...defaultAppearance, toolView: "list", language: "es", favorites: changed, favoriteLayout: "featured", startScreen: "all" };
  assert.deepEqual(parseAppearance(JSON.stringify(appearance)), appearance);
  for (const favorites of [[], ["workpad"], [...changed, "job-board"], [...changed.slice(0, 3), "workpad"], [...changed.slice(0, 3), "missing"], "bad"]) {
    const parsed = parseAppearance(JSON.stringify({ ...appearance, favorites }));
    assert.equal(parsed.favorites, undefined);
    assert.equal(parsed.language, "es");
    assert.equal(parsed.toolView, "list");
  }
});
test("tool search covers common terms and accent-insensitive Spanish", () => {
  assert.ok(matchesTool("conduit-fill", "box fill", s => s));
  assert.ok(matchesTool("workpad", "calculator", s => s));
  assert.ok(matchesTool("wire-guide", "Guia", () => "Guía"));
  assert.ok(!matchesTool("workpad", "box fill", s => s));
  for (const term of ["DOBLEZ", "dobleces", "desfase", "desvío", "conduit-bender"]) {
    assert.ok(matchesTool("bending", term, s => s), term);
  }
  assert.ok(matchesTool("conduit-fill", "llenado de cajas", s => s));
  assert.ok(matchesTool("wire-guide", "guia de conductores", s => s));
  assert.ok(matchesTool("panel-colors", "color de circuito", s => s));
});
