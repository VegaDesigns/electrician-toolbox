import { router } from "expo-router";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FeedbackPressable as Pressable } from "../components/FeedbackPressable";
import { useI18n } from "../i18n";
import { defineStyles, FontSize, Layout, Space } from "../theme";
import { useBetaAccess } from "./BetaAccessProvider";

export function BetaAccessBanner() {
  const beta = useBetaAccess();
  const { language } = useI18n();
  const s = useStyles();
  if (!beta.enabled) return null;
  const spanish = language === "es";
  return <SafeAreaView edges={["bottom"]} style={s.safe}>
    <View style={s.row}>
      <View style={s.copy}>
        <Text style={s.title}>{spanish ? "PRUEBA DE CAMPO" : "FIELD TEST"}{" · "}{beta.isPro ? "Pro" : spanish ? "Gratis" : "Free"}</Text>
        <Text style={s.caption}>{spanish ? "Sin compras reales" : "No real purchases"}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={spanish ? "Cambiar modo de prueba" : "Change field-test mode"}
        onPress={() => router.navigate("/settings")} style={s.button}>
        <Text style={s.link}>{spanish ? "Cambiar" : "Switch"}</Text>
      </Pressable>
    </View>
  </SafeAreaView>;
}
const useStyles = defineStyles(({ colors: c }) => ({
  safe: { backgroundColor: c.primarySoft, borderTopWidth: 1, borderColor: c.primary },
  row: { width: "100%", maxWidth: Layout.contentWidth, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: Space.sm, paddingHorizontal: Space.md },
  copy: { flex: 1, gap: Space.xxs, paddingVertical: Space.xs },
  title: { color: c.text, fontSize: FontSize.caption, fontWeight: "700", letterSpacing: 0.4 },
  caption: { color: c.textMuted, fontSize: FontSize.caption },
  button: { minHeight: Layout.touchTarget, justifyContent: "center", paddingHorizontal: Space.sm },
  link: { color: c.primary, fontSize: FontSize.label, fontWeight: "600" },
}));
