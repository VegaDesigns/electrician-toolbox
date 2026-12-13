import { memo, useId } from "react";
import { Platform } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { ReferenceColors, useAppTheme } from "../../theme";
import type { ConduitType } from "../../utils/conduitFill/conduitFill";
import type { BoxFamily } from "../../utils/boxFill/boxFill";

const steel = ReferenceColors.conduitSteel;
const hidden = Platform.OS === "web" ? { "aria-hidden": true as const } : { accessible: false };

/** Illustrations identify the selected hardware. Only the meter represents the fill. */
export const RacewayArt = memo(function RacewayArt({ type }: { type: ConduitType }) {
  const id = "raceway" + useId().replace(/[^a-z0-9]/gi, "");
  const { theme: { colors } } = useAppTheme();
  const plastic = type === "pvc40" || type === "pvc80";
  const finish = plastic
    ? [ReferenceColors.color6D8292, ReferenceColors.colorCBD8E0, ReferenceColors.color8DA3B3, ReferenceColors.color425967]
    : steel;
  const wall = type === "rmc" || type === "pvc80" ? 5 : type === "emt" ? 2.5 : 3.5;
  return (
    <Svg {...hidden} width={100} height={68} viewBox="0 0 124 84">
      <Defs>
        <LinearGradient id={id + "tube"} x1="0%" y1="0%" x2="0%" y2="100%">
          {finish.map((color, i) => (
            <Stop key={i} offset={i / (finish.length - 1)} stopColor={color} />
          ))}
        </LinearGradient>
        <LinearGradient id={id + "bore"} x1="10%" y1="100%" x2="80%" y2="0%">
          <Stop offset="0%" stopColor={steel[11]} />
          <Stop offset="31%" stopColor={steel[14]} />
          <Stop offset="66%" stopColor={steel[16]} />
          <Stop offset="100%" stopColor={ReferenceColors.color000} />
        </LinearGradient>
      </Defs>
      <G rotation={-18} origin="62,42">
        <Path d="M20 18H103a15 24 0 0 1 0 48H20Z" fill={`url(#${id}tube)`} stroke={steel[12]} strokeWidth={0.6} />
        {!plastic && type !== "emt" && Array.from({ length: 10 }, (_, n) => (
          <Path key={n} d={`M${86 + n * 2} 18a15 24 0 0 1 0 48`} fill="none" stroke={steel[16]} strokeWidth={1} opacity={0.65} />
        ))}
        <Path d="M62 18a15 24 0 0 1 0 48h5a15 24 0 0 0 0-48Z" fill={colors.primary} opacity={0.74} stroke={steel[15]} strokeWidth={0.7} />
        <Ellipse cx="20" cy="42" rx="15" ry="24" fill={`url(#${id}tube)`} stroke={steel[2]} strokeWidth={0.8} />
        <Ellipse cx="20" cy="42" rx={15 - wall * 0.625} ry={24 - wall} fill={`url(#${id}bore)`} stroke={steel[13]} strokeWidth={1} />
      </G>
    </Svg>
  );
});

export const BoxArt = memo(function BoxArt({ family }: { family: BoxFamily }) {
  const id = "box" + useId().replace(/[^a-z0-9]/gi, "");
  const device = family === "three-two-device";
  const face = family === "four-octagon"
    ? "M31 7H55L73 25V49L55 67H31L13 49V25Z"
    : device ? "M23 7H63V67H23Z" : "M13 7H73V67H13Z";
  const metal = `url(#${id}metal)`;
  return (
    <Svg {...hidden} width={88} height={74} viewBox="0 0 100 84">
      <Defs>
        <LinearGradient id={id + "metal"} x1="5%" y1="5%" x2="90%" y2="90%">
          <Stop offset="0%" stopColor={steel[12]} />
          <Stop offset="25%" stopColor={steel[9]} />
          <Stop offset="48%" stopColor={steel[19]} />
          <Stop offset="78%" stopColor={steel[18]} />
          <Stop offset="100%" stopColor={steel[3]} />
        </LinearGradient>
        <LinearGradient id={id + "wall"} x1="0%" y1="0%" x2="10%" y2="100%">
          <Stop offset="0%" stopColor={steel[13]} />
          <Stop offset="44%" stopColor={steel[19]} />
          <Stop offset="96%" stopColor={steel[14]} />
        </LinearGradient>
      </Defs>
      <G rotation={-10} origin="44,40" scale={family === "four-eleven" ? 1.04 : 0.94}>
        <Path d={face} transform="translate(12 9)" fill={`url(#${id}wall)`} stroke={steel[13]} strokeWidth={3} strokeLinejoin="round" />
        <Path d={face} transform="translate(6 4.5)" fill={steel[12]} stroke={`url(#${id}wall)`} strokeWidth={10} strokeLinejoin="round" />
        <Path d={face} fill={steel[0]} stroke={metal} strokeWidth={3} strokeLinejoin="round" />
        <Path d={face} scale={0.87} origin="43,37" fill={metal} stroke={steel[13]} strokeWidth={1.6} strokeLinejoin="round" />
        {[[43,37], [43,18], [43,56], ...(!device ? [[24,37],[62,37]] : [])].map(([x,y],i) => (
          <G key={i}>
            <Circle cx={x} cy={y} r={i === 0 ? 10 : 6.7} fill={metal} stroke={steel[13]} strokeWidth={1} />
            <Circle cx={x} cy={y} r={i === 0 ? 8 : 5.3} fill="none" stroke={steel[6]} strokeWidth={0.7} />
          </G>
        ))}
        <Rect x="36" y="5" rx="1" width="14" height="6" fill={metal} />
        <Rect x="36" y="63" rx="1" width="14" height="6" fill={metal} />
        <Circle cx="43" cy="8" r="1.8" fill={steel[16]} />
        <Circle cx="43" cy="66" r="1.8" fill={steel[16]} />
      </G>
    </Svg>
  );
});
