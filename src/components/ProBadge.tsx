import { Text, View } from "react-native";
import { useAppTheme, defineStyles, FontSize, Radius, Space } from "../theme";
import { AppIcon } from "./AppIcon";

/** Decorative label; its parent announces Pro without implying that the control is disabled. */
export function ProBadge({ locked = false }: { locked?: boolean }) {
  const styles = useStyles();
  const { theme: { colors } } = useAppTheme();
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={styles.badge}>
    {locked ? <AppIcon name="lock" size={12} color={colors.primary} /> : null}
    <Text style={styles.label}>Pro</Text>
  </View>;
}

const useStyles = defineStyles(({ colors }) => ({
  badge: {
    alignSelf: "flex-start", alignItems: "center", flexDirection: "row", flexShrink: 0,
    gap: Space.xxs, paddingHorizontal: Space.xs, paddingVertical: Space.xxs,
    borderRadius: Radius.round, backgroundColor: colors.primarySoft,
  },
  label: { color: colors.primary, fontSize: FontSize.caption, fontWeight: "700", lineHeight: 16 },
}));
