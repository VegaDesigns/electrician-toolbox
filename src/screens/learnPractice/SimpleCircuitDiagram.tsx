import { Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Defs, Line, Marker, Path, Rect, Text as SvgText } from "react-native-svg";
import { useI18n } from "../../i18n";
import { defineStyles, FontSize, Radius, Space, useAppTheme } from "../../theme";
import { simpleCircuitCurrent, type SimpleCircuitState } from "../../utils/learnPractice/simpleCircuit";

const grid = [
  ...Array.from({ length: 16 }, (_, i) => `M${10 + 20 * i} 0v220`),
  ...Array.from({ length: 11 }, (_, i) => `M0 ${10 + 20 * i}h320`),
].join(" ");

export function SimpleCircuitDiagram({ state, intro = false }: { state: SimpleCircuitState; intro?: boolean }) {
  const { language } = useI18n();
  const { theme: { colors } } = useAppTheme();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const compact = height < 740;
  const diagramHeight = compact ? 180 : height < 820 ? 200 : 224;
  const es = language === "es";
  const pick = (en: string, spanish: string) => es ? spanish : en;
  const amps = Number(simpleCircuitCurrent(state).toFixed(3));
  const current = state.hideCurrent ? "?" : String(amps);
  const voltage = state.hideVoltage ? "?" : String(state.voltage);
  const label = `${pick("Ideal DC model", "Modelo ideal de CC")}. ${voltage} V. ${state.resistance} Ω. ${pick(state.open ? "Open switch" : "Closed switch", state.open ? "Interruptor abierto" : "Interruptor cerrado")}. ${pick("Current", "Corriente")}: ${current} A.`;
  const stroke = colors.primary;
  const wire = { stroke, strokeWidth: 3.5, fill: "none" as const, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const labelProps = { fill: colors.text, fontSize: 16, fontWeight: "500" } as const;

  return (
    <View style={[styles.scene, compact && styles.compactScene]}>
      <View accessible accessibilityRole="image" accessibilityLabel={label}>
        <Svg width="100%" height={diagramHeight} viewBox="0 0 320 220" aria-hidden>
          <Defs>
            <Marker id="simple-circuit-arrow" viewBox="0 0 10 10" refX={8} refY={5} markerWidth={5} markerHeight={5} orient="auto">
              <Path d="M0 0L10 5L0 10Z" fill={stroke} />
            </Marker>
          </Defs>
          <Path d={grid} fill="none" stroke={colors.textMuted} strokeWidth={0.6} opacity={0.16} />
          {state.alternate ? (
            <>
              <Path {...wire} d="M36 104V37H265V84 M265 138V183H179 M145 183H36V142" />
              <Rect x={21} y={104} width={30} height={38} rx={3} fill={colors.surface} stroke={stroke} strokeWidth={3} />
              <SvgText {...labelProps} x={62} y={130}>6 Ω</SvgText>
              <Line {...wire} x1={179} y1={166} x2={179} y2={200} />
              <Line {...wire} x1={145} y1={173} x2={145} y2={193} />
              <SvgText {...labelProps} x={189} y={175}>+</SvgText>
              <SvgText {...labelProps} x={123} y={175}>−</SvgText>
              <SvgText {...labelProps} x={153} y={146}>12 V</SvgText>
              <Circle cx={265} cy={84} r={3} fill={stroke} />
              <Circle cx={265} cy={138} r={3} fill={stroke} />
              <Path {...wire} d="M265 84L294 124" />
              <SvgText {...labelProps} x={168} y={72}>{pick("Open switch", "Abierto")}</SvgText>
            </>
          ) : (
            <>
              <Path {...wire} d="M44 103V42H120 M177 42H270V92 M270 146V180H44V130" />
              <Line {...wire} x1={27} y1={103} x2={61} y2={103} />
              <Line {...wire} x1={34} y1={130} x2={54} y2={130} />
              <SvgText {...labelProps} x={13} y={97}>+</SvgText>
              <SvgText {...labelProps} x={13} y={148}>−</SvgText>
              <Circle cx={120} cy={42} r={3} fill={stroke} />
              <Circle cx={177} cy={42} r={3} fill={stroke} />
              <Path {...wire} d={state.open ? "M120 42L163 16" : "M120 42H177"} />
              <Rect x={255} y={92} width={30} height={54} rx={4} fill={state.open ? colors.surface : colors.primarySoft} stroke={stroke} strokeWidth={3} />
              <SvgText {...labelProps} x={160} y={109}>{pick("Resistor", "Resistencia")}</SvgText>
              <SvgText {...labelProps} x={191} y={134}>{state.resistance} Ω</SvgText>
              <SvgText {...labelProps} x={100} y={69}>{pick(state.open ? "Open switch" : "Closed switch", state.open ? "Abierto" : "Cerrado")}</SvgText>
              <SvgText {...labelProps} x={25} y={208}>{voltage} V · {pick("battery", "batería")}</SvgText>
              {!state.open ? (
                <>
                  <Path {...wire} strokeWidth={3} d="M67 42H101" markerEnd="url(#simple-circuit-arrow)" />
                  <Path {...wire} strokeWidth={3} d="M235 180H193" markerEnd="url(#simple-circuit-arrow)" />
                </>
              ) : null}
              {state.equalCurrent ? (
                <>
                  <SvgText {...labelProps} x={65} y={29}>{amps} A</SvgText>
                  <SvgText {...labelProps} x={106} y={167}>{state.revealReturn ? `${amps} A` : "?"}</SvgText>
                </>
              ) : null}
            </>
          )}
        </Svg>
      </View>
      <View style={styles.readouts}>
        {intro ? <Text style={styles.readout}>{pick("Path", "Circuito")}: {pick(state.open ? "open" : "complete", state.open ? "abierto" : "completo")}</Text> : (
          <>
            <Text style={styles.readout}>{pick("Source", "Fuente")}: {voltage} V</Text>
            <Text style={styles.readout}>{pick("Current", "Corriente")}: {current} A</Text>
            {state.open && !state.hideCurrent ? <Text style={styles.readout}>{pick("Load", "Carga")}: 0 V</Text> : null}
          </>
        )}
      </View>
      <Text style={styles.model}>{pick("Ideal DC model · Fixed resistor · Diagram only", "Modelo ideal de CC · Resistencia fija · Solo esquema")}</Text>
    </View>
  );
}

const useStyles = defineStyles(({ colors }) => ({
  scene: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: Radius.card, padding: Space.sm, gap: Space.xs },
  compactScene: { padding: Space.xs, gap: Space.xxs },
  readouts: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: Space.xs, justifyContent: "center" },
  readout: { color: colors.text, fontSize: FontSize.body, fontWeight: "600", fontVariant: ["tabular-nums"], letterSpacing: -0.3, paddingHorizontal: Space.xxs, paddingVertical: Space.xxs },
  model: { color: colors.textMuted, fontSize: FontSize.caption, lineHeight: 18, textAlign: "center" },
}));
