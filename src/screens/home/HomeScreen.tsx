import { useCallback, useState } from "react";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect } from "expo-router";
import { BackHandler, Platform, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useBetaAccess } from "../../beta";
import { AppIcon } from "../../components/AppIcon";
import { AppearanceNotice } from "../../components/AppearanceNotice";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { IconButton } from "../../components/IconButton";
import { releaseConfiguration } from "../../config/release";
import { useI18n } from "../../i18n";
import { useAppTheme } from "../../theme";
import { defaultFavorites, isProTool, matchesTool, toolIds, tools, type ToolId } from "../../toolbox";
import { FavoriteEditor } from "./FavoriteEditor";
import { useTileDetails } from "./useTileDetails";
import { ToolTile } from "./ToolTile";
import { useStyles } from "./styles";

type Page = "favorites" | "all" | "search" | "edit";
export default function HomeScreen() {
  const { preferences } = useAppTheme();
  const start = preferences.startScreen ?? "favorites";
  return <Toolbox key={start} start={start} />;
}

function Toolbox({ start }: { start: "favorites" | "all" }) {
  const { t } = useI18n();
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { preferences, setAppearance, readOnly, theme: { colors, mode } } = useAppTheme();
  const beta = useBetaAccess();
  const s = useStyles();
  const info = useTileDetails();
  const [page, go] = useState<Page>(start);
  const [query, search] = useState("");
  // Browser text enlargement can leave useWindowDimensions().fontScale at 1.
  // Measure a fixed-size label outside the tiles so the list cannot resize its own trigger.
  const [largeWebText, setLargeWebText] = useState(false);
  useFocusEffect(useCallback(() => {
    if ((page === start && !query) || page === "edit") return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => { search(""); go(start); return true; });
    return () => listener.remove();
  }, [page, start, query]));

  function open(id: ToolId) {
    Haptics.selectionAsync().catch(() => {});
    const route = `/${id}` as const;
    if (!isProTool(id) || beta.requirePro(tools[id].name, route)) {
      if (page === "search") { search(""); go(start); }
      router.push(route);
    }
  }
  if (page === "edit") return <FavoriteEditor onClose={() => go("favorites")} />;

  const isHome = page === "favorites";
  const available = height - insets.top - insets.bottom;
  const compact = width < 365 || available < 705;
  const wide = !isHome && width >= 840 && fontScale < 1.3;
  const single = fontScale > 1.22 || width < 315 || largeWebText;
  const list = single || preferences.toolView === "list";
  const cols = list ? 1 : wide ? 4 : 2;
  const navHeight = Math.max(58, Math.min(76, Math.round(available * .08)));
  const pad = compact ? 7 : 13;
  const gridHeight = Math.max(350, Math.min(710, available - navHeight - 48 - pad * 3 - 50));
  const featured = preferences.favoriteLayout === "featured" || (mode === "dark" && preferences.favoriteLayout !== "grid");
  const pinned = preferences.favorites ?? defaultFavorites;
  const shown = toolIds.filter(id => !query || page === "favorites" || matchesTool(id, query, t));
  const tile = (id: ToolId, shape: React.ComponentProps<typeof ToolTile>["shape"], h?: number) =>
    <ToolTile key={id} id={id} shape={shape} height={h} compact={compact}
      info={isHome ? info(id) : { detail: t(tools[id].detail) }}
      pro={isProTool(id) && beta.restricted} locked={isProTool(id) && beta.restricted && !beta.isPro} onPress={() => open(id)} />;
  const pick = (ids: ToolId[], h: number, type: "half" | "grid") =>
    <View style={s.row}>{ids.map(id => tile(id, type, h))}</View>;
  const showFavorites = () => { search(""); go("favorites"); };
  const showSearch = () => { search(""); go("search"); };

  return <SafeAreaView edges={["top", "bottom", "left", "right"]} style={s.safe}>
    <ScrollView key={page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      contentContainerStyle={[s.wrap, !isHome && s.library, wide && s.libraryWide, width < 365 && { paddingHorizontal: 12 }]}>
      <View style={[s.nav, { minHeight: navHeight }]}>
        {isHome ? <View style={s.brandRow}><Text style={s.brand}
          onLayout={Platform.OS === "web" ? event => setLargeWebText(event.nativeEvent.layout.height > 52) : undefined}>{releaseConfiguration.workingName}</Text>
          <View style={[s.slash, mode === "light" && preferences.themeId === "signature" && { backgroundColor: colors.illustrationBlue }]} /></View>
          : <IconButton icon="back" label="Back to favorites" onPress={showFavorites} />}
        {!isHome && <Text accessibilityRole="header" style={[s.title, compact && s.smallTitle]}>{t("Toolbox")}</Text>}
        <IconButton icon="settings" label="Open app settings" onPress={() => router.push("/settings")} />
      </View>
      <AppearanceNotice />
      {isHome ? <>
        <View style={[s.titleBar, { marginBottom: pad }]}>
          <Text accessibilityRole="header" style={[s.title, compact && s.smallTitle]}>{t("Favorites")}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Edit favorites")} disabled={readOnly} accessibilityState={{ disabled: readOnly }} onPress={() => go("edit")} style={s.textButton}>
            <Text style={s.link}>{t("Edit")}</Text>
          </Pressable>
        </View>
        <View style={s.gap}>
          {single ? pinned.map(id => tile(id, "list")) : featured ? <>
            {tile(pinned[0], "feature", Math.floor((gridHeight - 20) * .354))}
            {pick(pinned.slice(1, 3), Math.floor((gridHeight - 20) * .384), "half")}
            {tile(pinned[3], "wide", Math.floor((gridHeight - 20) * .262))}
          </> : <>
            {pick(pinned.slice(0, 2), Math.floor((gridHeight - 10) / 2), "grid")}
            {pick(pinned.slice(2), Math.floor((gridHeight - 10) / 2), "grid")}
          </>}
        </View>
        <View style={[s.navBar, { paddingVertical: pad }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t("All tools")} onPress={() => { search(""); go("all"); }} style={s.navButton}>
            <AppIcon name="grid" size={23} color={mode === "dark" ? colors.text : colors.inverseText} />
            <Text style={s.navLabel}>{t("All tools")}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Search tools")} onPress={showSearch} style={s.searchButton}>
            <AppIcon name="search" size={24} />
          </Pressable>
        </View>
      </> : <>
        <View style={s.row}>
          <View style={[s.grow, s.field]}>
            <AppIcon name="search" color={colors.textMuted} size={21} />
            <TextInput style={s.input} accessibilityLabel={t("Search tools")} autoFocus={page === "search"} autoCorrect={false}
              placeholder={t("Find a tool")} placeholderTextColor={colors.textMuted} returnKeyType="search"
              value={query} onChangeText={search} />
            {!!query && <IconButton icon="close" label="Clear" onPress={() => search("")} />}
          </View>
          {!single && <View accessibilityRole="radiogroup" accessibilityLabel={t("Tool layout")} style={s.switcher}>
            {(["grid", "list"] as const).map(view => {
              const checked = view === (preferences.toolView ?? "grid");
              return <Pressable key={view} accessibilityRole="radio" accessibilityLabel={t(view === "grid" ? "Grid view" : "List view")}
                aria-checked={checked} disabled={readOnly} accessibilityState={{ checked, disabled: readOnly }} onPress={() => setAppearance({ toolView: view })}
                style={[s.switchItem, checked && s.active]}>
                <AppIcon name={view} size={20} color={checked ? colors.inverseText : colors.textMuted} />
              </Pressable>;
            })}
          </View>}
        </View>
        {shown.length === 0 && <Text style={s.caption}>{t("No matching tools")}</Text>}
        {list ? shown.map(id => tile(id, "list")) :
          Array.from({ length: Math.ceil(shown.length / cols) }, (_, i) => {
            const group = shown.slice(i * cols, i * cols + cols);
            return <View key={i} style={s.row}>{group.map(id => tile(id, "library", compact ? 188 : 214))}
              {Array.from({ length: cols - group.length }, (_, j) => <View key={j} style={s.grow} />)}
            </View>;
          })}
        <Text style={s.caption}>{t(Platform.OS === "web" ? "Browser preview" : "Offline ready")}</Text>
      </>}
    </ScrollView>
  </SafeAreaView>;
}
