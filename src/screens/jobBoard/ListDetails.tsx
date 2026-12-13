import { Platform, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { defineStyles, Radius, useAppTheme } from "../../theme";

const marks = {
  edit: "m15.5 5.5 3 3M4 20l4.5-1L20 7.5a2.12 2.12 0 0 0-3-3L5.5 16Z",
  delete: "M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  clipboard: "M9 5H5v16h14V5h-4M9 3h6v4H9ZM8.5 13l2.5 2.5 5-5",
  check: "m5 12 4.5 4.5L19 7",
  history: "M3 5v5h5M3.3 10A9 9 0 1 1 4 16M12 7v5l3 2",
  note: "M5 3h14v11l-6 7H5ZM13 21v-7h6M8 8h8M8 11h5",
};

/** Decorative vectors. Labels and checked state live on each surrounding control. */
export function ListMark({ name, size = 19, color }: { name: keyof typeof marks; size?: number; color?: string }) {
  const { theme: { colors } } = useAppTheme();
  return <Svg width={size} height={size} viewBox="0 0 24 24"
    {...(Platform.OS === "web" ? { "aria-hidden": true } : { accessible: false })}>
    <Path d={marks[name]} stroke={color ?? colors.primary} fill="none" strokeWidth={1.7}
      strokeLinejoin="round" strokeLinecap="round" />
  </Svg>;
}

export function ListCheck({ checked }: { checked: boolean }) {
  const s = useStyles();
  const { theme: { colors } } = useAppTheme();
  return <View style={[s.check, checked && s.checked]}>
    {checked ? <ListMark name="check" size={17} color={colors.inverseText} /> : null}
  </View>;
}

export function ListProgress({ percent }: { percent: number }) {
  const s = useStyles();
  return <View style={s.track}><View style={[s.fill, { width: `${percent}%` }]} /></View>;
}

const useStyles = defineStyles(({ colors }) => ({
  check: {
    width: 24, height: 24, borderRadius: Radius.round, borderWidth: 1.25, borderColor: colors.textMuted,
    alignItems: "center", justifyContent: "center",
  },
  checked: { backgroundColor: colors.action, borderColor: colors.action },
  track: { height: 6, backgroundColor: colors.surface2, borderRadius: Radius.round, overflow: "hidden" },
  fill: { height: 6, backgroundColor: colors.action, borderRadius: Radius.round },
}));
