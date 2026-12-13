import { View, Text, useWindowDimensions } from "react-native";
import { AppIcon } from "../../components/AppIcon";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { Layout, useAppTheme } from "../../theme";
import { useMeasurementI18n } from "./measurementI18n";
import { usePreviewStyles } from "./previewStyles";

type Props = {
  title: string;
  value: string;
  detail?: string;
  copied: boolean;
  onCopy: () => void;
};

export function BendSummary({ title, value, detail, copied, onCopy }: Props) {
  const { t } = useMeasurementI18n();
  const { theme: { colors } } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const s = usePreviewStyles();
  const available = Math.min(width, Layout.contentWidth) - 96;
  const size = Math.max(24, Math.min(height < 700 ? 60 : 82, available / (value.length * 0.58)));
  return <View style={s.summary}>
    <Text style={s.summaryTitle}>{title}</Text>
    <View style={s.resultRow}>
      <Text style={[s.calculation, { fontSize: size, letterSpacing: -size * 0.055 }]}
        adjustsFontSizeToFit numberOfLines={1} minimumFontScale={0.64} maxFontSizeMultiplier={1.2}
        accessibilityLiveRegion="polite">{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t(copied ? "Copied result" : "Copy result")}
        onPress={onCopy} style={({ pressed }) => [s.copy, { opacity: pressed ? 0.7 : 1 }]}>
        {copied ? <Text style={s.copyText}>✓</Text> : <AppIcon name="copy" size={27} color={colors.primary} />}
      </Pressable>
    </View>
    {detail ? <Text style={s.legend}>{detail}</Text> : null}
  </View>;
}
