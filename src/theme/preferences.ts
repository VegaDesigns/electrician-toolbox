import { defaultFavorites, isFavoriteSet, type ToolId } from "../toolbox";
const studioThemes = ["signature", "volt", "forest", "ocean", "clay", "iris", "graphite"] as const;
const jobsiteThemes = ["tool-red", "jobsite-yellow", "electric-blue", "hi-vis-green", "caution-orange", "steel"] as const;
export const themeIds = [...studioThemes, ...jobsiteThemes] as const;
export const themeCollections = [
  { name: "Jobsite", themes: jobsiteThemes },
  { name: "Studio", themes: studioThemes },
] as const;
export type ThemeId = (typeof themeIds)[number];
export type AppearanceMode = "system" | "light" | "dark";
export type ResolvedMode = Exclude<AppearanceMode, "system">;
export type AppearancePreferences = { version: 1; themeId: ThemeId; mode: AppearanceMode; language?: "system" | "en" | "es"; toolView?: "list" | "grid"; favorites?: ToolId[]; favoriteLayout?: "auto" | "featured" | "grid"; startScreen?: "favorites" | "all" };
export type AppearanceChange = Partial<Omit<AppearancePreferences, "version">>;
export const APPEARANCE_KEY = "electrician-toolbox:appearance:v1";
export const defaultAppearance: AppearancePreferences = { version: 1, themeId: "signature", mode: "dark" };
function readRecord(raw: string | null): Partial<AppearancePreferences> {
  if (raw === null) return { ...defaultAppearance };
  const item = JSON.parse(raw);
  if (item?.version !== 1) throw new Error("Unsupported appearance settings");
  return item;
}
function normalize(item: Partial<AppearancePreferences>): AppearancePreferences {
  return {
    version: 1,
    themeId: item.themeId && themeIds.includes(item.themeId) ? item.themeId : "forest",
    mode: item.mode === "light" || item.mode === "dark" ? item.mode : "system",
    ...(item.toolView === "list" || item.toolView === "grid" ? { toolView: item.toolView } : {}),
    ...(item.language === "en" || item.language === "es" || item.language === "system" ? { language: item.language } : {}),
    ...(isFavoriteSet(item.favorites) ? { favorites: item.favorites } : {}),
    ...(item.favoriteLayout === "auto" || item.favoriteLayout === "featured" || item.favoriteLayout === "grid" ? { favoriteLayout: item.favoriteLayout } : {}),
    ...(item.startScreen === "all" || item.startScreen === "favorites" ? { startScreen: item.startScreen } : {}),
  };
}
export function parseAppearance(raw: string | null): AppearancePreferences {
  try { return normalize(readRecord(raw)); } catch { return { ...defaultAppearance }; }
}
export function resolveMode(mode: AppearanceMode, system: string | null | undefined): ResolvedMode {
  return mode === "system" ? (system === "dark" ? "dark" : "light") : mode;
}
export interface AppearanceStorage { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<unknown>; }
export class FavoritesConflict extends Error {
  constructor(readonly saved: AppearancePreferences) { super("Favorites changed while editing"); }
}
function sameFavorites(a: AppearanceChange, b: AppearanceChange) {
  return (a.favoriteLayout ?? "auto") === (b.favoriteLayout ?? "auto")
    && (a.favorites ?? defaultFavorites).every((id, index) => id === (b.favorites ?? defaultFavorites)[index]);
}
/** Merge only intentional changes, including across browser tabs. A default
 * palette for a failed read is never permission to overwrite the record. */
export function createAppearanceStore(storage: AppearanceStorage) {
  let queue: Promise<unknown> = Promise.resolve();
  const read = async () => readRecord(await storage.getItem(APPEARANCE_KEY));
  const web = typeof document !== "undefined" && typeof window !== "undefined";
  const locks = web && window.isSecureContext ? window.navigator?.locks : undefined;
  return {
    async settle() { await queue; },
    async load() { return normalize(await read()); },
    save(change: AppearanceChange, editedFrom?: AppearancePreferences) {
      const patch = { ...change };
      const merge = async () => {
        const record = await read();
        const saved = normalize(record);
        if (!Object.keys(patch).length) return saved; // Reload after discarding a conflicting edit.
        const next = { ...saved, ...patch };
        if (editedFrom && !sameFavorites(saved, editedFrom) && !sameFavorites(saved, next)) {
          throw new FavoritesConflict(saved);
        }
        // Retain unrecognized v1 fields as well as settings this tab never saw.
        const snapshot = JSON.stringify({ ...saved, ...record, ...patch });
        await storage.setItem(APPEARANCE_KEY, snapshot);
        if (web && !locks) {
          // HTTP previews have no Web Locks. Detect a competing write.
          await new Promise(resolve => setTimeout(resolve, 16));
          if (await storage.getItem(APPEARANCE_KEY) !== snapshot) throw new Error("Settings changed during save");
        }
        return next;
      };
      const write = queue.catch(() => {}).then(() => locks ? locks.request(APPEARANCE_KEY, merge) : merge());
      queue = write;
      return write;
    },
  };
}
