import { useI18n } from "../src/i18n";
import { ScreenHeader, ScreenTitle } from "../src/components/ScreenHeader";
import { AppIcon } from "../src/components/AppIcon";
import { AppearanceNotice } from "../src/components/AppearanceNotice";
import { IconButton } from "../src/components/IconButton";
import { router } from "expo-router";
import { getAppReportInfo } from "../src/utils/support/appInfo";
import { returnHome } from "../src/utils/navigation";
import { FeedbackPressable as Pressable } from "../src/components/FeedbackPressable";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { defineStyles, Fonts, FontSize, Layout, Radius, Space, themeCatalog, themeDescriptions, themeNames, useAppTheme } from "../src/theme";
import { themeCollections, type AppearanceMode } from "../src/theme/preferences";
import { BetaAccessControls } from "../src/beta";

const modes: { id: AppearanceMode; label: string }[] = [
  { id: "system", label: "System" }, { id: "light", label: "Light" }, { id: "dark", label: "Dark" },
];

export default function SettingsScreen() {
  const { t, preference, setLanguage } = useI18n();
  const s = useStyles();
  const { preferences, theme, setAppearance, readOnly } = useAppTheme();
  const appInfo = getAppReportInfo();
  return <SafeAreaView style={s.safe}>
    <ScreenHeader>
      <IconButton icon="back" label={t("Close settings")} onPress={returnHome} />
      <ScreenTitle>{t("Settings")}</ScreenTitle>
    </ScreenHeader>
    <ScrollView contentContainerStyle={s.container}>
      <AppearanceNotice />
      <Text accessibilityRole="header" style={s.section}>{t("Appearance")}</Text>
      <View style={s.modes}>
        {(["dark", "light"] as const).map(mode => {
          const palette = themeCatalog.signature[mode];
          const selected = preferences.themeId === "signature" && preferences.mode === mode;
          const label = t(mode === "dark" ? "Graphite" : "Porcelain");
          return <Pressable key={mode} accessibilityRole="button" accessibilityLabel={label} aria-pressed={selected}
            disabled={readOnly} accessibilityState={{ selected, disabled: readOnly }}
            onPress={() => setAppearance({ mode, themeId: "signature" })}
            style={[s.finish, { backgroundColor: palette.bg, borderColor: selected ? theme.colors.primary : theme.colors.border }]}>
            <View style={s.finishHeading}><View style={[s.sample, { backgroundColor: palette.action }]} />
              {selected && <AppIcon name="check" color={palette.primary} size={20} />}</View>
            <Text style={[s.body, { color: palette.text }]}>{label}</Text>
          </Pressable>;
        })}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={t("Appearance mode")} style={s.modes}>
        {modes.map(mode => {
          const checked = preferences.mode === mode.id;
          return <Pressable key={mode.id} accessibilityRole="radio" aria-checked={checked}
            disabled={readOnly} accessibilityState={{ checked, disabled: readOnly }}
            accessibilityLabel={t("{{mode}} appearance", { mode: t(mode.label) })} onPress={() => setAppearance({ mode: mode.id })}
            style={({ pressed }) => [s.mode, checked && s.selected, pressed && s.pressed]}>
            <Text style={[s.body, s.centered, checked && s.selectedText]}>{t(mode.label)}</Text>
          </Pressable>;
        })}
      </View>
      <Text style={s.description}>{preferences.mode === "system" ? t("Follows your device’s light or dark appearance.") : t("{{mode}} appearance stays on until you change it.", { mode: t(preferences.mode === "dark" ? "Dark" : "Light") })}</Text>
      <Text accessibilityRole="header" style={s.section}>{t("Start screen")}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t("Start screen")} style={s.modes}>
        {(["favorites", "all"] as const).map(page => {
          const checked = (preferences.startScreen ?? "favorites") === page;
          return <Pressable key={page} accessibilityRole="radio" aria-checked={checked}
            disabled={readOnly} accessibilityState={{ checked, disabled: readOnly }}
            onPress={() => setAppearance({ startScreen: page })} style={[s.mode, checked && s.selected]}>
            <Text style={[s.body, s.centered, checked && s.selectedText]}>{t(page === "all" ? "All tools" : "Favorites")}</Text>
          </Pressable>;
        })}
      </View>
      <Text style={s.label}>{t("LANGUAGE")}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t("App language")} style={s.modes}>
        {([['system', t('Automatic')], ['en', 'English'], ['es', 'Español']] as const).map(([id, label]) =>
          <Pressable key={id} accessibilityRole="radio" aria-checked={preference === id}
            disabled={readOnly} accessibilityState={{ checked: preference === id, disabled: readOnly }}
            onPress={() => setLanguage(id)} style={[s.mode, preference === id && s.selected]}>
            <Text style={[s.body, s.centered, preference === id && s.selectedText]}>{label}</Text>
          </Pressable>)}
      </View>
      <Text style={s.description}>{t("Follows your phone’s supported language. You can choose a different language here.")}</Text>
      <Text style={s.themeDescription}>{t("Language changes labels, not units, electrical rules, or your own notes.")}</Text>
      <BetaAccessControls />
      <Pressable accessibilityRole="button" accessibilityLabel="WirIQ Pro" onPress={() => router.push("/pro")} style={s.destination}><View style={s.grow}><Text style={s.body}>WirIQ Pro</Text><Text style={s.description}>{t("Plans, access and subscription details")}</Text></View><AppIcon name="right" size={19} color={theme.colors.textMuted} /></Pressable>
      <Text style={s.label}>{t("SUPPORT & DATA")}</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push("/backup")} style={s.destination}><View style={s.grow}><Text style={s.body}>{t("Backup & restore")}</Text><Text style={s.description}>{t("Keep a copy of saved work. Restore it when needed.")}</Text></View><AppIcon name="right" size={19} color={theme.colors.textMuted} /></Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push("/help")} style={s.destination}><View style={s.grow}><Text style={s.body}>{t("Help & app information")}</Text><Text style={s.description}>{t("Getting started, privacy, and report a problem.")}</Text></View><AppIcon name="right" size={19} color={theme.colors.textMuted} /></Pressable>
      <Text style={s.label}>{t("COLOR THEME")}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t("Color theme")} style={s.themes}>
        {themeCollections.map(collection => <View key={collection.name} style={s.collection}>
          <Text accessibilityRole="header" style={s.collectionTitle}>{t(collection.name)}</Text>
          {collection.themes.map(id => {
          const colors = themeCatalog[id][theme.mode];
          const selected = preferences.themeId === id;
          const name = t(id === "graphite" ? "Graphite Classic" : themeNames[id]);
          return <Pressable key={id} accessibilityRole="radio" accessibilityLabel={t("{{name}} theme", { name })}
            aria-checked={selected} disabled={readOnly} accessibilityState={{ checked: selected, disabled: readOnly }}
            onPress={() => setAppearance({ themeId: id })} style={({ pressed }) => [s.theme, selected && s.selected, pressed && s.pressed]}>
            <View accessible={false} accessibilityElementsHidden style={s.swatches}>{[colors.bg, colors.surface2, colors.action].map((color, i) => <View key={i} style={[s.swatch, { backgroundColor: color, borderColor: colors.border }]} />)}</View>
            <View style={s.grow}><Text style={[s.body, selected && s.selectedText]}>{name}</Text><Text style={s.themeDescription}>{t(themeDescriptions[id])}</Text></View>
            <Text style={s.check}>{selected ? "✓" : ""}</Text>
          </Pressable>;
          })}
        </View>)}
      </View>
      <View style={s.footer}><Text style={s.description}>{appInfo.appName}</Text><Text style={s.description}>{t("Version")} {appInfo.version}{appInfo.build ? ` · ${t("Build")} ${appInfo.build}` : ""}</Text><Text style={s.themeDescription}>{t(appInfo.environment)}</Text></View>
    </ScrollView>
  </SafeAreaView>;
}

const useStyles = defineStyles(({ colors: c }) => ({
  safe: { flex: 1, backgroundColor: c.bg },
  container: { width: "100%", maxWidth: Layout.contentWidth, alignSelf: "center", paddingHorizontal: Space.md, paddingTop: Space.sm, gap: Space.xs, paddingBottom: Space.xl },
  section: { color: c.text, fontFamily: Fonts.heading, fontSize: 22, fontWeight: "700", letterSpacing: -0.65, marginTop: 8, marginBottom: 4 },
  finish: { flexGrow: 1, maxWidth: "100%", minHeight: 88, padding: 14, gap: 12, borderRadius: Radius.card, borderWidth: 1.5 },
  finishHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sample: { width: 34, height: 13, borderRadius: 6 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: Space.sm },
  title: { color: c.text, fontFamily: Fonts.heading, fontSize: FontSize.title },
  heading: { color: c.text, fontFamily: Fonts.heading, fontSize: FontSize.screen },
  description: { color: c.textMuted, fontSize: FontSize.label, lineHeight: 21 },
  label: { color: c.textMuted, fontSize: FontSize.caption, fontWeight: "700", letterSpacing: 1, marginTop: Space.md },
  body: { color: c.text, fontSize: 16, letterSpacing: -0.3, fontWeight: "600" },
  centered: { textAlign: "center", padding: 4 },
  close: { minWidth: Layout.touchTarget, minHeight: Layout.touchTarget, borderRadius: Radius.round, backgroundColor: c.surface2, justifyContent: "center", alignItems: "center" },
  closeText: { color: c.text, fontSize: FontSize.section },
  modes: { flexDirection: "row", flexWrap: "wrap", gap: Space.xs },
  mode: { flexGrow: 1, maxWidth: "100%", alignItems: "center", justifyContent: "center", minHeight: Layout.touchTarget, backgroundColor: c.surface, borderRadius: Radius.control, borderWidth: 1, borderColor: c.border },
  selected: { borderColor: c.primary, backgroundColor: c.primarySoft },
  selectedText: { color: c.primary },
  themes: { gap: Space.xs },
  collection: { gap: Space.xs, marginBottom: Space.sm },
  collectionTitle: { color: c.text, fontFamily: Fonts.heading, fontSize: FontSize.subtitle, fontWeight: "600", marginBottom: Space.xxs },
  themeDescription: { color: c.textMuted, fontSize: FontSize.caption, lineHeight: 18, marginTop: Space.xxs },
  theme: { flexDirection: "row", alignItems: "center", gap: Space.sm, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: Radius.card, padding: Space.sm, minHeight: 60 },
  swatches: { flexDirection: "row", gap: Space.xxs },
  swatch: { width: 18, height: 18, borderRadius: Radius.round, borderWidth: 1 },
  grow: { flex: 1 },
  check: { color: c.primary, width: 24, fontSize: FontSize.section },
  destination: { flexDirection: "row", alignItems: "center", gap: Space.sm, minHeight: Layout.touchTarget, padding: Space.md, backgroundColor: c.surface, borderRadius: Radius.card, borderColor: c.border, borderWidth: 1 },
  footer: { alignItems: "center", paddingTop: Space.lg, gap: Space.xxs },
  pressed: { opacity: 0.75 },
}));
