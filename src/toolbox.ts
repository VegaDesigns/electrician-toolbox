/** Stable route names are also the only values saved in Favorites. */
export const tools = {
  workpad: { name: "Workpad", detail: "Feet, inches & fractions", keywords: "calculator math measure calculadora medida pies pulgadas fracciones" },
  "panel-colors": { name: "Panel Colors", detail: "Phase & wire color", keywords: "circuit number panel voltaje circuito colores de fase tablero" },
  bending: { name: "Bending", detail: "Marks & offsets", keywords: "conduit bender stub saddle emt doblado de tubo dobladora doblez dobleces desvíos desfases silla" },
  "job-board": { name: "Jobsite Lists", detail: "Materials & notes", keywords: "job board checklist listas de trabajo materiales notas" },
  "conduit-fill": { name: "Fill Guide", detail: "Conduit & box fill", keywords: "emt box fill guía de llenado cajas tuberías ocupación" },
  "wire-guide": { name: "Wire Guide", detail: "Ampacity & limits", keywords: "awg amps cable cobre guía de conductores ampacidad amperaje" },
  "trade-talk": { name: "Trade Talk", detail: "Terms & slang", keywords: "dictionary glossary diccionario términos jerga glosario" },
  "learn-practice": { name: "Learn", detail: "Lessons and quizzes", keywords: "practice quiz circuit test aprender examen práctica lecciones cuestionarios" },
} as const;
export type ToolId = keyof typeof tools;
export const toolIds = Object.keys(tools) as ToolId[];
export const defaultFavorites: ToolId[] = ["bending", "workpad", "panel-colors", "job-board"];
export function isProTool(id: ToolId) {
  return id === "wire-guide" || id === "conduit-fill";
}
export function isFavoriteSet(value: unknown): value is ToolId[] {
  return Array.isArray(value) && value.length === defaultFavorites.length
    && new Set(value).size === value.length
    && value.every(id => typeof id === "string" && Object.hasOwn(tools, id));
}
/** Moving an existing favorite swaps the slots so the set stays unique. */
export function assignFavorite(current: ToolId[], slot: number, id: ToolId): ToolId[] {
  if (slot < 0 || slot >= current.length || !Number.isInteger(slot)) return current;
  const next = current.slice();
  const old = current.indexOf(id);
  if (old !== -1) next[old] = current[slot];
  next[slot] = id;
  return next;
}
export function matchesTool(id: ToolId, query: string, translate: (s: string) => string) {
  const { name, detail, keywords } = tools[id];
  const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[-_/]+/g, " ");
  const text = normalize([translate(name), translate(detail), name, detail, keywords].join(" "));
  return normalize(query).trim().split(/\s+/).every(word => text.includes(word));
}
