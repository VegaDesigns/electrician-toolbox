import { FeedbackPressable } from "./FeedbackPressable";
import { AppIcon, type IconName } from "./AppIcon";
import { defineStyles, Layout, Radius, useAppTheme } from "../theme";
import { useI18n } from "../i18n";

export function IconButton({ icon, label, onPress, disabled = false }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const styles = useStyles();
  const { theme: { colors } } = useAppTheme();
  const { t } = useI18n();
  return <FeedbackPressable accessibilityRole="button" accessibilityLabel={t(label)} disabled={disabled} accessibilityState={{ disabled }} aria-disabled={disabled} onPress={onPress} style={[styles.button, disabled && styles.disabled]}>
    <AppIcon name={icon} size={24} color={icon === "history" || icon === "settings" ? colors.primary : colors.text} />
  </FeedbackPressable>;
}
const useStyles = defineStyles(() => ({
  button: { width: Layout.touchTarget, height: Layout.touchTarget, flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: Radius.round },
  disabled: { opacity: 0.45 },
}));
