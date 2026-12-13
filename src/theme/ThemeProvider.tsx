import AsyncStorage from "../utils/storage/appStorage";
import { isStoragePreparing, registerStorageParticipant } from "../utils/storage/maintenance";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Appearance, Platform, StyleSheet, useColorScheme, View } from "react-native";
import * as SystemUI from "expo-system-ui";
import { getLocales } from "expo-localization";
import { resolveLanguage, translate } from "../i18n/core";
import { themeCatalog } from "./color";
import { createAppearanceStore, defaultAppearance, resolveMode, type AppearancePreferences } from "./preferences";

const store = createAppearanceStore(AsyncStorage);
registerStorageParticipant({ settle: store.settle, reset: () => {} });
function makeTheme(preferences: AppearancePreferences, system: string | null | undefined) {
  const mode = resolveMode(preferences.mode, system);
  const colors = themeCatalog[preferences.themeId][mode];
  return { colors, mode };
}
export type AppTheme = ReturnType<typeof makeTheme>;
type LoadState = "loading" | "failed" | "retrying" | "loaded";
type ThemeContextValue = { theme: AppTheme; reduceMotion: boolean; preferences: AppearancePreferences; setAppearance: (next: Partial<Omit<AppearancePreferences, "version">>) => void; error: string | null; loadFailed: boolean; retrySave: () => void; };
const ThemeContext = createContext<ThemeContextValue | null>(null);
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [preferences, setPreferences] = useState(defaultAppearance);
  // The default palette can be displayed while storage is unavailable. Only a
  // successful read establishes a starting point for writing preferences.
  const current = useRef<AppearancePreferences | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const ready = loadState !== "loading";
  const loadFailed = loadState === "failed" || loadState === "retrying";
  const [reduceMotion, setReduceMotion] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);
  const error = loadState === "failed" ? "Couldn’t load appearance. Your saved settings are unchanged." : saveError;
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
  const persist = useCallback((next: AppearancePreferences) => {
    const request = ++revision.current;
    setSaveError(null);
    store.save(next).catch(() => { if (request === revision.current) setSaveError("Settings changed, but couldn’t be saved. Try saving again."); });
  }, []);
  const setAppearance = useCallback((next: Partial<Omit<AppearancePreferences, "version">>) => {
    if (!current.current || isStoragePreparing()) return;
    const value = { ...current.current, ...next }; current.current = value; setPreferences(value); persist(value);
  }, [persist]);
  const retrySave = useCallback(() => {
    if (isStoragePreparing()) return;
    if (loadState === "failed") {
      setLoadState(state => state === "failed" ? "retrying" : state);
    } else if (saveError && current.current) {
      persist(current.current);
    }
  }, [loadState, persist, saveError]);
  const value = useMemo(() => ({ theme, reduceMotion, preferences, setAppearance, error, loadFailed, retrySave }), [theme, reduceMotion, preferences, setAppearance, error, loadFailed, retrySave]);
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
