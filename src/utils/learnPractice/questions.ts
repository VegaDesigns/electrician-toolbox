import type { LearnPracticeText } from "./lessons";
import { TRADE_TALK_LEARN_QUESTIONS } from "./tradeTalkQuizLesson";

export type QuizQuestion = {
  readonly id: string;
  readonly prompt: LearnPracticeText;
  readonly options: readonly LearnPracticeText[];
  readonly correct: number;
  readonly explanation: LearnPracticeText;
};

export const LEARN_PRACTICE_QUESTIONS: Readonly<Record<string, readonly QuizQuestion[] | undefined>> = {
  "trade-talk": TRADE_TALK_LEARN_QUESTIONS,
  "jobsite-materials": [
    {
      id: "match-ent-request",
      prompt: {
        en: "The coil label reads ‘ENT, 3/4 in.’ Which crew request matches both details?",
        es: "La etiqueta del rollo dice «ENT, 3/4 pulg.». ¿Qué pedido de la cuadrilla coincide con ambos datos?",
      },
      options: [
        { en: "3/4-inch Greenfield", es: "Greenfield de 3/4 de pulgada" },
        { en: "3/4-inch Smurf tube", es: "Tubo Smurf de 3/4 de pulgada" },
        { en: "1/2-inch Smurf tube", es: "Tubo Smurf de 1/2 pulgada" },
      ],
      correct: 1,
      explanation: {
        en: "Smurf tube commonly refers to ENT. The 3/4-inch request matches the trade size on the label, so both product type and size line up.",
        es: "Tubo Smurf suele referirse a ENT. El pedido de 3/4 de pulgada coincide con el tamaño comercial de la etiqueta, así que coinciden tanto el tipo como el tamaño.",
      },
    },
    {
      id: "catalog-name-greenfield",
      prompt: {
        en: "A material list says ‘Greenfield, 1/2 inch.’ Which catalog name should you check first?",
        es: "Una lista de materiales dice «Greenfield, 1/2 pulgada». ¿Qué nombre de catálogo debes buscar primero?",
      },
      options: [
        { en: "Electrical nonmetallic tubing (ENT)", es: "Tubería eléctrica no metálica (ENT)" },
        { en: "Liquidtight flexible metal conduit (LFMC)", es: "Conducto metálico flexible hermético a líquidos (LFMC)" },
        { en: "Flexible metal conduit (FMC)", es: "Conducto metálico flexible (FMC)" },
      ],
      correct: 2,
      explanation: {
        en: "Greenfield commonly points to FMC. Search that product family, then confirm the specified trade size and the type called for on the job.",
        es: "Greenfield suele referirse a FMC. Busca esa familia de productos y luego confirma el tamaño comercial indicado y el tipo requerido para el trabajo.",
      },
    },
    {
      id: "match-box-dimensions",
      prompt: {
        en: "The request is ‘4-square, 2-1/8 inches deep.’ Which listing matches the face size and depth?",
        es: "El pedido dice «4-square, 2-1/8 pulgadas de profundidad». ¿Qué ficha coincide con el tamaño del frente y la profundidad?",
      },
      options: [
        { en: "4-inch square, 2-1/8 inches deep", es: "Cuadrada de 4 pulgadas, con 2-1/8 pulgadas de profundidad" },
        { en: "4-inch square, 1-1/2 inches deep", es: "Cuadrada de 4 pulgadas, con 1-1/2 pulgadas de profundidad" },
        { en: "4-11/16-inch square, 2-1/8 inches deep", es: "Cuadrada de 4-11/16 pulgadas, con 2-1/8 pulgadas de profundidad" },
      ],
      correct: 0,
      explanation: {
        en: "The first dimension identifies the square face. The second specifies depth. A match on either dimension alone leaves the other one unresolved.",
        es: "La primera medida identifica el frente cuadrado. La segunda indica la profundidad. Si solo coincide una de las medidas, todavía falta verificar la otra.",
      },
    },
    {
      id: "resolve-flex-ambiguity",
      prompt: {
        en: "The note says “1/2-inch flex, two coils.” The supplier has FMC and LFMC in that size. Which job detail tells you which product family to order?",
        es: "La nota dice «flexible de 1/2 pulgada, dos rollos». El proveedor tiene FMC y LFMC de ese tamaño. ¿Qué dato del trabajo te permite elegir el tipo de conducto?",
      },
      options: [
        { en: "The length of each coil", es: "La longitud de cada rollo" },
        { en: "Which conduit type the job calls for", es: "Qué tipo de conducto requiere el trabajo" },
        { en: "The manufacturer of each product", es: "El fabricante de cada producto" },
      ],
      correct: 1,
      explanation: {
        en: "The note already gives a trade size and quantity. FMC and LFMC are separate catalog types, so confirm which one is specified before ordering.",
        es: "La nota ya indica el tamaño comercial y la cantidad. FMC y LFMC son tipos distintos en el catálogo. Confirma cuál está especificado antes de hacer el pedido.",
      },
    },
    {
      id: "complete-box-order-line",
      prompt: {
        en: "The crew confirms three 4-square boxes, each 2-1/8 inches deep. Which line carries all three details to the supply counter?",
        es: "La cuadrilla confirma tres cajas 4-square, cada una de 2-1/8 pulgadas de profundidad. ¿Qué línea comunica los tres datos al proveedor?",
      },
      options: [
        { en: "3 × 4-inch square electrical boxes", es: "3 cajas eléctricas cuadradas de 4 pulgadas" },
        { en: "3 × electrical boxes, 2-1/8 inches deep", es: "3 cajas eléctricas de 2-1/8 pulgadas de profundidad" },
        { en: "3 × 4-inch square electrical boxes, 2-1/8 inches deep", es: "3 cajas eléctricas cuadradas de 4 pulgadas, con 2-1/8 pulgadas de profundidad" },
      ],
      correct: 2,
      explanation: {
        en: "That line includes the quantity, the square face size, and the required depth. Include the confirmed catalog number if the job specifies a particular model.",
        es: "Esa línea incluye la cantidad, el tamaño del frente cuadrado y la profundidad requerida. Agrega el número de catálogo confirmado si el trabajo especifica un modelo en particular.",
      },
    },
  ],
  measurements: [
    {
      id: "feet-to-inches",
      prompt: {
        en: "A drawing says 3 ft 2 5/8 in. What is the exact length in inches?",
        es: "Un dibujo indica 3 pies y 2 5/8 pulgadas. ¿Cuál es la longitud exacta en pulgadas?",
      },
      options: [
        { en: "32 5/8 in", es: "32 5/8 pulgadas" },
        { en: "38 5/8 in", es: "38 5/8 pulgadas" },
        { en: "38 1/2 in", es: "38 1/2 pulgadas" },
      ],
      correct: 1,
      explanation: {
        en: "Three feet give 36 inches. Adding 2 5/8 in gives 38 5/8 in with the fraction intact.",
        es: "Tres pies equivalen a 36 pulgadas. Al sumar 2 5/8 pulgadas, obtienes 38 5/8 pulgadas y conservas la fracción exacta.",
      },
    },
    {
      id: "inches-to-feet",
      prompt: {
        en: "How would you write 50 1/4 in using whole feet and the remaining inches?",
        es: "¿Cómo expresarías 50 1/4 pulgadas en pies completos y pulgadas restantes?",
      },
      options: [
        { en: "4 ft 2 1/4 in", es: "4 pies y 2 1/4 pulgadas" },
        { en: "5 ft 1/4 in", es: "5 pies y 1/4 de pulgada" },
        { en: "4 ft 5 1/4 in", es: "4 pies y 5 1/4 pulgadas" },
      ],
      correct: 0,
      explanation: {
        en: "Four groups of 12 inches account for 48 in. Subtracting 48 in from 50 1/4 in leaves 2 1/4 in.",
        es: "Cuatro grupos de 12 pulgadas suman 48 pulgadas. Al restar 48 de 50 1/4 pulgadas, sobran 2 1/4 pulgadas.",
      },
    },
    {
      id: "compare-two-fractions",
      prompt: {
        en: "Which is larger, 11/16 in or 3/4 in?",
        es: "¿Cuál es mayor, 11/16 o 3/4 de pulgada?",
      },
      options: [
        { en: "11/16 in", es: "11/16 de pulgada" },
        { en: "They are equal", es: "Son iguales" },
        { en: "3/4 in", es: "3/4 de pulgada" },
      ],
      correct: 2,
      explanation: {
        en: "Three quarters equals 12/16 in. Twelve sixteenths is one sixteenth more than 11/16 in.",
        es: "Tres cuartos equivalen a 12/16 de pulgada. Doce dieciseisavos superan a 11/16 de pulgada por un dieciseisavo.",
      },
    },
    {
      id: "add-two-lengths",
      prompt: {
        en: "Two lengths are 8 5/8 in and 3 3/4 in. What is their sum?",
        es: "Dos longitudes miden 8 5/8 y 3 3/4 pulgadas. ¿Cuánto suman?",
      },
      options: [
        { en: "11 3/8 in", es: "11 3/8 pulgadas" },
        { en: "12 3/8 in", es: "12 3/8 pulgadas" },
        { en: "12 5/8 in", es: "12 5/8 pulgadas" },
      ],
      correct: 1,
      explanation: {
        en: "The fractions add to 11/8 in, which is 1 3/8 in. Add that to the 11 whole inches to get 12 3/8 in.",
        es: "Las fracciones suman 11/8 de pulgada, es decir, 1 3/8 pulgadas. Súmalas a las 11 pulgadas enteras para obtener 12 3/8 pulgadas.",
      },
    },
    {
      id: "difference-between-marks",
      prompt: {
        en: "One mark is at 13 1/8 in and another is at 6 3/4 in on the same scale. How far apart are they?",
        es: "Una marca está en 13 1/8 pulgadas y otra en 6 3/4 pulgadas de la misma escala. ¿Qué distancia hay entre ellas?",
      },
      options: [
        { en: "6 5/8 in", es: "6 5/8 pulgadas" },
        { en: "7 5/8 in", es: "7 5/8 pulgadas" },
        { en: "6 3/8 in", es: "6 3/8 pulgadas" },
      ],
      correct: 2,
      explanation: {
        en: "Write 13 1/8 in as 12 whole inches plus 9/8 in, and 6 3/4 in as 6 whole inches plus 6/8 in. The difference is 6 3/8 in.",
        es: "Escribe 13 1/8 pulgadas como 12 pulgadas enteras más 9/8 de pulgada y 6 3/4 pulgadas como 6 pulgadas enteras más 6/8 de pulgada. La diferencia es 6 3/8 pulgadas.",
      },
    },
  ],
  bends: [
    {
      id: "read-stub-height",
      prompt: {
        en: "A stub-up drawing shows 10 in from the baseline to the free end of the short leg. What does that dimension describe?",
        es: "Un dibujo de un doblez de 90° indica 10 pulgadas desde la línea de referencia hasta el extremo libre del tramo corto. ¿Qué describe esa cota?",
      },
      options: [
        { en: "The bend angle", es: "El ángulo del doblez" },
        { en: "The finished height between those endpoints", es: "La altura final entre esos extremos" },
        { en: "The distance from the end to the layout mark", es: "La distancia del extremo a la marca de trazado" },
      ],
      correct: 1,
      explanation: {
        en: "Read the points touched by the dimension line. Here they are the baseline and the free end of the finished short leg.",
        es: "Lee los puntos que señala la línea de cota. Aquí son la línea de referencia y el extremo libre del tramo corto terminado.",
      },
    },
    {
      id: "identify-rise",
      prompt: {
        en: "An offset side view labels 5 in vertically and 12 in horizontally between two points. Which value is the rise?",
        es: "La vista lateral de un desplazamiento indica 5 pulgadas en vertical y 12 en horizontal entre dos puntos. ¿Cuál es la altura?",
      },
      options: [
        { en: "12 in", es: "12 pulgadas" },
        { en: "17 in", es: "17 pulgadas" },
        { en: "5 in", es: "5 pulgadas" },
      ],
      correct: 2,
      explanation: {
        en: "Rise is the change in vertical position, so the rise is 5 in. The 12 in label measures the horizontal run.",
        es: "La altura es el cambio de posición vertical, así que mide 5 pulgadas. La cota de 12 pulgadas mide el avance horizontal.",
      },
    },
    {
      id: "identify-mark-spacing",
      prompt: {
        en: "A sketch shows 3 in of offset height and labels 7 1/2 in from mark A to mark B on the straight piece. Which number gives the mark spacing?",
        es: "Un dibujo muestra una altura de desplazamiento de 3 pulgadas y una cota de 7 1/2 pulgadas entre las marcas A y B en la pieza recta. ¿Qué número indica la distancia entre marcas?",
      },
      options: [
        { en: "7 1/2 in", es: "7 1/2 pulgadas" },
        { en: "3 in", es: "3 pulgadas" },
        { en: "10 1/2 in", es: "10 1/2 pulgadas" },
      ],
      correct: 0,
      explanation: {
        en: "The 7 1/2 in dimension connects marks A and B. The 3 in label describes the vertical offset height.",
        es: "La cota de 7 1/2 pulgadas une las marcas A y B. La cota de 3 pulgadas describe la altura vertical del desplazamiento.",
      },
    },
    {
      id: "match-take-up",
      prompt: {
        en: "A take-up value on your worksheet came from a different bender and conduit size. Which reference can you use to check the correct allowance?",
        es: "Una deducción anotada en tu hoja de trabajo corresponde a otra dobladora y otro tamaño de tubería. ¿Qué referencia puedes consultar para comprobar el ajuste correcto?",
      },
      options: [
        { en: "The worksheet value from the other bender", es: "El valor anotado para la otra dobladora" },
        { en: "The guide for your bender and the conduit type and size", es: "La guía de tu dobladora para el tipo y tamaño de tubería" },
        { en: "The finished stub-up height alone", es: "Solo la altura final del doblez de 90°" },
      ],
      correct: 1,
      explanation: {
        en: "Take-up depends on the tool and conduit specified by its maker. The matching guide identifies the relevant allowance.",
        es: "La deducción depende de la herramienta y de la tubería que especifica su fabricante. La guía correspondiente indica el ajuste aplicable.",
      },
    },
    {
      id: "identify-bender-mark",
      prompt: {
        en: "What does the arrow on the Klein head in this lesson identify?",
        es: "¿Qué indica la flecha del cabezal Klein en esta lección?",
      },
      options: [
        { en: "The back-of-bend reference", es: "La referencia de la parte posterior del doblez" },
        { en: "The bend angle in degrees", es: "El ángulo del doblez en grados" },
        { en: "The alignment reference for a mark on the conduit", es: "La referencia de alineación con una marca de la tubería" },
      ],
      correct: 2,
      explanation: {
        en: "The arrow identifies the alignment reference in this guide. The star references the back of the bend in a back-to-back layout.",
        es: "En esta guía, la flecha identifica la referencia de alineación. En un trazado de dos dobleces de 90° consecutivos, la estrella señala el dorso del doblez.",
      },
    },
  ],
  fundamentals: [
    {
      id: "fundamentals-voltage-label",
      prompt: {
        en: "A drawing shows 9 V across a resistor. What does the label describe?",
        es: "Un dibujo indica 9 V entre los extremos de una resistencia. ¿Qué describe la etiqueta?",
      },
      options: [
        { en: "The charge flowing past a point each second", es: "La carga que pasa por un punto cada segundo" },
        { en: "The difference in electric potential between its ends", es: "La diferencia de potencial eléctrico entre sus extremos" },
        { en: "The resistance of the component in ohms", es: "La resistencia del componente en ohmios" },
      ],
      correct: 1,
      explanation: {
        en: "The V label identifies a potential difference. Current uses amperes and resistance uses ohms.",
        es: "La letra V identifica una diferencia de potencial. La corriente se mide en amperios y la resistencia en ohmios.",
      },
    },
    {
      id: "fundamentals-current-calculation",
      prompt: {
        en: "In a model, 18 V is across an ideal 3 Ω resistor. What current flows through it?",
        es: "En un modelo, hay 18 V entre los extremos de una resistencia ideal de 3 Ω. ¿Qué corriente circula por ella?",
      },
      options: [
        { en: "6 A", es: "6 A" },
        { en: "15 A", es: "15 A" },
        { en: "54 A", es: "54 A" },
      ],
      correct: 0,
      explanation: {
        en: "Current is voltage divided by resistance. Here, 18 V ÷ 3 Ω gives 6 A.",
        es: "La corriente es el voltaje dividido por la resistencia. En este caso, 18 V ÷ 3 Ω dan 6 A.",
      },
    },
    {
      id: "fundamentals-voltage-calculation",
      prompt: {
        en: "An ideal 4 Ω resistor carries 2.5 A in a model. What voltage is across it?",
        es: "En un modelo, por una resistencia ideal de 4 Ω circulan 2,5 A. ¿Cuál es el voltaje entre sus extremos?",
      },
      options: [
        { en: "1.6 V", es: "1,6 V" },
        { en: "6.5 V", es: "6,5 V" },
        { en: "10 V", es: "10 V" },
      ],
      correct: 2,
      explanation: {
        en: "Multiply the current by the resistance. The model gives 2.5 A × 4 Ω = 10 V.",
        es: "Multiplica la corriente por la resistencia. El modelo da 2,5 A × 4 Ω = 10 V.",
      },
    },
    {
      id: "fundamentals-resistance-calculation",
      prompt: {
        en: "A model shows 15 V across an ideal resistor and 3 A through it. What is its resistance?",
        es: "Un modelo muestra 15 V entre los extremos de una resistencia ideal y 3 A a través de ella. ¿Cuál es su resistencia?",
      },
      options: [
        { en: "5 Ω", es: "5 Ω" },
        { en: "12 Ω", es: "12 Ω" },
        { en: "45 Ω", es: "45 Ω" },
      ],
      correct: 0,
      explanation: {
        en: "Divide voltage by current to get resistance. Here, 15 V ÷ 3 A gives 5 Ω.",
        es: "Divide el voltaje por la corriente para obtener la resistencia. En este caso, 15 V ÷ 3 A dan 5 Ω.",
      },
    },
    {
      id: "fundamentals-fixed-voltage",
      prompt: {
        en: "In an ideal resistor model, voltage stays fixed and resistance doubles. What happens to the current?",
        es: "En un modelo de resistencia ideal, el voltaje se mantiene constante y la resistencia se duplica. ¿Qué le ocurre a la corriente?",
      },
      options: [
        { en: "It doubles", es: "Se duplica" },
        { en: "It falls to half its original value", es: "Se reduce a la mitad de su valor inicial" },
        { en: "It stays the same", es: "Se mantiene igual" },
      ],
      correct: 1,
      explanation: {
        en: "Current is V ÷ R. With V fixed, doubling the denominator halves the current.",
        es: "La corriente es V ÷ R. Si V se mantiene constante, duplicar el denominador reduce la corriente a la mitad.",
      },
    },
  ],
  guides: [
    {
      id: "guides-scheme-result",
      prompt: {
        en: "A circuit’s displayed color changes when you select a different Panel Colors scheme. What does that tell you?",
        es: "El color que aparece para un circuito cambia al elegir otro esquema en Colores del tablero. ¿Qué indica ese cambio?",
      },
      options: [
        { en: "The app measured a voltage change at the panel", es: "La aplicación midió un cambio de voltaje en el tablero" },
        { en: "The app detected the color of the installed wire", es: "La aplicación detectó el color del conductor instalado" },
        { en: "The result uses the new scheme for the same circuit number", es: "El resultado usa el nuevo esquema para el mismo número de circuito" },
      ],
      correct: 2,
      explanation: {
        en: "Panel Colors is a lookup by circuit and selected scheme. Use the verified job information to determine which scheme describes the actual panel.",
        es: "Colores del tablero muestra el resultado que corresponde al número de circuito y al esquema seleccionados. Verifica la identificación del tablero y la información del proyecto para determinar qué esquema corresponde.",
      },
    },
    {
      id: "guides-conduit-insulation",
      prompt: {
        en: "A proposed conductor keeps the same gauge but has different insulation. Which result should you revisit to check occupied area in the raceway?",
        es: "Un conductor propuesto tiene el mismo calibre, pero otro aislamiento. ¿Qué resultado debes revisar para verificar el área ocupada en la canalización?",
      },
      options: [
        { en: "Box Fill", es: "Ocupación de cajas" },
        { en: "Conduit Fill", es: "Ocupación de tubería" },
        { en: "Panel Colors", es: "Colores del tablero" },
      ],
      correct: 1,
      explanation: {
        en: "The conductor’s outside area can differ with its insulation. Conduit Fill compares occupied area with the inside area of the selected raceway.",
        es: "El área exterior del conductor puede variar con el aislamiento. Ocupación de tubería compara el área ocupada con el área interior de la canalización seleccionada.",
      },
    },
    {
      id: "guides-box-volume",
      prompt: {
        en: "Two boxes have the same face dimensions and different depths. Both have a marked volume. Which value gives the available capacity for the box fill check?",
        es: "Dos cajas tienen las mismas dimensiones frontales y distintas profundidades. Ambas tienen un volumen marcado. ¿Qué valor indica la capacidad disponible para el cálculo de llenado?",
      },
      options: [
        { en: "The volume marked on the exact box", es: "El volumen marcado en esa caja" },
        { en: "The front width and height alone", es: "Solo el ancho y el alto del frente" },
        { en: "The number of raceways in the room", es: "La cantidad de canalizaciones en el espacio" },
      ],
      correct: 0,
      explanation: {
        en: "In Use stamped volume, enter the capacity marked on the exact box. The box contents determine the required volume.",
        es: "En Volumen marcado, introduce la capacidad marcada en esa caja. Los elementos que introduces determinan el volumen requerido.",
      },
    },
    {
      id: "guides-heat-setting",
      prompt: {
        en: "A wire check used the wrong surrounding temperature. Which guide needs its temperature input reviewed?",
        es: "Una comprobación del conductor usó una temperatura ambiente incorrecta. ¿En qué guía debes revisar el dato de temperatura?",
      },
      options: [
        { en: "Panel Colors", es: "Colores del tablero" },
        { en: "Box Fill", es: "Ocupación de cajas" },
        { en: "Wire Guide", es: "Guía de conductores" },
      ],
      correct: 2,
      explanation: {
        en: "Under Advanced adjustments, the Temperature setting selects the ambient temperature range used in the ampacity calculation.",
        es: "En Ajustes avanzados, la opción Temperatura selecciona el intervalo de temperatura ambiente para el cálculo de ampacidad.",
      },
    },
    {
      id: "guides-two-checks",
      prompt: {
        en: "A crew has two questions about a proposed raceway run. How much space do the conductors occupy, and how much current can they carry under the stated conditions? Which pair matches the questions in that order?",
        es: "Un equipo tiene dos preguntas sobre una canalización propuesta. ¿Qué espacio ocupan los conductores y qué corriente pueden llevar en las condiciones indicadas? ¿Qué par de guías corresponde a esas preguntas, en ese orden?",
      },
      options: [
        { en: "Box Fill, then Panel Colors", es: "Ocupación de cajas y luego Colores del tablero" },
        { en: "Conduit Fill, then Wire Guide", es: "Ocupación de tubería y luego Guía de conductores" },
        { en: "Wire Guide, then Box Fill", es: "Guía de conductores y luego Ocupación de cajas" },
      ],
      correct: 1,
      explanation: {
        en: "Conduit Fill answers the physical space question. Wire Guide answers the current-carrying question for its inputs. Each result has its own assumptions to verify.",
        es: "Ocupación de tubería responde a la pregunta de espacio físico. Guía de conductores responde a la pregunta de ampacidad según los datos indicados. Cada resultado tiene sus propias condiciones que debes verificar.",
      },
    },
  ],
};
