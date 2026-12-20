import { Text, useWindowDimensions, View } from "react-native";
import { AppIcon } from "../../components/AppIcon";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { defineStyles, FontSize, Layout, Radius, Space } from "../../theme";
import { inputInches, isRounded, type Precision, type Result } from "../../utils/bending/bending";
import { tapePositions } from "../../utils/bending/presentation";
import { useMeasurementI18n } from "./measurementI18n";

// Both readings are tape positions. Editing always reopens the original input.
export function OffsetMarks({ result, precision, location, onEdit }: {
  result: Result; precision: Precision; location: string; onEdit: () => void;
}) {
  const { t } = useMeasurementI18n();
  const s = useStyles();
  const { width, height } = useWindowDimensions();
  const [first, second] = tapePositions(result, precision);
  const compact = height < 640;
  const mark = [s.mark, compact && s.compactMark];
  const longest = Math.max(first.length, second.length);
  const fontSize = Math.min(FontSize.title, Math.max(FontSize.body, (width / 2 - 42) / (longest * 0.58)));
  const measurement = [s.measurement, { fontSize, lineHeight: compact ? 26 : 30 }];
  const entered = isRounded(result.marks[0].at, precision) ? t(`Entered ${inputInches(location, precision)}`) : "";
  return <View style={[s.container, compact && s.compact]}>
    <View style={s.heading}>
      <Text style={s.label}>{t("MARKS FROM TIP")}</Text>
      {entered ? <Text style={s.label}>{entered}</Text> : null}
    </View>
    <View style={s.pair}>
      <Pressable accessibilityRole="button" accessibilityLabel={t("Edit First mark from tip")}
        accessibilityValue={{ text: first }} onPress={onEdit}
        style={[mark, s.editable]}>
        <View style={s.row}>
          <Text style={s.label}>{t("Mark 1")}</Text>
          <AppIcon name="right" size={16} />
        </View>
        <Text style={measurement}>{first}</Text>
      </Pressable>
      <View style={mark} accessible accessibilityLiveRegion="polite">
        <Text style={s.label}>{t("Mark 2")}</Text>
        <Text style={measurement}>{second}</Text>
      </View>
    </View>
  </View>;
}

const useStyles = defineStyles(({ colors: C }) => ({
  container: { paddingTop: Space.sm, gap: Space.xxs },
  compact: { paddingTop: Space.xxs },
  heading: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", columnGap: Space.xs },
  label: { color: C.textMuted, fontSize: FontSize.label, lineHeight: 20, flexShrink: 1 },
  pair: { flexDirection: "row", borderRadius: Radius.control, backgroundColor: C.surface, borderColor: C.border, borderWidth: 1 },
  mark: { flex: 1, minWidth: 0, minHeight: Layout.touchTarget, paddingVertical: Space.xs, paddingHorizontal: Space.sm },
  compactMark: { paddingVertical: Space.xxs },
  editable: { borderRightColor: C.border, borderRightWidth: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: Space.xxs },
  measurement: { color: C.primary, fontWeight: "600", fontVariant: ["tabular-nums"] },
}));
