import { Layout, Space } from "../../theme/tokens";
import { defineStyles } from "../../theme";

export const useStyles = defineStyles(({ colors }) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    flexGrow: 1,
    width: "100%",
    maxWidth: Layout.contentWidth,
    alignSelf: "center",
    paddingHorizontal: Space.md,
    paddingTop: Space.xxs,
    paddingBottom: 18,
    gap: 8,
  },
  containerCompact: {
    paddingBottom: 10,
    gap: 7,
  },
}));
