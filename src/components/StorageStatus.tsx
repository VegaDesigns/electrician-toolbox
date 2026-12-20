import { Text, View } from "react-native";
import { FeedbackPressable as Pressable } from "./FeedbackPressable";
import { defineStyles, Space, FontSize, Layout, Radius } from "../theme";
import { useI18n } from "../i18n";

export function StorageStatus({ state, onRetry, label = "Settings" }: {
  state: { ready: boolean; loading: boolean; saving: boolean; error: "load" | "save" | null };
  onRetry: () => unknown; label?: string;
}) {
  const s = useStyles();
  const { t } = useI18n();
  if (state.ready && !state.error) {
    // A saving banner used to move every control by 45px between taps.
    // Draw the progress mark along the header edge without taking layout space.
    return state.saving ? <View pointerEvents="none" style={s.progressAnchor}>
      <View accessible accessibilityRole="progressbar" accessibilityLiveRegion="polite"
        accessibilityLabel={t("Saving…")} style={s.progress} />
    </View> : null;
  }
  return <View style={s.box}>
    <Text accessibilityRole={state.error ? "alert" : undefined} accessibilityLiveRegion="polite" style={[s.text, !!state.error && s.error]}>
      {state.error === "load" ? t("{{label}} couldn't be loaded. Your saved data is unchanged.", { label: t(label) })
        : state.error === "save" ? t("Changes aren't saved on this device. Retry saving.")
          : t("Loading {{label}}…", { label: t(label).toLowerCase() })}
    </Text>
    {state.error && <Pressable accessibilityRole="button" onPress={() => { void onRetry(); }} style={s.button}>
      <Text style={s.link}>{t(state.error === "load" ? "Retry loading" : "Retry saving")}</Text>
    </Pressable>}
  </View>;
}
const useStyles = defineStyles(({ colors: c }) => ({
  progressAnchor: { alignSelf: "center", height: 0, width: "100%", maxWidth: Layout.contentWidth },
  progress: { position: "absolute", bottom: 0, width: "100%", height: 3, backgroundColor: c.primary },
  box: { padding: Space.sm, gap: Space.xs, width: "100%", maxWidth: Layout.contentWidth, alignSelf: "center" },
  text: { color: c.textMuted, fontSize: FontSize.label, lineHeight: 21 },
  error: { color: c.error },
  button: { minHeight: Layout.touchTarget, borderRadius: Radius.control, backgroundColor: c.surface2, alignItems: "center", justifyContent: "center", paddingHorizontal: Space.md },
  link: { color: c.primary, fontSize: FontSize.body },
}));
