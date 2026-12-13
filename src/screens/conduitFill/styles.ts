import { StyleSheet } from "react-native";
import { defineStyles, FontSize, Layout, Radius, Space } from "../../theme";
import { fillStyles } from "../../components/fillGuide/fillStyles";

export const useStyles = defineStyles(({ colors: c }) => ({
  ...fillStyles(c),
  choiceRow: { flexDirection: "row", gap: 6, marginTop: Space.sm },
  choice: {
    alignItems: "center", backgroundColor: c.surface, borderColor: c.border,
    borderRadius: Radius.control, borderWidth: StyleSheet.hairlineWidth,
    flex: 1, justifyContent: "center", minHeight: Layout.touchTarget, paddingVertical: Space.xs, paddingHorizontal: 2,
  },
  pvcChoice: { flex: 1.36 },
  choiceSelected: { backgroundColor: c.primarySoft, borderColor: c.primary, borderWidth: 1 },
  choiceText: { color: c.text, fontSize: FontSize.label, fontWeight: "600", letterSpacing: -0.3, textAlign: "center" },
  sizeChoiceText: { color: c.text, fontSize: FontSize.body, fontWeight: "600", textAlign: "center" },
  choiceTextSelected: { color: c.primary },
  expandedChoices: { flexDirection: "row", flexWrap: "wrap", gap: Space.xs, marginTop: Space.xs },
  expandedChoice: {
    alignItems: "center", backgroundColor: c.surface, borderColor: c.border,
    borderRadius: Radius.control, borderWidth: StyleSheet.hairlineWidth,
    minHeight: Layout.touchTarget, flex: 1, paddingHorizontal: Space.xs, justifyContent: "center",
  },
  smallExpandedChoice: { minWidth: 66, flex: 0 },
  expandedChoiceSelected: { borderColor: c.primary, backgroundColor: c.primarySoft, borderWidth: 1 },
  expandedChoiceText: { color: c.text, fontSize: FontSize.label, fontWeight: "600", textAlign: "center" },
  meterLimit: { backgroundColor: c.text, height: 15, top: -4, position: "absolute", width: 2, zIndex: 2 },
  meterLabels: { flexDirection: "row", flexWrap: "wrap", gap: Space.xs, justifyContent: "space-between", marginTop: 9 },
  meterLabel: { color: c.textMuted, fontSize: FontSize.label, fontWeight: "500" },
}));
