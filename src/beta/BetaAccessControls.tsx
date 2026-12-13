import { Text, View } from "react-native";
import { useI18n } from "../i18n";
import { FeedbackPressable as Pressable } from "../components/FeedbackPressable";
import { defineStyles, FontSize, Layout, Radius, Space } from "../theme";
import { useBetaAccess } from "./BetaAccessProvider";
import type { BetaAccessMode } from "./fieldTestAccess";

export function BetaAccessControls({ onModeSelected }: { onModeSelected?: (mode: BetaAccessMode) => void } = {}) {
  const beta = useBetaAccess();
  const { language } = useI18n();
  const s = useStyles();
  const copy = (en: string, es: string) => language === "es" ? es : en;
  if (!beta.enabled) return null;
  return <View style={s.card}>
    <Text accessibilityRole="header" style={s.title}>{copy("Field-test access", "Acceso de prueba de campo")}</Text>
    <Text style={s.body}>{copy("Switch between the Free and Pro experience. No real purchase or subscription is created.", "Cambia entre las experiencias Gratis y Pro. No se crea ninguna compra ni suscripción real.")}</Text>
    <View style={s.options}>
      {(["free", "pro"] as const).map(mode => <Pressable key={mode} accessibilityRole="button"
        accessibilityState={{ selected: beta.mode === mode }}
        onPress={() => { beta.setMode(mode); onModeSelected?.(mode); }} style={[s.option, beta.mode === mode && s.selected]}>
        <Text style={s.title}>{copy(mode === "pro" ? "Test Pro" : "Test Free", mode === "pro" ? "Pro de prueba" : "Gratis de prueba")}{beta.mode === mode ? " ✓" : ""}</Text>
      </Pressable>)}
    </View>
    <Text style={s.caption}>{copy("Your saved work stays available in both modes. This setting does not change any real subscription.", "Tu trabajo guardado sigue disponible en ambos modos. Esta opción no cambia ninguna suscripción real.")}</Text>
    {beta.persistenceError ? <Text accessibilityRole="alert" style={s.caption}>{copy("The mode works for this session, but could not be remembered for next time.", "El modo funciona en esta sesión, pero no se pudo guardar para la próxima vez.")}</Text> : null}
  </View>;
}
const useStyles = defineStyles(({ colors: c }) => ({
  card: { gap: Space.sm, padding: Space.md, borderWidth: 1, borderColor: c.primary, borderRadius: Radius.card, backgroundColor: c.primarySoft },
  title: { color: c.text, fontSize: FontSize.body, fontWeight: "600" },
  body: { color: c.text, fontSize: FontSize.label, lineHeight: 21 },
  caption: { color: c.textMuted, fontSize: FontSize.caption, lineHeight: 18 },
  options: { flexDirection: "row", gap: Space.sm },
  option: { flex: 1, minHeight: Layout.touchTarget, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.border, borderRadius: Radius.control, padding: Space.sm, backgroundColor: c.surface },
  selected: { borderColor: c.primary, backgroundColor: c.surface2 },
}));
