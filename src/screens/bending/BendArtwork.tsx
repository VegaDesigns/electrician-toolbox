import React, { memo } from "react";
import { View } from "react-native";
import Svg, { Defs, Ellipse, G, LinearGradient, Path, Rect, Stop, Text } from "react-native-svg";
import { ReferenceColors, useAppTheme } from "../../theme";
import { inches, isRounded, type Bend, type Precision } from "../../utils/bending/bending";
import { useStyles } from "./suiteStyles";

// Separate from the marked, animated layout. This is a schematic of the
// finished shape. Only the calculator supplies the dimension shown on it.
const grid = Array.from({ length: 17 }, (_, i) => "M" + (i * 24 + 3) + " 0v208").join(" ") +
  Array.from({ length: 9 }, (_, i) => "M0 " + (i * 24 + 8) + "h390").join(" ");
const steel = ReferenceColors.conduitSteel;
type Band = { x: number; y: number };
type Shape = {
  path: (offset: number) => string;
  bands: Band[];
  ends?: Band[];
  measure: { x: number; y: number; span: number; horizontal?: boolean };
};
function profile(bend: Bend, angle: number, rise: number, radius: number): Shape {
  if (bend === "stub" || bend === "back") {
    const back = bend === "back";
    const left = back ? 90 : 142;
    const top = back ? 70 : 28;
    const bottom = 168, right = 300, corner = 48;
    return {
      path: o => {
        const r = corner - o;
        return `M${left + o} ${top} V${bottom - corner} A${r} ${r} 0 0 0 ${left + corner} ${bottom - o}` +
          (back ? ` H${right - corner} A${r} ${r} 0 0 0 ${right - o} ${bottom - corner} V${top}` : " H410");
      },
      ends: (back ? [left, right] : [left]).map(v => ({ x: v, y: top })),
      bands: [{ x: back ? right - corner - 12 : left + corner + 12, y: bottom }],
      measure: back ? { x: left - radius, y: 34, span: right - left + radius * 2, horizontal: true }
        : { x: 75, y: top, span: bottom - top + radius },
    };
  }

  // Offset the two arc radii in opposite directions to keep the projected
  // pipe wall parallel through each tangent. Saddle returns mirror the rise.
  const saddle = bend === "saddle3" || bend === "saddle4";
  const a = angle * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), tan = Math.tan(a);
  const corner = saddle ? 28 : 39;
  const target = Math.min(116, 54 + Math.log2(1 + rise) * 18);
  const bridge = bend === "saddle4" ? 62 : 0;
  const limit = saddle ? (300 - bridge) / 2 - 2 * corner * s : 204;
  const length = Math.min(limit, Math.max(24, (target - 2 * corner * (1 - c)) / tan));
  const dx = 2 * corner * s + length, h = 2 * corner * (1 - c) + length * tan;
  const x = saddle ? (390 - bridge) / 2 - dx : 193 - dx / 2, y = 104 + h / 2;
  const bands = [{ x: x - 16, y }, { x: saddle ? 390 - x + 16 : x + dx + 16, y: saddle ? y : y - h }];
  if (saddle) {
    bands.push({ x: 195 - bridge / 2, y: y - h });
    if (bridge) bands.push({ x: 195 + bridge / 2, y: y - h });
  }
  return {
    path: o => {
      const r = corner - o, inner = corner + o;
      const climb = `M-20 ${y - o} H${x} a${r} ${r} 0 0 0 ${r * s} ${-r * (1 - c)} l${length} ${-length * tan} a${inner} ${inner} 0 0 1 ${inner * s} ${-inner * (1 - c)}`;
      return climb + (saddle ? ` h${bridge} a${inner} ${inner} 0 0 1 ${inner * s} ${inner * (1 - c)} l${length} ${length * tan} a${r} ${r} 0 0 0 ${r * s} ${r * (1 - c)}` : "") + " H410";
    },
    bands,
    measure: { x: 348, y: y - h, span: h },
  };
}

type Props = { bend: Bend; size: number; angle: number; rise: number; precision: Precision; maxHeight?: number; target?: string };

export function BendGlyph({ bend }: { bend: Bend }) {
  const { theme: { colors } } = useAppTheme();
  const angle = bend === "box" ? 10 : bend === "saddle3" ? 30 : 45;
  const shape = profile(bend, angle, 6, 17);
  return <Svg width={36} height={26} viewBox="0 0 390 208" aria-hidden>
    {bend === "rolling" && <Path d={shape.path(0)} transform="translate(-40 -30)" stroke={colors.textMuted}
      strokeWidth={12} strokeDasharray="22 15" fill="none" />}
    <Path d={shape.path(0)} stroke={colors.primary} strokeWidth={27} fill="none" strokeLinecap="round" />
  </Svg>;
}

export const BendArtwork = memo(function BendArtwork({ bend, size, angle, rise, precision, maxHeight = 270, target }: Props) {
  const { theme: { colors: c } } = useAppTheme();
  const styles = useStyles();
  const radius = [14, 17, 19, 21][size] ?? 17;
  const { path, bands, ends, measure: { x, y, span, horizontal } } = profile(bend, angle, rise, radius);
  const label = target ?? ((isRounded(rise, precision) ? "≈ " : "") + inches(rise, precision));
  const fontSize = Math.min(22, 110 / label.length);
  const base = y + span;
  const cx = horizontal ? x + span / 2 : Math.min(x, 386 - fontSize * label.length * 0.32);
  const cy = horizontal ? y : span < 2 * (radius + 17) ? base + radius + 22 : y + span / 2;
  return <View style={[styles.art, { maxHeight: Math.min(270, maxHeight), pointerEvents: "none" }]} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width="100%" height="100%" viewBox="0 0 390 208" aria-hidden>
      <Defs>
        <LinearGradient id="bend-grid" x1="0%" y1="0%" x2="0%" y2="100%">
          {[0, .25, .75, 1].map((v, i) => <Stop key={i} offset={v} stopColor={c.textMuted} stopOpacity={i === 0 || i === 3 ? 0 : .16} />)}
        </LinearGradient>
        <LinearGradient id="bend-band" x1="0%" y1="0%" x2="0%" y2="100%">
          {steel.map((v, i) => <Stop key={i} offset={i / (steel.length - 1)} stopColor={v} />)}
        </LinearGradient>
      </Defs>
      <Path d={grid} stroke="url(#bend-grid)" strokeWidth={.8} fill="none" />
      <G fill="none">
        <Path d={path(0)} transform="translate(0 5)" stroke={ReferenceColors.color000} strokeOpacity={.13} strokeWidth={2 * radius + 4} />
        <Path d={path(0)} stroke={steel[0]} strokeWidth={2 * radius} />
        {steel.map((color, i) => <Path key={i} d={path(radius * (1 - 2 * i / (steel.length - 1)))}
          stroke={color} strokeWidth={2 * radius / (steel.length - 1) + 1} />)}
      </G>
      {ends?.map(v => <G key={v.x}>
        <Ellipse cx={v.x} cy={v.y} rx={radius + .5} ry={6} fill={steel[10]} />
        <Ellipse cx={v.x} cy={v.y} rx={radius - 2} ry={4.3} fill={steel[15]} />
      </G>)}
      {bands.map((band, i) => <G key={i} transform={`translate(${band.x} ${band.y - radius})`}>
        <Rect x={-3} width={6} height={2 * radius} fill={ReferenceColors.color101820} />
        <Rect x={-2} width={4} height={2 * radius} fill={c.primary} />
        <Rect x={-2} width={4} height={2 * radius} fill="url(#bend-band)" opacity={.32} />
      </G>)}
      {/* Rolling offsets use the sloped bending plane. BendPreview labels the true offset and roll together. */}
      {bend !== "rolling" && fontSize * maxHeight / 208 >= 12 && <G>
        <Path fill="none" stroke={c.primary} strokeWidth={1.5} d={horizontal
          ? `M${x} ${y - 9}v18 M${x + span} ${y - 9}v18 M${x} ${y}h${span}`
          : `M${x - 10} ${y}h20 M${x - 10} ${base}h20 M${x} ${y}v${span}`} />
        <Rect x={cx - fontSize * label.length * .315 - 3} y={cy - 15} width={fontSize * label.length * .63 + 6} height={30} fill={c.bg} rx={5} />
        <Text x={cx} y={cy + fontSize * .34} fontFamily="Arial" fontSize={fontSize} fontWeight="600" textAnchor="middle" fill={c.text}>{label}</Text>
      </G>}
    </Svg>
  </View>;
});
