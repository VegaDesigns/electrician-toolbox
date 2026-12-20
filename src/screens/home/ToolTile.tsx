import { useId, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { AppIcon } from "../../components/AppIcon";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { ProBadge } from "../../components/ProBadge";
import { ToolArt } from "../../components/ToolArt";
import { useI18n } from "../../i18n";
import { useAppTheme } from "../../theme";
import { tools, type ToolId } from "../../toolbox";
import { useStyles } from "./styles";
import type { TileInfo } from "./useTileDetails";

type Shape = "feature" | "wide" | "half" | "grid" | "library" | "list";
type Props = {
  id: ToolId; info: TileInfo; shape: Shape; height?: number; compact: boolean;
  pro: boolean; locked: boolean; onPress: () => void;
};

function placement(id: ToolId, shape: Shape, width: number, height: number, clearance: number) {
  const hero = shape === "feature" && id === "bending";
  const broad = shape === "wide" || shape === "feature";
  const source = id === "bending" ? 1.55 : id === "job-board" ? 1.05
    : id === "workpad" || id === "panel-colors" ? (shape === "grid" ? 1.25 : 1.16) : 1;
  const w = Math.round(hero ? width * 1.03 : broad
    ? Math.min(width * (id === "bending" ? .72 : .56), height * 1.35)
    : Math.min(width * source, (height - clearance) * source * 1.36));
  const x = hero ? 0 : broad ? width - w * (id === "job-board" ? .87 : .90)
    : (width - w) / 2 + (id === "bending" ? 0 : width * .055);
  const y = hero ? height * .59 - w / 2 : broad ? (height - w) / 2 + (id === "job-board" ? w * .16 : w * .05)
    : Math.max(clearance - w * .02, height - w * (shape === "grid" ? .87 : .80));
  const top = !broad && id === "bending" ? (height + clearance - w) / 2 : y;
  const scaleY = hero && w > 0 ? Math.min(1, height * 1.46 / w) : shape === "grid" && id === "bending" ? 1.12 : 1;
  const rotate = id === "job-board" ? "-5deg" : id === "workpad" ? "2deg" : "0deg";
  return { size: Math.max(w, 1), style: { left: x, top, transform: [{ scaleY }, { rotate }] } };
}

function Artwork({ id, shape, clearance }: { id: ToolId; shape: Shape; clearance: number }) {
  const { theme: { colors: c, mode } } = useAppTheme();
  const gradient = "sheen" + useId().replace(/[^a-z0-9]/gi, "");
  const [size, measure] = useState({ width: 0, height: 0 });
  const art = placement(id, shape, size.width, size.height, clearance);
  return <View aria-hidden pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}
    onLayout={({ nativeEvent: { layout } }) => measure({ width: layout.width, height: layout.height })}>
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs><LinearGradient id={gradient} x1="0%" y1="0%" x2="40%" y2="100%">
        <Stop offset="0" stopColor={mode === "dark" ? c.surface2 : c.bg} stopOpacity={mode === "dark" ? 1 : .45} />
        <Stop offset=".48" stopColor={c.surface} stopOpacity=".25" />
        <Stop offset="1" stopColor={mode === "dark" ? c.bg : c.border} stopOpacity={shape === "feature" ? .72 : .35} />
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill={"url(#" + gradient + ")"} />
    </Svg>
    {size.width > 0 && <View style={[{ position: "absolute" }, art.style]}>
      <ToolArt id={id} size={art.size} />
    </View>}
  </View>;
}

export function ToolTile({ id, info, shape, height, compact, pro, locked, onPress }: Props) {
  const s = useStyles();
  const { theme: { colors } } = useAppTheme();
  const { t, language } = useI18n();
  const name = t(tools[id].name);
  const row = shape === "list";
  const broad = shape === "wide" || shape === "feature";
  const hero = shape === "feature" && id === "bending";
  const short = (height ?? 0) < 183;
  const small = compact || (language === "es" && !broad) || shape === "library";
  const detail = info.extra && (hero || row) ? info.detail + " · " + info.extra : info.detail;
  const [clearance, setClearance] = useState(62);
  const [hovered, setHovered] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={name + (pro ? ", PRO" : "")}
    accessibilityHint={locked ? t("See what Pro includes") : t("Opens {{title}}", { title: name })}
    accessibilityValue={{ text: [info.detail, info.extra, info.note].filter(Boolean).join(", ") }}
    onPress={onPress} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
    style={[s.tile, row ? s.listTile : { flex: 1, minHeight: height, padding: compact ? 11 : 14 }, hovered && s.hovered]}>
    {row ? <ToolArt id={id} size={52} /> : <Artwork id={id} shape={shape} clearance={clearance} />}
    <View style={[s.copy, row && s.grow, broad && !hero && s.wideCopy]} onLayout={event => setClearance(Math.ceil(event.nativeEvent.layout.height) + (compact ? 10 : 14))}>
      <Text style={[s.name, small && s.smallName, compact && s.tinyName]}>{name}</Text>
      <Text style={[s.detail, (small || row) && s.smallDetail, row && s.muted]}
        numberOfLines={row ? undefined : shape === "library" || id === "workpad" || (!broad && id === "bending") ? 2 : 1}>{detail}</Text>
      {info.note && (row || broad || !short) ? <Text numberOfLines={row ? undefined : 1} style={s.note}>{info.note}</Text> : null}
      {!row && pro && <ProBadge locked={locked} />}
    </View>
    {row && (pro ? <ProBadge locked={locked} /> : <AppIcon name="right" size={18} color={colors.textMuted} />)}
    {broad && info.progress != null && !compact && <View style={s.track}>
      <View style={[s.progress, { width: `${info.progress}%` }]} />
    </View>}
  </Pressable>;
}
