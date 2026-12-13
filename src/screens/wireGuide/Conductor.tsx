import React, { useId } from "react";
import { Platform } from "react-native";
import Svg, { Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { ReferenceColors as metal } from "../../theme";
import type { ConductorMaterial } from "../../utils/wireGuide/ampacity";

// Decorative cutaway. Only the finish changes, never use the drawing as a scale.
export function Conductor({ material, width }: { material: ConductorMaterial; width: number }) {
  const key = useId().replace(/[^a-zA-Z0-9]/g, "");
  const jacket = `jacket${key}`;
  const strand = `strand${key}`;
  const face = `face${key}`;
  const copper = material === "copper";
  const base = copper ? metal.colorB66F38 : metal.color8E9FAB;
  const shine = copper ? metal.colorE0A06B : metal.colorD7DEE3;
  return (
    <Svg width={width} height={width * 0.53} viewBox="0 0 160 85"
      {...(Platform.OS === "web" ? { "aria-hidden": true } : { accessible: false })}>
      <Defs>
        <LinearGradient id={jacket} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={metal.color354552} />
          <Stop offset="13%" stopColor={metal.color758995} />
          <Stop offset="26%" stopColor={metal.color344653} />
          <Stop offset="54%" stopColor={metal.color14171A} />
          <Stop offset="86%" stopColor={metal.color000} />
          <Stop offset="100%" stopColor={metal.color354552} />
        </LinearGradient>
        <LinearGradient id={strand} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={base} />
          <Stop offset="23%" stopColor={shine} />
          <Stop offset="35%" stopColor={metal.colorF1F4F5} />
          <Stop offset="45%" stopColor={shine} />
          <Stop offset="80%" stopColor={base} />
          <Stop offset="100%" stopColor={metal.color14171A} />
        </LinearGradient>
        <LinearGradient id={face} x1="10%" y1="0%" x2="90%" y2="100%">
          <Stop offset="0%" stopColor={metal.colorF1F4F5} />
          <Stop offset="32%" stopColor={shine} />
          <Stop offset="100%" stopColor={base} />
        </LinearGradient>
      </Defs>
      <G transform="rotate(-14 85 43)">
        <Path d="M84 18H184V68H84Z" fill={`url(#${jacket})`} />
        <Ellipse cx={84} cy={43} rx={12} ry={25} fill={metal.color14171A} stroke={metal.color718A9B} />
        <Ellipse cx={84} cy={43} rx={9} ry={18} fill={metal.color000} />
        {Array.from({ length: 7 }, (_, index) => (
          <Rect key={index} x={20} y={26.55 + index * 4.7} width={64 + 8 * Math.sin(index * Math.PI / 6)} height={4.7}
            fill={`url(#${strand})`} opacity={1 - Math.max(0, index - 2) * 0.08} />
        ))}
        <Ellipse cx={20} cy={43} rx={8.8} ry={16.5} fill={metal.color0B1015} />
        {[3, 4, 5, 6, 5, 4, 3].map((count, i) => (
          <G key={i}>
            {Array.from({ length: count }, (_, j) => (
              <Ellipse key={j} cx={20 + (i - 3) * 2.42} cy={43 + (j - (count - 1) / 2) * 5.48}
                rx={1.34} ry={2.72} fill={`url(#${face})`} stroke={base} strokeWidth={0.34} />
            ))}
          </G>
        ))}
      </G>
    </Svg>
  );
}
