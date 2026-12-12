/** Declarative engine parameters: defaults, validation and UI controls share this list. */
export type Param = {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit?: string;
  hint: string;
};
export const RADIAL_PARAMS = [
  {
    key: "rings",
    label: "Nombre d’anneaux",
    min: 8,
    max: 120,
    step: 1,
    value: 54,
    hint: "Un tour = une portion du morceau, calée sur le tempo",
  },
  {
    key: "inner",
    label: "Rayon intérieur",
    min: 0.03,
    max: 0.8,
    step: 0.01,
    value: 0.2,
    hint: "Vide central",
  },
  {
    key: "outer",
    label: "Rayon extérieur",
    min: 0.4,
    max: 1.4,
    step: 0.01,
    value: 0.98,
    hint: "Au-delà de 100 %, la forme sort du cadre",
  },
  {
    key: "deform",
    label: "Déformation",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.6,
    hint: "L’énergie écarte les sillons, le calme les resserre",
  },
  {
    key: "density",
    label: "Densité",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.45,
    hint: "Sillons secondaires, ajoutés là où le RMS est fort",
  },
  {
    key: "thickness",
    label: "Épaisseur des lignes",
    min: 0.1,
    max: 2,
    step: 0.01,
    value: 0.9,
    hint: "Échelle de l’onde portée par chaque anneau",
  },
  {
    key: "spacing",
    label: "Espacement",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.35,
    hint: "Blanc conservé entre deux anneaux",
  },
  {
    key: "smoothing",
    label: "Lissage",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.25,
    hint: "Du grain de l’onde brute au relief général",
  },
  {
    key: "rotation",
    label: "Rotation",
    min: 0,
    max: 360,
    step: 1,
    value: 0,
    unit: "°",
    hint: "Angle de départ du morceau",
  },
  {
    key: "opening",
    label: "Ouverture angulaire",
    min: 0,
    max: 300,
    step: 1,
    value: 0,
    unit: "°",
    hint: "Le morceau entier se replie dans l’arc restant",
  },
  {
    key: "cuts",
    label: "Intensité des découpes",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.4,
    hint: "Les attaques fendent les anneaux et séparent les secteurs",
  },
  {
    key: "frequency",
    label: "Sensibilité aux fréquences",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.5,
    hint: "Basses : masse. Aigus : bord des lignes",
  },
  {
    key: "scale",
    label: "Échelle",
    min: 0.4,
    max: 2.2,
    step: 0.01,
    value: 1,
    hint: "Taille dans la page",
  },
] as const satisfies readonly Param[];
export const FLOW_PARAMS = [
  {
    key: "lines",
    label: "Nombre de lignes",
    min: 16,
    max: 260,
    step: 1,
    value: 130,
    hint: "Chaque ligne suit sa propre bande de fréquences",
  },
  {
    key: "density",
    label: "Densité",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.3,
    hint: "Fils de trame, posés sur les attaques",
  },
  {
    key: "spacing",
    label: "Espacement",
    min: 0.2,
    max: 2,
    step: 0.01,
    value: 1,
    hint: "Écart entre les lignes",
  },
  {
    key: "amplitude",
    label: "Amplitude",
    min: 0,
    max: 2,
    step: 0.01,
    value: 1,
    hint: "Relief tiré du spectre et de l’onde",
  },
  {
    key: "distort",
    label: "Distorsion",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.5,
    hint: "L’énergie cumulée tord la surface",
  },
  {
    key: "compression",
    label: "Compression",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.7,
    hint: "Le calme pince, l’intensité dilate",
  },
  {
    key: "stretch",
    label: "Étirement",
    min: 0.4,
    max: 2,
    step: 0.01,
    value: 1,
    hint: "Longueur de l’axe du temps",
  },
  {
    key: "depth",
    label: "Profondeur",
    min: 0,
    max: 2,
    step: 0.01,
    value: 1,
    hint: "Volume vers la caméra",
  },
  {
    key: "perspective",
    label: "Perspective",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.45,
    hint: "Focale de la caméra",
  },
  {
    key: "rotation",
    label: "Rotation",
    min: -180,
    max: 180,
    step: 1,
    value: 62,
    unit: "°",
    hint: "Direction du temps dans la page",
  },
  {
    key: "smoothing",
    label: "Lissage",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.4,
    hint: "Du détail nerveux au drapé",
  },
  {
    key: "thickness",
    label: "Épaisseur des lignes",
    min: 0.1,
    max: 3,
    step: 0.01,
    value: 0.7,
    hint: "Graisse du trait",
  },
  {
    key: "frequency",
    label: "Sensibilité aux fréquences",
    min: 0,
    max: 1,
    step: 0.01,
    value: 0.5,
    hint: "Différencie les bandes entre elles",
  },
  {
    key: "scale",
    label: "Échelle",
    min: 0.4,
    max: 2.2,
    step: 0.01,
    value: 1,
    hint: "Taille dans la page",
  },
] as const satisfies readonly Param[];
export type RadialParams = Record<
  (typeof RADIAL_PARAMS)[number]["key"],
  number
>;
export type FlowParams = Record<(typeof FLOW_PARAMS)[number]["key"], number>;
const defaults = (list: readonly Param[]) =>
  Object.fromEntries(list.map((p) => [p.key, p.value]));
export const RADIAL_DEFAULTS = defaults(RADIAL_PARAMS) as RadialParams;
export const FLOW_DEFAULTS = defaults(FLOW_PARAMS) as FlowParams;
/** Returns null when a stored engine block is malformed or out of bounds. */
export function validParams(
  value: unknown,
  list: readonly Param[],
): Record<string, number> | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>,
    out: Record<string, number> = {};
  for (const p of list) {
    const n = v[p.key] ?? p.value;
    if (typeof n !== "number" || !(n >= p.min && n <= p.max)) return null;
    out[p.key] = n;
  }
  return out;
}
