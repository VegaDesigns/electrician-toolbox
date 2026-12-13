import { Children, type PropsWithChildren } from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { defineStyles, Fonts, Layout, Space } from "../theme";

/** Every primary tool keeps navigation, title and optional actions in the same order. */
export function ScreenHeader({ children }: PropsWithChildren) {
  const styles = useStyles();
  return <View style={styles.header}>{children}{Children.toArray(children).length === 2 && <View style={styles.balance} />}</View>;
}
export function ScreenTitle({ children }: PropsWithChildren) {
  const { width } = useWindowDimensions();
  const styles = useStyles();
  return <Text accessibilityRole="header" style={[styles.title, width < 365 && styles.small]}>{children}</Text>;
}
const useStyles = defineStyles(({ colors: c }) => ({
  header: {
    alignItems: "center", alignSelf: "center", flexDirection: "row", gap: Space.xs,
    maxWidth: Layout.contentWidth, paddingHorizontal: 10, paddingVertical: 6, width: "100%",
  },
  balance: { width: Layout.touchTarget },
  title: { flex: 1, textAlign: "center", color: c.text, fontSize: 19, fontWeight: "600", fontFamily: Fonts.heading, letterSpacing: -0.55, paddingHorizontal: 3 },
  small: { fontSize: 18, letterSpacing: -0.4 },
}));
