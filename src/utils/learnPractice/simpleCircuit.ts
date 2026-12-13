import type { LearnPracticeText } from "./lessons";

const text = (en: string, es: string): LearnPracticeText => ({ en, es });

export const SIMPLE_CIRCUIT_LESSON = {
  id: "simple-circuit",
  title: text("How a simple circuit works", "Cómo funciona un circuito simple"),
  objective: text("Close the path, predict what changes and solve a new circuit.", "Cierra el circuito, predice qué cambia y resuelve un circuito nuevo."),
} as const;

export type SimpleCircuitState = Readonly<{
  voltage: number; resistance: number; open: boolean; alternate: boolean;
  equalCurrent: boolean; hideCurrent: boolean; hideVoltage: boolean; revealReturn: boolean;
}>;

export type SimpleCircuitStep = Readonly<{
  id: string; title: LearnPracticeText; prompt: LearnPracticeText;
  choices: readonly LearnPracticeText[]; correct: number;
  success: LearnPracticeText; retry: LearnPracticeText; detail: LearnPracticeText;
  formula?: string; state?: Partial<SimpleCircuitState>; after?: Partial<SimpleCircuitState>;
}>;

export const SIMPLE_CIRCUIT_STEPS: readonly SimpleCircuitStep[] = [
  {
    id: "complete-path", title: text("Make it run", "Haz que funcione"),
    prompt: text("The load is off. Complete the path.", "La carga está apagada. Completa el circuito."),
    choices: [text("Close switch", "Cerrar interruptor")], correct: 0,
    state: { open: true }, after: { open: false },
    success: text("Closing the switch completes the loop. Current can pass through the resistor and return to the source.", "Al cerrar el interruptor se completa el circuito. La corriente puede pasar por la resistencia y regresar a la fuente."),
    retry: text("Find the break in the path.", "Encuentra la interrupción del circuito."),
    detail: text("An operating single-loop circuit needs a source, a load and a continuous conducting path connecting both source terminals. The switch controls that path.", "Un circuito simple en funcionamiento necesita una fuente, una carga y un camino conductor continuo que conecte ambos terminales de la fuente. El interruptor controla ese camino."),
  },
  {
    id: "open-voltage", title: text("Open path. What stays?", "Circuito abierto. ¿Qué permanece?"),
    prompt: text("When the switch opens, what happens to the battery’s voltage?", "Al abrir el interruptor, ¿qué pasa con el voltaje de la batería?"),
    choices: [text("It stays at 12 V", "Permanece en 12 V"), text("It becomes 0 V", "Baja a 0 V")], correct: 0,
    after: { open: true },
    success: text("The battery still has 12 V. The open path stops steady current; it does not remove source voltage.", "La batería sigue teniendo 12 V. El circuito abierto detiene la corriente estable; no elimina el voltaje de la fuente."),
    retry: text("The source remains. Current stops when the path opens, but the battery still has a voltage between its terminals.", "La fuente sigue presente. La corriente se detiene al abrir el circuito, pero la batería conserva un voltaje entre sus terminales."),
    detail: text("With this single switch open, steady current is zero throughout the loop. The resistor has no voltage drop, while the ideal battery maintains 12 V. Zero current does not establish safety in a real circuit.", "Con este único interruptor abierto, la corriente estable es cero en todo el circuito. No hay caída de voltaje en la resistencia y la batería ideal mantiene 12 V. Que no haya corriente no demuestra que un circuito real sea seguro."),
  },
  {
    id: "energy-source", title: text("Who supplies the energy?", "¿Quién suministra la energía?"),
    prompt: text("Pick the part that supplies electrical energy.", "Elige la parte que suministra energía eléctrica."),
    choices: [text("The resistor", "La resistencia"), text("The battery", "La batería"), text("The wires", "Los conductores")], correct: 1,
    success: text("The battery supplies energy. The resistor transfers energy into heat; the wires provide the path.", "La batería suministra energía. La resistencia la transforma en calor; los conductores forman el camino."),
    retry: text("Each part has a different job. Look for the source that maintains the voltage.", "Cada parte cumple una función. Busca la fuente que mantiene el voltaje."),
    detail: text("A source maintains a potential difference. Conducting wires connect the components. Our resistive load transfers energy into heat. Charge is already present in the wires.", "Una fuente mantiene una diferencia de potencial. Los conductores conectan los componentes. Nuestra carga resistiva transforma la energía en calor. La carga eléctrica ya está presente en los conductores."),
  },
  {
    id: "quantities", title: text("Read the three labels", "Lee las tres etiquetas"),
    prompt: text("Which label tells you how much charge passes a point each second?", "¿Qué etiqueta indica cuánta carga pasa por un punto cada segundo?"),
    choices: [text("12 V", "12 V"), text("2 A", "2 A"), text("6 Ω", "6 Ω")], correct: 1,
    success: text("2 A is current. Amps describe charge flow per second; volts describe potential difference; ohms describe resistance.", "2 A indica corriente. Los amperios describen carga por segundo; los voltios, diferencia de potencial; los ohmios, resistencia."),
    retry: text("Look for amperes, or amps. Their unit is A. Voltage and resistance describe other parts of the same story.", "Busca los amperios. Su unidad es A. El voltaje y la resistencia describen otras características del mismo circuito."),
    detail: text("Current I is measured in amperes (A). Voltage V is an energy difference per unit charge between points, measured in volts (V). Resistance R is measured in ohms (Ω). One ampere means one coulomb of charge per second.", "La corriente I se mide en amperios (A). El voltaje V es una diferencia de energía por unidad de carga entre dos puntos y se mide en voltios (V). La resistencia R se mide en ohmios (Ω). Un amperio equivale a un culombio de carga por segundo."),
  },
  {
    id: "equal-current", title: text("Does the load use up current?", "¿La carga consume corriente?"),
    prompt: text("2 A enters the resistor. How much returns?", "Entran 2 A en la resistencia. ¿Cuánto regresa?"),
    choices: [text("1 A", "1 A"), text("0 A", "0 A"), text("2 A", "2 A")], correct: 2,
    state: { equalCurrent: true, hideCurrent: true },
    success: text("The same steady 2 A returns. The resistor uses electrical energy, not a portion of the current.", "Regresan los mismos 2 A estables. La resistencia utiliza energía eléctrica, no una parte de la corriente."),
    retry: text("The load transfers energy as heat. It does not consume charge. In this one-path steady circuit, current is equal everywhere.", "La carga transforma energía en calor. No consume carga eléctrica. En este circuito estable de un solo camino, la corriente es igual en todos sus puntos."),
    detail: text("If charge continuously entered faster than it left, charge would keep accumulating. In steady operation that does not happen. Energy becomes heat while charge continues around the loop.", "Si entrara carga continuamente más rápido de lo que sale, se seguiría acumulando. Eso no ocurre en régimen estable. La energía se transforma en calor mientras la carga continúa por el circuito."),
  },
  {
    id: "direction", title: text("Follow the arrows", "Sigue las flechas"),
    prompt: text("Which direction represents conventional current outside the battery?", "¿Qué sentido representa la corriente convencional fuera de la batería?"),
    choices: [text("Positive → load → negative", "Positivo → carga → negativo"), text("Negative → load → positive", "Negativo → carga → positivo")], correct: 0,
    success: text("Conventional current goes from positive, through the load, toward negative outside this DC source.", "Fuera de esta fuente de CC, la corriente convencional va del positivo, pasa por la carga y llega al negativo."),
    retry: text("Use the conventional-current rule here: positive → load → negative. Electron motion in metal is the opposite direction.", "Usa el sentido convencional: positivo → carga → negativo. En un metal, los electrones se desplazan en sentido contrario."),
    detail: text("Circuit calculations usually use conventional current. Electrons in metal drift the opposite way. Arrows show the chosen direction, not the speed of individual particles.", "Los cálculos suelen usar la corriente convencional. En un metal, los electrones se desplazan en sentido contrario. Las flechas muestran el sentido elegido, no la velocidad de cada partícula."),
  },
  {
    id: "find-current", title: text("Turn the picture into a number", "Convierte el dibujo en un número"),
    prompt: text("12 V across 6 Ω. What current flows?", "Hay 12 V en una resistencia de 6 Ω. ¿Qué corriente circula?"),
    choices: [text("72 A", "72 A"), text("2 A", "2 A"), text("6 A", "6 A")], correct: 1,
    formula: "I = V ÷ R", state: { hideCurrent: true },
    success: text("I = 12 ÷ 6 = 2 A. Check backward: 2 A × 6 Ω = 12 V.", "I = 12 ÷ 6 = 2 A. Comprueba al revés: 2 A × 6 Ω = 12 V."),
    retry: text("Divide voltage by resistance: 12 ÷ 6. Multiplying these values does not find current.", "Divide el voltaje entre la resistencia: 12 ÷ 6. Multiplicar esos valores no calcula la corriente."),
    detail: text("Write the known values and units, name the unknown, then choose the equation. V = I × R can be rearranged as I = V ÷ R or R = V ÷ I. These are forms of one relationship.", "Anota los valores y las unidades conocidos, identifica la incógnita y elige la ecuación. V = I × R puede reordenarse como I = V ÷ R o R = V ÷ I. Son formas de la misma relación."),
  },
  {
    id: "change-resistance", title: text("Change one thing", "Cambia una sola cosa"),
    prompt: text("Keep 12 V. Replace 6 Ω with 12 Ω. Predict the current.", "Mantén 12 V. Sustituye 6 Ω por 12 Ω. Predice la corriente."),
    choices: [text("More current", "Más corriente"), text("The same current", "La misma corriente"), text("Less current", "Menos corriente")], correct: 2,
    after: { resistance: 12 },
    success: text("Less current: 12 ÷ 12 = 1 A. At fixed voltage, doubling resistance halves current.", "Menos corriente: 12 ÷ 12 = 1 A. Con voltaje fijo, duplicar la resistencia reduce la corriente a la mitad."),
    retry: text("Voltage stays fixed. Larger resistance reduces current. Compare 2 A through 6 Ω with 1 A through 12 Ω.", "El voltaje permanece fijo. Más resistencia reduce la corriente. Compara 2 A en 6 Ω con 1 A en 12 Ω."),
    detail: text("Always identify what stays fixed. At the same voltage, current decreases as resistance increases. This prediction helps you check a calculation instead of relying only on a formula.", "Identifica siempre qué permanece fijo. Con el mismo voltaje, la corriente disminuye al aumentar la resistencia. Esta predicción ayuda a comprobar el cálculo sin depender solo de una fórmula."),
  },
  {
    id: "change-voltage", title: text("Now change the source", "Ahora cambia la fuente"),
    prompt: text("Keep 12 Ω. Change 12 V to 6 V. What current will flow?", "Mantén 12 Ω. Cambia 12 V por 6 V. ¿Qué corriente circulará?"),
    choices: [text("0.5 A", "0.5 A"), text("1 A", "1 A"), text("2 A", "2 A")], correct: 0,
    state: { resistance: 12 }, after: { voltage: 6 },
    success: text("6 ÷ 12 = 0.5 A. At fixed resistance, halving voltage halves current.", "6 ÷ 12 = 0.5 A. Con resistencia fija, reducir el voltaje a la mitad reduce la corriente a la mitad."),
    retry: text("Use the new 6 V and the unchanged 12 Ω. Current is voltage divided by resistance.", "Usa los nuevos 6 V y los mismos 12 Ω. La corriente es el voltaje dividido entre la resistencia."),
    detail: text("One ampere is not the smallest possible current. 0.5 A equals 500 milliamperes. Keep the decimal; rounding it to zero would change its meaning.", "Un amperio no es la corriente mínima posible. 0.5 A equivale a 500 miliamperios. Conserva el decimal; redondearlo a cero cambiaría su significado."),
  },
  {
    id: "find-voltage", title: text("Find the missing piece", "Encuentra el dato que falta"),
    prompt: text("A 10 Ω resistor carries 0.6 A. Find the voltage.", "Por una resistencia de 10 Ω circulan 0.6 A. Calcula el voltaje."),
    choices: [text("6 V", "6 V"), text("16.7 V", "16.7 V"), text("0.06 V", "0.06 V")], correct: 0,
    formula: "V = I × R", state: { resistance: 10, voltage: 6, hideVoltage: true },
    success: text("V = 0.6 × 10 = 6 V. Check: 6 V ÷ 10 Ω gives the stated 0.6 A.", "V = 0.6 × 10 = 6 V. Comprueba: 6 V ÷ 10 Ω da los 0.6 A indicados."),
    retry: text("We need voltage this time. Multiply current by resistance: 0.6 × 10.", "Esta vez buscamos voltaje. Multiplica corriente por resistencia: 0.6 × 10."),
    detail: text("Choose the form that leaves the unknown by itself. When current and resistance are known, use V = I × R. The answer is in volts, not amps or ohms.", "Elige la forma que deje sola la incógnita. Si conoces corriente y resistencia, usa V = I × R. La respuesta se expresa en voltios, no en amperios ni en ohmios."),
  },
  {
    id: "new-drawing", title: text("A different drawing", "Un dibujo diferente"),
    prompt: text("Same parts, new positions. Does steady current flow?", "Mismas partes, otras posiciones. ¿Circula corriente estable?"),
    choices: [text("Yes: 2 A", "Sí: 2 A"), text("No: 0 A", "No: 0 A")], correct: 1,
    state: { alternate: true, open: true, hideCurrent: true },
    success: text("No current flows. The open switch still breaks the only route. Trace connections, whatever the drawing looks like.", "No circula corriente. El interruptor abierto sigue interrumpiendo el único camino. Sigue las conexiones, sea cual sea la forma del dibujo."),
    retry: text("Moving symbols does not close the gap. Follow the path from one source terminal through the load and back.", "Mover los símbolos no cierra la interrupción. Sigue el camino desde un terminal de la fuente, por la carga y de regreso."),
    detail: text("A schematic represents connections, not physical placement. The same circuit can be drawn in different shapes. Check whether the conducting path is complete.", "Un esquema representa conexiones, no la ubicación física. El mismo circuito puede dibujarse de distintas formas. Comprueba si el camino conductor está completo."),
  },
  {
    id: "transfer", title: text("Your turn", "Tu turno"),
    prompt: text("A fresh circuit: 15 V across 5 Ω. Find the current.", "Otro circuito: 15 V en una resistencia de 5 Ω. Calcula la corriente."),
    choices: [text("75 A", "75 A"), text("0.33 A", "0.33 A"), text("3 A", "3 A")], correct: 2,
    state: { voltage: 15, resistance: 5, hideCurrent: true },
    success: text("15 ÷ 5 = 3 A. You used the relationship with new values. Try explaining your method without looking at the choices.", "15 ÷ 5 = 3 A. Aplicaste la relación a valores nuevos. Intenta explicar el método sin mirar las opciones."),
    retry: text("Find current with I = V ÷ R: 15 ÷ 5. Check your answer by multiplying it by 5 Ω.", "Calcula la corriente con I = V ÷ R: 15 ÷ 5. Comprueba tu respuesta multiplicándola por 5 Ω."),
    detail: text("Understanding means you can choose the relationship, use the units and explain the result with unfamiliar values. Revisit any step you want to practice again.", "Comprender significa elegir la relación, usar las unidades y explicar el resultado con valores nuevos. Vuelve al paso que quieras practicar."),
  },
];

export const SIMPLE_CIRCUIT_BONUS: SimpleCircuitStep = {
  id: "power-bonus", title: text("Where does the energy go?", "¿Adónde va la energía?"),
  prompt: text("12 V and 2 A. What does the resistor transfer?", "12 V y 2 A. ¿Qué transforma la resistencia?"),
  choices: [text("Current disappears", "La corriente desaparece"), text("Electrical energy becomes heat", "La energía eléctrica se convierte en calor"), text("The returning current decreases", "La corriente de regreso disminuye")], correct: 1,
  state: { equalCurrent: true },
  success: text("The resistor transfers energy into heat. 12 × 2 = 24 W means 24 joules each second. The same 2 A returns.", "La resistencia transforma energía en calor. 12 × 2 = 24 W significa 24 julios cada segundo. Regresan los mismos 2 A."),
  retry: text("Separate energy from charge. The resistor transfers energy; it does not consume the current.", "Distingue energía de carga eléctrica. La resistencia transforma energía; no consume la corriente."),
  detail: text("For this steady DC model, P = V × I. Power is energy transferred per second. One watt means one joule per second. Real device ratings and safe installation require more than this teaching model.", "En este modelo de CC estable, P = V × I. La potencia es energía transferida por segundo. Un vatio equivale a un julio por segundo. Las características de equipos reales y una instalación segura requieren más que este modelo didáctico."),
};

/** Keep diagram changes and concealed answers consistent on every platform. */
export function getSimpleCircuitState(step: SimpleCircuitStep, attempted: boolean, correct: boolean): SimpleCircuitState {
  return {
    voltage: 12, resistance: 6, open: false, alternate: false, equalCurrent: false,
    hideCurrent: false, hideVoltage: false, revealReturn: false,
    ...step.state, ...(attempted ? step.after : {}),
    ...(correct ? { hideCurrent: false, hideVoltage: false, revealReturn: true } : {}),
  };
}

export function simpleCircuitCurrent(state: SimpleCircuitState): number {
  return state.open ? 0 : state.voltage / state.resistance;
}
