import { useId } from "react";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { ReferenceColors as metal } from "../../theme";

const strands = [3, 4, 5, 4, 3].flatMap((count, row) =>
  Array.from({ length: count }, (_, col) => ({
    cx: 50 + (col - (count - 1) / 2) * 12,
    cy: 50 + (row - 2) * 10.4,
  })),
);

/** Only the jacket takes its color from the selected panel, never from the theme. */
export function ConductorEnd({ color, size }: { color: string; size: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const jacket = `jacket${id}`;
  const copper = `copper${id}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessible={false} aria-hidden>
      <Defs>
        <LinearGradient id={jacket} x1="25%" y1="0%" x2="75%" y2="100%">
          <Stop offset="0" stopColor={metal.colorF1F4F5} stopOpacity={0.55} />
          <Stop offset="0.21" stopColor={metal.colorF1F4F5} stopOpacity={0.11} />
          <Stop offset="0.4" stopColor={metal.colorF1F4F5} stopOpacity={0} />
          <Stop offset="0.88" stopColor={metal.color000} stopOpacity={0.35} />
          <Stop offset="1" stopColor={metal.colorF1F4F5} stopOpacity={0.12} />
        </LinearGradient>
        <LinearGradient id={copper} x1="20%" y1="0%" x2="75%" y2="100%">
          <Stop offset="0" stopColor={metal.colorB66F38} />
          <Stop offset="0.2" stopColor={metal.colorF1F4F5} />
          <Stop offset="0.43" stopColor={metal.colorE0A06B} />
          <Stop offset="0.76" stopColor={metal.colorB66F38} />
          <Stop offset="1" stopColor={metal.colorB66F38} stopOpacity={0.5} />
        </LinearGradient>
      </Defs>
      <Circle cx={50} cy={50} r={48} fill={color} stroke={metal.color8799A7} strokeWidth={1.7} />
      <Circle cx={50} cy={50} r={47} fill={`url(#${jacket})`} />
      <Circle cx={50} cy={50} r={31} fill={metal.color14171A} stroke={metal.color000} strokeOpacity={0.4} strokeWidth={2} />
      {strands.map((center, index) => (
        <Circle key={index} {...center} r={5.85} fill={`url(#${copper})`} />
      ))}
    </Svg>
  );
}
