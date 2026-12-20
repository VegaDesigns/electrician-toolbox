import { Space, Layout, FontSize, Radius, Fonts } from "../../theme/tokens";
import { defineStyles } from "../../theme";
import { StyleSheet } from "react-native";

export const NEARBY_GAP = Space.xs;

export const useStyles = defineStyles(({ colors: Colors }) => ({
  contentStack: { gap: Space.xs },
  spaciousStack: { gap: Space.sm },
  shortStack: { gap: 5 },
  editorFields: { gap: Space.md },
  resultAction: { minWidth: 60, minHeight: Layout.touchTarget, justifyContent: "center", alignItems: "center", paddingHorizontal: 10 },
  copyAction: {
    minHeight: Layout.touchTarget,
    minWidth: Layout.touchTarget,
    maxWidth: "33%",
    gap: Space.xxs,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: Radius.control,
  },
  copyCaption: { flexDirection: "row", alignItems: "center", gap: Space.xxs },
  copyActionText: { color: Colors.primary, fontSize: FontSize.caption, fontWeight: "600", flexShrink: 1 },
  paletteContext: { flex: 1, color: Colors.textMuted, fontSize: FontSize.label, lineHeight: 18 },
  storageNotice: { flexDirection: "row", alignItems: "center", backgroundColor: Colors.surface2, borderRadius: Radius.control, padding: 10, gap: 6 },
  storageText: { flex: 1, color: Colors.textMuted, fontSize: FontSize.caption, lineHeight: 19 },
  storageError: { color: Colors.error },
  deviceNote: { color: Colors.textMuted, fontSize: FontSize.caption, lineHeight: 18, marginTop: Space.sm, marginBottom: Space.xs },
  layoutGuide: { borderColor: Colors.border, borderWidth: 1, padding: 14, borderRadius: Radius.card, gap: Space.xs, marginVertical: 14 },
  layoutRows: { gap: Space.xs },
  layoutRow: { flexDirection: "row", gap: Space.md, alignItems: "center" },
  layoutNumbers: { color: Colors.text, fontSize: FontSize.body, fontWeight: "500", minWidth: 60 },
  safe: {
    backgroundColor: Colors.bg,
    flex: 1,
  },

  headerEyebrow: {
    color: Colors.textSubtle,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 1,
  },

  container: {
    alignSelf: "center",
    gap: Space.xs,
    maxWidth: Layout.contentWidth,
    paddingBottom: Space.xs,
    paddingHorizontal: Space.md,
    paddingTop: Space.xs,
    width: "100%",
  },

  paletteButton: {
    alignItems: "center",
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    borderRadius: Radius.card,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: 52,
    paddingHorizontal: Space.sm,
    paddingVertical: Space.xs,
    gap: Space.xs,
  },
  activePaletteName: {
    color: Colors.text,
    fontFamily: Fonts.heading,
    fontSize: FontSize.body,
    fontWeight: "600",
    letterSpacing: -0.3,
    maxWidth: "48%",
    fontVariant: ["tabular-nums"],
  },
  paletteSwatches: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 6,
  },
  paletteSwatch: {
    borderColor: Colors.borderStrong,
    borderRadius: Radius.round,
    borderWidth: 1,
    height: 17,
    marginLeft: -6,
    width: 17,
  },
  resultCard: {
    alignItems: "center",
    gap: Space.md,
    flexDirection: "row",
  },
  narrowResult: { gap: 6 },
  wrappedResult: { flexWrap: "wrap" },
  copyRow: { width: "100%", maxWidth: "100%", flexDirection: "row", gap: Space.sm },
  narrowResultBody: { paddingLeft: 6 },
  narrowResultText: { fontSize: 15 },
  circuitLine: {
    alignItems: "flex-start",
    justifyContent: "center",
    width: "32%",
  },
  circuitLabel: {
    color: Colors.textMuted,
    fontSize: FontSize.label,
    textTransform: "capitalize",
  },
  circuitNumber: {
    fontFamily: Fonts.heading,
    color: Colors.text,
    fontSize: FontSize.hero,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    letterSpacing: -1.8,
    maxWidth: "100%",
  },
  compactNumber: { fontSize: 44 },
  threeDigits: { fontSize: 34, letterSpacing: -0.8 },
  longNumber: { fontSize: 26, letterSpacing: -0.7 },
  overflowNumber: { fontSize: 20, letterSpacing: -0.4, color: Colors.error },
  expectedLabel: { color: Colors.textMuted, fontSize: FontSize.caption },
  emptyNumber: { color: Colors.textMuted },
  resultBody: {
    flex: 1, minWidth: 0, gap: Space.xxs, justifyContent: "center",
    borderLeftWidth: 1, borderLeftColor: Colors.border,
    paddingLeft: Space.sm, minHeight: 52,
  },
  colorHeroText: {
    color: Colors.text,
    fontFamily: Fonts.heading,
    fontSize: FontSize.section,
    fontWeight: "700",
    letterSpacing: -0.5,
    maxWidth: "100%",
  },
  phaseLabel: { color: Colors.textMuted, fontSize: 15, fontWeight: "500" },
  emptyDescription: {
    color: Colors.textMuted, flex: 1, fontSize: FontSize.body, lineHeight: 22,
    borderLeftWidth: 1, borderLeftColor: Colors.border, paddingLeft: Space.sm, paddingVertical: Space.xs,
  },

  nearbySection: { gap: Space.xxs },
  nearbyHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: Space.sm,
    justifyContent: "space-between",
    minHeight: 22,
  },
  sectionLabel: {
    color: Colors.textMuted,
    fontSize: FontSize.label,
    fontWeight: "500",
    textTransform: "capitalize",
  },
  swipeHint: { color: Colors.textMuted, fontSize: FontSize.caption, flexShrink: 1 },
  anchorAction: { flexDirection: "row", alignItems: "center", gap: Space.xxs, flexShrink: 1, minHeight: Layout.touchTarget },
  anchorText: { color: Colors.primary, fontSize: FontSize.label, fontWeight: "600" },
  nearbyViewport: { overflow: "hidden", width: "100%" },
  nearbyRow: { flexDirection: "row", gap: NEARBY_GAP },
  nearbyItem: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    borderRadius: Radius.control,
    borderWidth: 1,
    flexShrink: 0,
    gap: 3,
    minHeight: 58,
    paddingHorizontal: 2,
    paddingVertical: Space.xxs,
  },
  nearbyItemSelected: { backgroundColor: Colors.primarySoft, borderColor: Colors.primary },
  nearbyIdentity: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%" },
  nearbyCircuit: { color: Colors.text, fontSize: FontSize.body, fontVariant: ["tabular-nums"], fontWeight: "700", flexShrink: 1 },
  nearbyCircuitSelected: { color: Colors.primary },
  nearbyDot: { borderColor: Colors.borderStrong, borderRadius: 6, borderWidth: 1, height: 11, width: 11 },
  nearbyColor: { color: Colors.textMuted, fontSize: FontSize.caption, fontWeight: "500", maxWidth: "100%", textAlign: "center" },
  patternItem: { flex: 1 },
  patternPhase: { color: Colors.text, fontSize: FontSize.label, flexShrink: 1 },
  patternColor: { color: Colors.text, fontSize: 15, fontWeight: "600" },

  keypad: { gap: Space.xs },
  keypadRow: { flexDirection: "row", gap: Space.xs },
  key: {
    alignItems: "center",
    backgroundColor: Colors.key,
    borderColor: Colors.border,
    borderRadius: Radius.card,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
  },
  keyClear: { backgroundColor: Colors.keyUtility },
  keyUtility: { backgroundColor: Colors.keyUtility },
  keyText: { color: Colors.text, fontSize: FontSize.heading, fontVariant: ["tabular-nums"], fontWeight: "600" },
  keyClearText: { color: Colors.primary, fontSize: FontSize.body },
  keyUtilityText: { color: Colors.primary, fontSize: FontSize.section },
  keyEnter: {
    alignItems: "center",
    minHeight: Layout.touchTarget,
    backgroundColor: Colors.action,
    borderRadius: Radius.card,
    justifyContent: "center",
    paddingHorizontal: Space.md,
  },
  keyEnterText: { color: Colors.inverseText, fontSize: FontSize.subtitle, fontWeight: "600" },
  keyDisabled: { backgroundColor: Colors.keyUtility },
  keyDisabledText: { color: Colors.textMuted },
  keyPressed: { opacity: 0.8 },
  notice: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    lineHeight: 16,
    textAlign: "center",
  },
  pressed: { opacity: 0.8 },

  modalBackdrop: {
    backgroundColor: Colors.overlay,
    flex: 1,
    justifyContent: "flex-end",
  },

  modalDismiss: {
    flex: 1,
  },

  selectionSheet: {
    maxHeight: "88%",
    alignSelf: "center",
    backgroundColor: Colors.surface,
    borderColor: Colors.borderStrong,
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    borderWidth: 1,
    maxWidth: Layout.contentWidth,
    padding: Space.md,
    paddingBottom: 22,
    width: "100%",

  },

  advancedSheet: {
    maxHeight: "84%",
  },

  sheetHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
  },

  sheetEyebrow: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 0.9,
  },

  sheetTitle: { fontFamily: Fonts.heading,
    color: Colors.text,
    fontSize: FontSize.section,
    fontWeight: "500",
    marginTop: 2,
  },

  closeButton: {
    alignItems: "center",
    backgroundColor: Colors.surface3,
    borderColor: Colors.border,
    borderRadius: Radius.card,
    borderWidth: 1,
    height: 48,
    justifyContent: "center",
    minWidth: 60,
    paddingHorizontal: 10,
  },

  closeButtonText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  optionList: {
    gap: Space.xs,
  },

  paletteOptionList: {
    gap: 9,
  },

  paletteOption: {
    alignItems: "center",
    backgroundColor: Colors.surface2,
    borderColor: Colors.border,
    borderRadius: Radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: 13,
    minHeight: 72,
    padding: 13,

  },

  paletteOptionTitle: {
    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: "500",
  },

  savedLabel: {
    color: Colors.textSubtle,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 0.8,
    marginBottom: 7,
    marginTop: 14,
  },

  savedHeader: {
    alignItems: "flex-end",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },

  manageLink: { minHeight: 48,
    paddingHorizontal: 5,
    paddingVertical: 7,
  },

  manageLinkText: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 0.7,
  },

  differentColorsButton: {
    alignItems: "center",
    backgroundColor: Colors.surface3,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: 11,
    marginTop: 10,
    minHeight: 58,
    padding: 11,
  },

  differentColorsIcon: {
    color: Colors.primary,
    fontSize: FontSize.title,
    fontWeight: "500",
  },

  sheetNotice: {
    color: Colors.textSubtle,
    fontSize: FontSize.caption,
    lineHeight: 13,
    marginTop: 11,
    textAlign: "center",
  },

  detailsCard: {
    backgroundColor: Colors.surface2,
    borderColor: Colors.border,
    borderRadius: Radius.card,
    borderWidth: 1,
    overflow: "hidden",

  },

  detailRow: {
    alignItems: "center",
    borderBottomColor: Colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: Space.sm,
    minHeight: 43,
    paddingHorizontal: Space.sm,
    paddingVertical: Space.xs,
  },

  detailLabel: {
    color: Colors.textSubtle,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 0.8,
    width: 58,
  },

  detailValue: {
    color: Colors.text,
    flex: 1,
    fontSize: FontSize.caption,
    fontWeight: "500",
    textAlign: "right",
  },

  option: {
    alignItems: "center",
    backgroundColor: Colors.surface2,
    borderColor: Colors.border,
    borderRadius: Radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: 11,
    minHeight: 62,
    padding: 11,
  },

  optionSelected: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primaryMuted,
  },
  proChoiceLocked: { backgroundColor: Colors.surface2, borderColor: Colors.borderStrong },
  proChoiceAvailable: { backgroundColor: Colors.surface },
  proChoiceTitleRow: { flexDirection: "row", alignItems: "center", gap: Space.xs },
  proChoiceTitle: { flex: 1, minWidth: 0 },
  proActionRow: { width: "100%", flexDirection: "row", alignItems: "center", gap: Space.xs, paddingHorizontal: Space.sm, paddingVertical: Space.xs },
  proActionText: { color: Colors.text },

  optionSwatches: {
    flexDirection: "row",
  },

  optionSwatch: {
    borderColor: Colors.border,
    borderRadius: Radius.small,
    borderWidth: 1,
    height: 28,
    marginLeft: -5,
    width: 18,
  },

  optionCopy: {
    flex: 1,
    minWidth: 0,
  },

  panelId: { color: Colors.primary, fontSize: FontSize.label, fontWeight: "600" },
  reviewLabel: { color: Colors.error, fontSize: FontSize.label, fontWeight: "600", marginTop: 3 },

  optionTitle: {
    color: Colors.text,
    fontSize: FontSize.label,
    fontWeight: "500",
  },

  optionDescription: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    marginTop: 3,
  },

  optionCheck: {
    color: Colors.primary,
    fontSize: FontSize.subtitle,
    fontWeight: "500",
  },

  customOptionIcon: {
    alignItems: "center",
    backgroundColor: Colors.surface3,
    borderRadius: Radius.control,
    height: 35,
    justifyContent: "center",
    width: 35,
  },

  customOptionIconText: {
    color: Colors.primary,
    fontSize: FontSize.section,
    fontWeight: "500",
  },

  addPresetButton: {
    alignItems: "center",
    backgroundColor: Colors.action,
    borderColor: Colors.primary,
    borderRadius: Radius.card,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: 11,
    minHeight: 52,

  },

  addPresetButtonText: {
    color: Colors.inverseText,
    fontSize: FontSize.label,
    fontWeight: "500",
  },

  managePresetButton: {
    alignItems: "center",
    borderColor: Colors.border,
    borderRadius: Radius.card,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: Space.xs,
    minHeight: 48,
  },

  managePresetButtonText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  editorSafe: {
    backgroundColor: Colors.bg,
    flex: 1,
  },

  editorHeader: {
    alignItems: "center",
    gap: Space.xs,
    alignSelf: "center",
    borderBottomColor: Colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    maxWidth: Layout.contentWidth,
    minHeight: 58,
    paddingHorizontal: Space.md,
    width: "100%",
  },

  cancelButton: { minHeight: 48,
    backgroundColor: Colors.surface2,
    borderColor: Colors.border,
    borderRadius: Radius.control,
    borderWidth: 1,
    paddingHorizontal: Space.sm,
    paddingVertical: 10,
  },

  cancelButtonText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  editorHeaderCopy: {
    alignItems: "flex-end",
    flex: 1,
  },

  editorTitle: {
    color: Colors.text,
    textAlign: "right",
    fontSize: FontSize.section,
    fontWeight: "500",
  },

  editorContainer: {
    alignSelf: "center",
    gap: Space.sm,
    maxWidth: Layout.contentWidth,
    padding: Space.md,
    width: "100%",
  },

  editorIntro: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    borderRadius: Radius.large,
    borderWidth: 1,
    padding: 15,

  },

  editorIntroTitle: {
    color: Colors.text,
    fontSize: FontSize.subtitle,
    fontWeight: "500",
  },

  editorIntroText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    lineHeight: 18,
    marginTop: 5,
  },

  field: {
    gap: 5,
  },

  fieldLabelRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    minHeight: 25,
  },

  fieldDoneButton: {
    alignItems: "center",
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primaryMuted,
    borderRadius: Radius.control,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 9,
  },

  fieldDoneText: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 0.6,
  },

  fieldLabel: {
    color: Colors.textSubtle,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 0.8,
    marginLeft: 3,
  },

  fieldInput: {
    backgroundColor: Colors.surface2,
    borderColor: Colors.border,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderTopColor: Colors.border,
    borderBottomColor: Colors.border,

    color: Colors.text,
    fontSize: FontSize.body,
    fontWeight: "500",
    minHeight: 50,
    paddingHorizontal: 14,
  },

  colorSectionLabel: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 0.9,
    marginTop: 5,
  },

  colorSectionHelp: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    lineHeight: 16,
    marginTop: -6,
  },

  colorValidationError: {
    backgroundColor: Colors.errorSoft,
    borderColor: Colors.error,
    borderRadius: Radius.control,
    borderWidth: 1,
    color: Colors.error,
    fontSize: FontSize.caption,
    fontWeight: "500",
    lineHeight: 16,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },

  colorFields: {
    gap: 10,
  },

  choiceSection: {
    gap: 6,
  },

  choiceGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },

  choiceChip: {
    alignItems: "center",
    maxWidth: "100%",
    backgroundColor: Colors.surface2,
    borderColor: Colors.border,
    borderRadius: Radius.control,
    borderWidth: 1,
    flexDirection: "row",
    gap: 7,
    minHeight: 48,
    paddingHorizontal: Space.sm,
  },

  choiceChipSelected: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },

  choiceChipText: {
    color: Colors.textMuted,
    flexShrink: 1,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  choiceChipTextSelected: {
    color: Colors.text,
  },

  choiceCheck: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  colorChoiceSection: {
    backgroundColor: Colors.surface2,
    borderColor: Colors.border,
    borderRadius: Radius.card,
    borderWidth: 1,
    gap: Space.xs,
    overflow: "hidden",
    padding: 11,
  },

  colorChoiceHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },

  colorChoiceValue: {
    color: Colors.text,
    flexShrink: 1,
    textAlign: "right",
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  colorChipRow: {
    gap: 7,
    paddingRight: 2,
  },

  colorChip: {
    alignItems: "center",
    backgroundColor: Colors.key,
    borderColor: Colors.border,
    borderRadius: Radius.control,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 9,
  },

  colorChipSelected: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },

  colorChipUnavailable: {
    opacity: 0.28,
  },

  colorChipDot: {
    borderColor: Colors.border,
    borderRadius: Radius.small,
    borderWidth: 1,
    height: 15,
    width: 15,
  },

  colorChipText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  colorChipTextSelected: {
    color: Colors.text,
  },

  colorChipTextUnavailable: {
    textDecorationLine: "line-through",
  },

  colorChipCheck: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  presetSummary: {
    backgroundColor: Colors.surface,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.card,
    borderWidth: 1,
    padding: 14,

  },

  presetSummaryLabel: {
    color: Colors.primary,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 0.8,
  },

  presetSummaryName: {
    color: Colors.text,
    fontSize: FontSize.subtitle,
    fontWeight: "500",
    marginTop: Space.xxs,
  },

  presetSummaryMeta: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: "500",
    marginTop: 2,
  },

  presetSummaryColors: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Space.xs,
    marginTop: 11,
  },

  presetSummaryColor: {
    alignItems: "center",
    maxWidth: "100%",
    flexDirection: "row",
    gap: 5,
  },

  summaryDot: {
    borderColor: Colors.border,
    borderRadius: 6,
    borderWidth: 1,
    height: 11,
    width: 11,
  },

  presetSummaryColorText: {
    color: Colors.text,
    flexShrink: 1,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  presetSummarySupport: {
    color: Colors.textSubtle,
    fontSize: FontSize.caption,
    marginTop: 9,
  },

  saveButton: {
    alignItems: "center",
    backgroundColor: Colors.action,
    borderColor: Colors.primary,
    borderRadius: Radius.card,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: Space.xxs,
    minHeight: 54,

  },

  saveButtonDisabled: {
    backgroundColor: Colors.surface3,
    borderColor: Colors.border,
    opacity: 0.55,
  },

  saveButtonText: {
    color: Colors.inverseText,
    fontSize: FontSize.label,
    fontWeight: "500",
  },

  manageContainer: {
    alignSelf: "center",
    gap: 10,
    maxWidth: Layout.contentWidth,
    padding: Space.md,
    width: "100%",
  },

  manageIntro: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    lineHeight: 18,
    marginBottom: 2,
  },

  managePresetCard: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    borderRadius: Radius.card,
    borderWidth: 1,
    gap: 11,
    padding: 13,

  },

  managePresetInfo: {
    alignItems: "center",
    flexDirection: "row",
    gap: 11,
  },

  manageActions: {
    flexDirection: "row",
    gap: Space.xs,
  },

  editPresetButton: {
    alignItems: "center",
    backgroundColor: Colors.surface3,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.control,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
  },

  editPresetButtonText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  deletePresetButton: {
    alignItems: "center",
    backgroundColor: Colors.errorSoft,
    borderColor: Colors.error,
    borderRadius: Radius.control,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
  },

  deletePresetButtonText: {
    color: Colors.error,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  confirmBackdrop: {
    alignItems: "center",
    backgroundColor: Colors.overlay,
    flex: 1,
    justifyContent: "center",
    padding: 22,
  },

  confirmCard: {
    backgroundColor: Colors.surface,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.large,
    borderWidth: 1,
    maxHeight: "95%",
    maxWidth: 390,
    padding: 18,
    width: "100%",
  },

  confirmContent: { flexGrow: 0, flexShrink: 1 },

  confirmEyebrow: {
    color: Colors.error,
    fontSize: FontSize.caption,
    fontWeight: "500",
    letterSpacing: 0.8,
  },

  confirmTitle: {
    color: Colors.text,
    fontSize: FontSize.section,
    fontWeight: "500",
    marginTop: 5,
  },

  confirmText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    lineHeight: 18,
    marginTop: 7,
  },

  confirmActions: {
    flexDirection: "row",
    gap: 9,
    marginTop: 17,
  },

  confirmCancelButton: {
    alignItems: "center",
    backgroundColor: Colors.surface3,
    borderColor: Colors.border,
    borderRadius: Radius.control,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
  },

  confirmCancelText: {
    color: Colors.text,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  confirmDeleteButton: {
    alignItems: "center",
    backgroundColor: Colors.keyDanger,
    borderColor: Colors.error,
    borderRadius: Radius.control,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
  },

  confirmDeleteText: {
    color: Colors.error,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },
}));
