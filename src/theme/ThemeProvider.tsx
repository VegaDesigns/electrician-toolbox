import AsyncStorage from "../utils/storage/appStorage";
import { isStoragePreparing, registerStorageParticipant } from "../utils/storage/maintenance";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Appearance, Platform, StyleSheet, useColorScheme, View } from "react-native";
import * as SystemUI from "expo-system-ui";
import { getLocales } from "expo-localization";
import { resolveLanguage, translate } from "../i18n/core";
import { themeCatalog } from "./color";
import { createAppearanceStore, defaultAppearance, FavoritesConflict, resolveMode, type AppearanceChange, type AppearancePreferences } from "./preferences";

const store = createAppearanceStore(AsyncStorage);
registerStorageParticipant({ settle: store.settle, reset: () => {} });
function makeTheme(preferences: AppearancePreferences, system: string | null | undefined) {
  const mode = resolveMode(preferences.mode, system);
  const colors = themeCatalog[preferences.themeId][mode];
  return { colors, mode };
}
export type AppTheme = ReturnType<typeof makeTheme>;
type LoadState = "loading" | "failed" | "retrying" | "loaded";
type ThemeContextValue = {
  theme: AppTheme; reduceMotion: boolean; preferences: AppearancePreferences;
  setAppearance: (next: AppearanceChange, editedFrom?: AppearancePreferences) => void;
  error: "load" | "save" | "favorites" | null;
  readOnly: boolean;
  retrySave: () => void;
  reloadFavorites: () => void;
};
const ThemeContext = createContext<ThemeContextValue | null>(null);
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [preferences, setPreferences] = useState(defaultAppearance);
  // The default palette can be displayed while storage is unavailable. Only a
  // successful read establishes a starting point for writing preferences.
  const current = useRef<AppearancePreferences | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const ready = loadState !== "loading";
  const [reduceMotion, setReduceMotion] = useState(true);
  const [saveError, setSaveError] = useState<"save" | "favorites" | null>(null);
  const error = loadState === "failed" ? "load" : saveError;
  const readOnly = loadState !== "loaded" || saveError === "favorites";
  const pending = useRef<AppearanceChange>({});
  const editorBase = useRef<AppearancePreferences | undefined>(undefined);
  const revision = useRef(0);
  const theme = useMemo(() => makeTheme(preferences, system), [preferences, system]);
  useEffect(() => {
    let active = true;
    let changed = false;
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", value => { changed = true; setReduceMotion(value); });
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active && !changed) setReduceMotion(value); }).catch(() => {});
    return () => { active = false; listener.remove(); };
  }, []);
  useEffect(() => {
    if (loadState !== "loading" && loadState !== "retrying") return;
    let active = true;
    const fail = () => {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      setLoadState("failed");
    };
    const timer = setTimeout(fail, 5000);
    store.load().then(value => {
      if (!active) return;
      clearTimeout(timer);
      current.current = value;
      setPreferences(value);
      setLoadState("loaded");
    }, fail);
    return () => { active = false; clearTimeout(timer); };
  }, [loadState]);
  useEffect(() => {
    if (!ready) return;
    if (Platform.OS !== "web") Appearance.setColorScheme(preferences.mode === "system" ? "unspecified" : preferences.mode);
    SystemUI.setBackgroundColorAsync(theme.colors.bg).catch(() => {});
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.documentElement.style.colorScheme = theme.mode;
      document.documentElement.style.backgroundColor = theme.colors.bg;
      document.body.style.backgroundColor = theme.colors.bg;
    }
  }, [ready, preferences.mode, theme.mode, theme.colors.bg]);
  const persist = useCallback(() => {
    const request = ++revision.current;
    setSaveError(null);
    store.save(pending.current, editorBase.current).then(saved => {
      if (request !== revision.current) return;
      pending.current = {};
      editorBase.current = undefined;
      current.current = saved;
      setPreferences(saved);
    }, reason => {
      if (request !== revision.current) return;
      if (reason instanceof FavoritesConflict) {
        // "Save my favorites" consents to replacing only this revision.
        editorBase.current = reason.saved;
        setSaveError("favorites");
      } else setSaveError("save");
    });
  }, []);
  const setAppearance = useCallback((next: AppearanceChange, editedFrom?: AppearancePreferences) => {
    if (readOnly || !current.current || isStoragePreparing()) return;
    // Include unacknowledged edits on retry, never unrelated values from a stale tab.
    pending.current = { ...pending.current, ...next };
    if (editedFrom) editorBase.current ??= editedFrom;
    current.current = { ...current.current, ...next };
    setPreferences(current.current);
    persist();
  }, [persist, readOnly]);
  const retrySave = useCallback(() => {
    if (isStoragePreparing()) return;
    if (loadState === "failed") {
      setLoadState(state => state === "failed" ? "retrying" : state);
    } else if (saveError && current.current) {
      persist();
    }
  }, [loadState, persist, saveError]);
  const reloadFavorites = useCallback(() => {
    if (isStoragePreparing() || saveError !== "favorites") return;
    delete pending.current.favorites;
    delete pending.current.favoriteLayout;
    editorBase.current = undefined;
    persist();
  }, [persist, saveError]);
  const value = useMemo<ThemeContextValue>(() => ({ theme, reduceMotion, preferences, setAppearance, error, readOnly, retrySave, reloadFavorites }),
    [theme, reduceMotion, preferences, setAppearance, error, readOnly, retrySave, reloadFavorites]);
  const startupLanguage = resolveLanguage(preferences.language, getLocales().map(locale => locale.languageTag));
  return <ThemeContext.Provider value={value}>{ready ? children : <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.bg }}><ActivityIndicator color={theme.colors.primary} accessibilityLabel={translate("Loading appearance", {}, startupLanguage)} /></View>}</ThemeContext.Provider>;
}
export function useAppTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useAppTheme must be used within ThemeProvider");
  return value;
}
/** Every consuming component subscribes; changing themes never remounts a tool. */
export function defineStyles<T extends StyleSheet.NamedStyles<T>>(factory: (theme: AppTheme) => T) {
  return function useThemedStyles() { const { theme } = useAppTheme(); return useMemo(() => StyleSheet.create(factory(theme)), [theme]); };
}
