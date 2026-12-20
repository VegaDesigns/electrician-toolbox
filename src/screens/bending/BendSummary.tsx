import { View, Text, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "../../components/AppIcon";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { Layout, useAppTheme } from "../../theme";
import { useMeasurementI18n } from "./measurementI18n";
import { usePreviewStyles } from "./previewStyles";

type Props = {
  title: string;
  compactTitle?: string;
  value: string;
  detail?: string;
  copied: boolean;
  onCopy: () => void;
};

export function BendSummary({ title, compactTitle, value, detail, copied, onCopy }: Props) {
  const { t } = useMeasurementI18n();
  const { theme: { colors } } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const s = usePreviewStyles();
  // Leave room for the two tape readings and the clearance reminder on short phones.
  const inline = !!compactTitle && height - insets.top - insets.bottom < 640;
  const available = Math.min(width, Layout.contentWidth) - 96 - (inline ? 100 : 0);
  const size = Math.max(inline ? 18 : 24, Math.min(inline ? 36 : height < 700 ? 60 : 82, available / (value.length * 0.58)));
  return <View style={s.summary}>
    {!inline && <Text style={s.summaryTitle}>{title}</Text>}
    <View style={s.resultRow}>
      {inline && <Text style={s.inlineTitle}>{compactTitle}</Text>}
      <Text style={[s.calculation, inline && s.inlineValue, { fontSize: size, letterSpacing: -size * 0.055 }]}
        adjustsFontSizeToFit numberOfLines={inline ? undefined : 1} minimumFontScale={0.64} maxFontSizeMultiplier={1.2}
        accessibilityLiveRegion="polite">{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t(copied ? "Copied result" : "Copy result")}
        onPress={onCopy} style={({ pressed }) => [s.copy, { opacity: pressed ? 0.7 : 1 }]}>
        {copied ? <Text style={s.copyText}>✓</Text> : <AppIcon name="copy" size={27} color={colors.primary} />}
      </Pressable>
    </View>
    {detail ? <Text style={s.legend}>{detail}</Text> : null}
  </View>;
}
