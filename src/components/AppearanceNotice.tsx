import { Text, View } from "react-native";
import { useI18n } from "../i18n";
import { defineStyles, FontSize, Layout, Radius, Space, useAppTheme } from "../theme";
import { FeedbackPressable as Pressable } from "./FeedbackPressable";

export function AppearanceNotice() {
  const { error, retrySave, reloadFavorites } = useAppTheme();
  const { t } = useI18n();
  const s = useStyles();
  if (!error) return null;
  const message = error === "load" ? t("Couldn’t load appearance. Your saved settings are unchanged.")
    : error === "favorites" ? t("Favorites changed elsewhere. Save your edits to replace them, or load the saved favorites.")
    : t("Settings changed, but couldn’t be saved. Try saving again.");
  const action = error === "load" ? t("Retry loading") : error === "favorites" ? t("Save my favorites") : t("Save again");
  return <View style={s.notice}>
    <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={s.message}>{message}</Text>
    <View style={s.actions}>
      <Pressable accessibilityRole="button" onPress={retrySave} style={s.button}><Text style={s.label}>{action}</Text></Pressable>
      {error === "favorites" && <Pressable accessibilityRole="button" onPress={reloadFavorites} style={s.button}>
        <Text style={s.label}>{t("Load saved favorites")}</Text>
      </Pressable>}
    </View>
  </View>;
}

const useStyles = defineStyles(({ colors: c }) => ({
  notice: { padding: Space.sm, backgroundColor: c.errorSoft, borderRadius: Radius.card },
  message: { color: c.error, fontSize: FontSize.label, lineHeight: 21 },
  actions: { flexDirection: "row", flexWrap: "wrap", columnGap: Space.md },
  button: { minHeight: Layout.touchTarget, justifyContent: "center", maxWidth: "100%" },
  label: { color: c.error, fontSize: FontSize.label, fontWeight: "700", textDecorationLine: "underline" },
}));
