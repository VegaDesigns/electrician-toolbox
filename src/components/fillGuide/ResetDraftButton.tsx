import { FeedbackPressable } from "../FeedbackPressable";
import { AppIcon } from "../AppIcon";
import { defineStyles, Layout, Radius } from "../../theme";

export function ResetDraftButton({ onPress, label }: { onPress: () => void; label: string }) {
  const styles = useStyles();
  return (
    <FeedbackPressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.button}>
      <AppIcon name="reset" color={styles.icon.color} size={23} />
    </FeedbackPressable>
  );
}

const useStyles = defineStyles(({ colors }) => ({
  button: { minHeight: Layout.touchTarget, minWidth: Layout.touchTarget, borderRadius: Radius.round, alignItems: "center", justifyContent: "center" },
  icon: { color: colors.primary },
}));
