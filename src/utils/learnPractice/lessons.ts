import { TRADE_TALK_QUIZ_LESSON } from "./tradeTalkQuizLesson";

export type LearnPracticeText = {
  readonly en: string;
  readonly es: string;
};

export type LearnPracticeSection = {
  readonly id: string;
  readonly term?: string | LearnPracticeText;
  readonly name: LearnPracticeText;
  readonly body: LearnPracticeText;
};

export type LearnPracticeLesson = {
  readonly id: string;
  readonly title: LearnPracticeText;
  readonly objective: LearnPracticeText;
  readonly sections: readonly LearnPracticeSection[];
  readonly sources: readonly { readonly title: string; readonly url: string }[];
};

export const LEARN_PRACTICE_LESSONS: readonly LearnPracticeLesson[] = [
  {
    id: "jobsite-materials",
    title: {
      en: "Jobsite language and materials",
      es: "Jerga y materiales de obra",
    },
    objective: {
      en: "Turn crew shorthand into a supply order with a verified product name, size, and quantity.",
      es: "Pasa de los apodos de obra a un pedido con el producto, la medida y la cantidad confirmados.",
    },
    sections: [
      {
        id: "ent",
        term: "Smurf tube",
        name: {
          en: "Electrical nonmetallic tubing (ENT)",
          es: "Tubería eléctrica no metálica (ENT)",
        },
        body: {
          en: "Crews often use Smurf tube for corrugated ENT. If a coworker asks for 3/4-inch Smurf tube, look for ENT and the 3/4-inch trade size on the label or catalog record. The color of a coil alone leaves the product type and size uncertain.",
          es: "En obra, «Smurf tube» suele referirse a la tubería ENT corrugada. Si te piden tubo Smurf de 3/4 de pulgada, busca la sigla ENT y el tamaño comercial de 3/4 de pulgada en la etiqueta o el catálogo. El color del rollo por sí solo no confirma el tipo ni el tamaño.",
        }
      },
      {
        id: "fmc",
        term: "Greenfield",
        name: {
          en: "Flexible metal conduit (FMC)",
          es: "Conducto metálico flexible (FMC)",
        },
        body: {
          en: "Greenfield commonly refers to flexible metal conduit. Catalogs distinguish FMC from liquidtight flexible metal conduit (LFMC), even when both products have the same trade size. If the request just says ‘1/2-inch flex,’ confirm which type the crew needs.",
          es: "Greenfield suele referirse al conducto metálico flexible. Los catálogos distinguen el FMC del conducto metálico flexible hermético a líquidos (LFMC), aunque ambos tengan el mismo tamaño comercial. Si el pedido solo dice «flexible de 1/2 pulgada», confirma qué tipo necesita la cuadrilla.",
        }
      },
      {
        id: "square-box",
        term: "4-square",
        name: {
          en: "4-inch square electrical box",
          es: "Caja eléctrica cuadrada de 4 pulgadas",
        },
        body: {
          en: "The ‘4’ describes the nominal width and height of the box face. Depth is a separate dimension. For example, a catalog listing can show a 4-inch square face and a depth of 2-1/8 inches. Check both measurements and the catalog number against the request.",
          es: "El «4» indica el ancho y el alto nominales del frente de la caja. La profundidad es una medida aparte. Por ejemplo, una ficha de catálogo puede indicar un frente cuadrado de 4 pulgadas y una profundidad de 2-1/8 pulgadas. Compara ambas medidas y el número de catálogo con el pedido.",
        }
      },
      {
        id: "verify-order",
        term: "",
        name: {
          en: "Write a supply line the counter can match",
          es: "Anota los datos que necesita el proveedor",
        },
        body: {
          en: "Start with the catalog product name, the required size, and the quantity. For a box, include face size and depth. Add the verified catalog number when the job calls for a specific model. A clear example is ‘3 × 4-inch square electrical boxes, 2-1/8 inches deep.’",
          es: "Empieza con el nombre de catálogo, el tamaño requerido y la cantidad. Para una caja, indica el tamaño del frente y la profundidad. Si el trabajo requiere un modelo específico, agrega el número de catálogo verificado. Un ejemplo claro es «3 cajas eléctricas cuadradas de 4 pulgadas, con 2-1/8 pulgadas de profundidad».",
        }
      },
    ],
    sources: [
      {
        title: "California DIR • Electrician Certification Glossary, p. 7",
        url: "https://www.dir.ca.gov/dlse/ecu/ecglossaryofterms_eg.pdf#page=7",
      },
      {
        title: "IPEX • Cor-Line Electrical Nonmetallic Tubing",
        url: "https://ipexna.com/solutions/electrical-solutions/electrical-nonmetallic-tubing-fittings-ent/cor-line-ent/",
      },
      {
        title: "Electri-Flex • FMC and LFMC product families",
        url: "https://www.electriflex.com/flex-conduits/",
      },
      {
        title: "ABB Steel City • 4-square box dimensions",
        url: "https://empower.abb.com/ecatalog/ec/EN_NA/p/52171-1234RD",
      }
    ],
  },
  {
    id: "measurements",
    title: {
      en: "Measurements and fractions",
      es: "Medidas y fracciones",
    },
    objective: {
      en: "Convert between feet and inches, compare fractional measurements and check exact sums and differences.",
      es: "Convierte entre pies y pulgadas, compara medidas fraccionarias y comprueba sumas y restas exactas.",
    },
    sections: [
      {
        id: "feet-inches",
        term: "ft ↔ in",
        name: {
          en: "Convert in both directions",
          es: "Convierte en ambos sentidos",
        },
        body: {
          en: "A foot contains exactly 12 inches. To convert 2 ft 7 3/8 in, count 24 in for the feet and add 7 3/8 in to get 31 3/8 in. To go back, group the inches in twelves and keep the remainder. The same 31 3/8 in contains two full feet and 7 3/8 in left over.",
          es: "Un pie equivale exactamente a 12 pulgadas. Para convertir 2 pies y 7 3/8 pulgadas, cuenta 24 pulgadas por los pies y suma 7 3/8 para obtener 31 3/8 pulgadas. Para volver a pies, agrupa las pulgadas de doce en doce y conserva el resto. En 31 3/8 pulgadas hay dos pies completos y sobran 7 3/8 pulgadas.",
        }
      },
      {
        id: "compare-fractions",
        term: "< > =",
        name: {
          en: "Compare equal-sized parts",
          es: "Compara partes del mismo tamaño",
        },
        body: {
          en: "Use a common denominator when two fractions have different denominators. To compare 5/8 in and 9/16 in, write 5/8 as 10/16. Ten sixteenths is larger than nine sixteenths by 1/16 in.",
          es: "Usa un denominador común cuando las fracciones tengan denominadores distintos. Para comparar 5/8 y 9/16 de pulgada, escribe 5/8 como 10/16. Diez dieciseisavos superan a nueve dieciseisavos por 1/16 de pulgada.",
        }
      },
      {
        id: "add-mixed",
        term: "+",
        name: {
          en: "Carry a whole inch when adding",
          es: "Agrupa una pulgada entera al sumar",
        },
        body: {
          en: "Add 12 7/8 in and 3 3/4 in. The whole parts give 15 in, and 7/8 + 6/8 gives 13/8 in. That fraction contains 1 whole inch plus 5/8 in, so the total is 16 5/8 in.",
          es: "Suma 12 7/8 y 3 3/4 pulgadas. Las partes enteras dan 15 pulgadas y 7/8 + 6/8 da 13/8 de pulgada. Esa fracción contiene 1 pulgada entera y 5/8 de pulgada, así que el total es 16 5/8 pulgadas.",
        }
      },
      {
        id: "subtract-mixed",
        term: "−",
        name: {
          en: "Regroup a whole inch when subtracting",
          es: "Reagrupa una pulgada entera al restar",
        },
        body: {
          en: "For 15 1/4 in minus 8 5/8 in, write 1/4 as 2/8. Regroup one whole inch as 8/8 in, giving 14 whole inches plus 10/8 in. Subtract the whole inches and eighths separately to get 6 5/8 in.",
          es: "Para restar 8 5/8 de 15 1/4 pulgadas, escribe 1/4 como 2/8. Reagrupa una pulgada entera como 8/8 de pulgada. Así quedan 14 pulgadas enteras más 10/8 de pulgada. Resta por separado las pulgadas enteras y los octavos para obtener 6 5/8 pulgadas.",
        }
      },
    ],
    sources: [
      {
        title: "NIST Handbook 44, Appendix C, length unit table",
        url: "https://www.nist.gov/system/files/documents/2025/12/30/appc-26-HB44-20251222.pdf",
      }
    ],
  },
  {
    id: "bends",
    title: {
      en: "Read a bend drawing",
      es: "Lee un esquema de dobleces",
    },
    objective: {
      en: "Identify a stub-up and an offset, read dimension endpoints and find the references for the bender in front of you.",
      es: "Identifica un doblez de 90° con tramo corto y un desplazamiento, lee los extremos de cada cota y localiza las referencias de la dobladora que tienes delante.",
    },
    sections: [
      {
        id: "stub-up",
        term: "90°",
        name: {
          en: "Read a finished stub-up height",
          es: "Lee la altura final de un doblez de 90°",
        },
        body: {
          en: "A 90° stub-up gives an L shape with a short leg. Suppose a drawing shows an 8 in dimension from its baseline to the free end of that leg. The label describes the finished height between those points. A mark on the straight piece has a separate reference and dimension.",
          es: "Un doblez de 90° con tramo corto forma una L. Supón que el dibujo muestra una cota de 8 pulgadas desde la línea de referencia hasta el extremo libre de ese tramo. La cota indica la altura final entre esos puntos. Una marca en la pieza recta tiene su propia referencia y medida.",
        }
      },
      {
        id: "rise-and-run",
        term: "↕ ↔",
        name: {
          en: "Read rise and run by direction",
          es: "Distingue la altura del avance horizontal",
        },
        body: {
          en: "An offset shifts the conduit onto a parallel line. In a simple side view, rise is the vertical change and run is the horizontal distance between the indicated points. If those labels read 3 in up and 7 in across, read each value in the direction of its dimension line.",
          es: "Un desplazamiento lleva la tubería a una línea paralela. En una vista lateral sencilla, la altura es el cambio vertical y el avance es la distancia horizontal entre los puntos indicados. Si las cotas indican 3 pulgadas hacia arriba y 7 en horizontal, lee cada valor en la dirección de su línea de cota.",
        }
      },
      {
        id: "mark-spacing",
        term: "A ↔ B",
        name: {
          en: "Find the endpoints of each dimension",
          es: "Busca los extremos de cada cota",
        },
        body: {
          en: "Offset height describes the shift between the parallel runs. Mark spacing describes how far apart the layout marks are on the straight piece. If a sketch labels the vertical shift 4 in and shows A to B as 9 in on the straight piece, A to B is the mark spacing.",
          es: "La altura del desplazamiento describe la separación vertical entre los tramos paralelos. La distancia entre marcas indica la separación de las marcas de trazado en la pieza recta. Si el dibujo indica un cambio vertical de 4 pulgadas y 9 pulgadas de A a B en la pieza recta, la cota de A a B corresponde a la distancia entre marcas.",
        }
      },
      {
        id: "bender-reference",
        term: "→ ★",
        name: {
          en: "Match the reference to the bender",
          es: "Identifica las referencias de la dobladora",
        },
        body: {
          en: "Klein’s guide shows an arrow for alignment and a star that references the back of the bend in a back-to-back layout. Take-up is an allowance for a stub-up layout. Check the head and the maker’s guide for the exact bender, conduit type and size.",
          es: "La guía de Klein muestra una flecha para la alineación y una estrella que señala el dorso del doblez en un trazado de dos dobleces de 90° consecutivos. La deducción de doblado es un ajuste de trazado para un doblez de 90° con tramo corto. Consulta el cabezal y la guía del fabricante para la dobladora, el tipo de tubería y el tamaño exactos.",
        }
      },
    ],
    sources: [
      {
        title: "Klein Tools, Conduit Bending Basics guide",
        url: "https://data.kleintools.com/sites/all/product_assets/documents/instructions/klein/ConduitBenderGuide.pdf",
      }
    ],
  },
  {
    id: "fundamentals",
    title: {
      en: "Electrical fundamentals",
      es: "Fundamentos de electricidad",
    },
    objective: {
      en: "Recognize volts, amperes and ohms, then use Ohm’s law to solve for a missing value in a simple resistor example.",
      es: "Reconoce los voltios, amperios y ohmios y usa la ley de Ohm para calcular un valor desconocido en un ejemplo sencillo con una resistencia.",
    },
    sections: [
      {
        id: "fundamentals-voltage",
        term: "V",
        name: {
          en: "Voltage is a difference between two points",
          es: "El voltaje es una diferencia entre dos puntos",
        },
        body: {
          en: "Voltage is the difference in electric potential between two points. Its unit is the volt (V). If a drawing marks 10 V across a resistor, the label refers to the two ends of that component.",
          es: "El voltaje es la diferencia de potencial eléctrico entre dos puntos. Su unidad es el voltio (V). Si un dibujo indica 10 V entre los extremos de una resistencia, la etiqueta se refiere a esos dos puntos.",
        }
      },
      {
        id: "fundamentals-current",
        term: "I",
        name: {
          en: "Current describes the flow of charge",
          es: "La corriente describe el flujo de carga",
        },
        body: {
          en: "Current tells you how much electric charge passes a point per unit of time. It is measured in amperes (A). A label of 2 A on a branch describes the current through that branch.",
          es: "La corriente indica cuánta carga eléctrica pasa por un punto por unidad de tiempo. Se mide en amperios (A). Una etiqueta de 2 A en una rama indica la corriente que circula por ella.",
        }
      },
      {
        id: "fundamentals-resistance",
        term: "R",
        name: {
          en: "Resistance limits current at a given voltage",
          es: "La resistencia limita la corriente para un voltaje dado",
        },
        body: {
          en: "Resistance is measured in ohms (Ω). At the same voltage, the ideal resistor with greater resistance carries less current. At 10 V, the model gives 2 A through 5 Ω and 1 A through 10 Ω.",
          es: "La resistencia se mide en ohmios (Ω). Con el mismo voltaje, por el resistor ideal de mayor resistencia circula menos corriente. Con 10 V, el modelo da 2 A para 5 Ω y 1 A para 10 Ω.",
        }
      },
      {
        id: "fundamentals-ohms-law",
        term: "V = I × R",
        name: {
          en: "Choose the equation for the missing value",
          es: "Elige la ecuación para el valor desconocido",
        },
        body: {
          en: "For an ideal resistor with fixed resistance, V = I × R. Divide voltage by resistance to find current (I = V ÷ R). Divide voltage by current to find resistance (R = V ÷ I). For example, 2 A through 7 Ω gives 14 V across the resistor.",
          es: "Para una resistencia ideal de valor fijo, V = I × R. Divide el voltaje por la resistencia para hallar la corriente (I = V ÷ R). Divide el voltaje por la corriente para hallar la resistencia (R = V ÷ I). Por ejemplo, 2 A a través de 7 Ω producen 14 V entre los extremos de la resistencia.",
        }
      },
    ],
    sources: [
      {
        title: "Fluke: Ohm’s law and electrical quantities",
        url: "https://www.fluke.com/en-us/learn/blog/electrical/what-is-ohms-law",
      },
      {
        title: "Fluke: Resistance",
        url: "https://www.fluke.com/en-us/learn/blog/electrical/what-is-resistance",
      }
    ],
  },
  {
    id: "guides",
    title: {
      en: "Read the electrical guides",
      es: "Interpreta las guías eléctricas",
    },
    objective: {
      en: "Choose the guide that answers your question, recognize the inputs behind its result, and identify the job information you still need to verify.",
      es: "Elige la guía que responde a tu pregunta, reconoce los datos de los que depende el resultado e identifica la información del proyecto que aún debes verificar.",
    },
    sections: [
      {
        id: "guides-panel",
        term: {
          en: "Panel Colors",
          es: "Colores del tablero",
        },
        name: {
          en: "The result follows the selected scheme",
          es: "El resultado sigue el esquema seleccionado",
        },
        body: {
          en: "Select a scheme and submit a circuit number. Panel Colors shows the phase and expected conductor color for that combination. Selecting a different scheme can change the displayed color. Match the scheme to the panel’s documented identification and verified job information.",
          es: "Selecciona un esquema y confirma el número de circuito. Colores del tablero muestra la fase y el color esperado del conductor para esa combinación. Al elegir otro esquema, el color que aparece puede cambiar. Usa la identificación documentada del tablero y la información verificada del proyecto para elegir el esquema que corresponda.",
        }
      },
      {
        id: "guides-conduit",
        term: {
          en: "Conduit Fill",
          es: "Ocupación de tubería",
        },
        name: {
          en: "Conduit fill compares cross-sectional area",
          es: "El llenado de tubería compara áreas transversales",
        },
        body: {
          en: "Conduit fill compares the area occupied by conductors with the area inside the raceway. The result depends on raceway type and size, plus conductor types, sizes and quantities. A different insulation type can change occupied area even when the conductor gauge stays the same.",
          es: "El llenado de tubería compara el área que ocupan los conductores con el área interior de la canalización. El resultado depende del tipo y tamaño de la canalización y del tipo, calibre y cantidad de conductores. Cambiar el aislamiento puede cambiar el área ocupada aunque el calibre sea el mismo.",
        }
      },
      {
        id: "guides-box",
        term: {
          en: "Box Fill",
          es: "Ocupación de cajas",
        },
        name: {
          en: "Box fill compares required and available volume",
          es: "El llenado de caja compara el volumen requerido con el disponible",
        },
        body: {
          en: "Box Fill compares the available box volume with the volume required by the contents you enter. Two boxes with the same face size can have different capacities. In Common box, match the shape, face size and depth. In Use stamped volume, enter the capacity marked on the exact box.",
          es: "Ocupación de cajas compara el volumen disponible con el requerido por los elementos que introduces. Dos cajas con el mismo tamaño frontal pueden tener capacidades distintas. En Caja común, elige la forma, el tamaño frontal y la profundidad que coincidan. En Volumen marcado, introduce la capacidad marcada en esa caja.",
        }
      },
      {
        id: "guides-ampacity",
        term: {
          en: "Wire Guide",
          es: "Guía de conductores",
        },
        name: {
          en: "Ampacity depends on the entered conditions",
          es: "La ampacidad depende de las condiciones indicadas",
        },
        body: {
          en: "Ampacity describes how much current a conductor can carry continuously under specified conditions. Wire Guide covers the supported copper and aluminum THHN / THWN-2 sizes. The result depends on the conductor size, the temperature rating of the equipment connections, the ambient temperature range and conductor grouping. You can review the temperature range in Advanced adjustments.",
          es: "La ampacidad indica cuánta corriente puede conducir de forma continua un conductor en las condiciones especificadas. La Guía de conductores cubre los calibres admitidos de cobre y aluminio THHN / THWN-2. El resultado depende del calibre, la temperatura nominal de las conexiones del equipo, el intervalo de temperatura ambiente y el agrupamiento de conductores. Puedes revisar el intervalo de temperatura en Ajustes avanzados.",
        }
      },
    ],
    sources: [
      {
        title: "WirIQ source: Panel Colors scheme lookup",
        url: "https://github.com/VegaDesigns/electrician-toolbox/blob/bbf50c3/src/screens/panelColors/PanelColorsScreen.tsx",
      },
      {
        title: "Southwire: Conduit fill and required inputs",
        url: "https://www.southwire.com/calculator-conduit",
      },
      {
        title: "Hubbell RACO: Example box dimensions and cubic capacity",
        url: "https://www.hubbell.com/raco/en/products/4-in-square-box-1-12-in-deep-w-1612-in-kos-cat-190/p/19464447",
      },
      {
        title: "Southwire: Ampacity calculator and condition factors",
        url: "https://www.southwire.com/calculators",
      },
      {
        title: "WirIQ source: Wire Guide inputs and result breakdown",
        url: "https://github.com/VegaDesigns/electrician-toolbox/blob/bbf50c3/src/screens/wireGuide/WireGuideScreen.tsx",
      },
      {
        title: "WirIQ • Box Fill screen and selection modes",
        url: "https://github.com/VegaDesigns/electrician-toolbox/blob/bbf50c3/src/screens/boxFill/BoxFillScreen.tsx#L280",
      }
    ],
  },
  TRADE_TALK_QUIZ_LESSON,
];
