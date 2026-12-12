import type { Preset, Settings } from "./types";
export const PRESETS: {
  id: Preset;
  name: string;
  tag: string;
  description: string;
  /** Background, main, accent, secondary. */
  colors: [string, string, string, string];
}[] = [
  {
    id: "radial-cut",
    name: "RADIAL CUT",
    tag: "01 / GROOVES",
    description: "Le morceau entier, gravé en un seul sillon.",
    colors: ["#ecebe6", "#0c0c0d", "#ff3d14", "#6f6d68"],
  },
  {
    id: "flow-distort",
    name: "FLOW DISTORT",
    tag: "02 / SURFACE",
    description: "Une surface tissée par le spectre, tordue par l’énergie.",
    colors: ["#0d0d0f", "#eceae3", "#ff5a1f", "#8d99a6"],
  },
  {
    id: "raw",
    name: "INK WAVE",
    tag: "03 / ENGRAVED",
    description: "Une empreinte gravée dans le signal.",
    colors: ["#080809", "#f0f0ec", "#c6ff42", "#8a8a86"],
  },
  {
    id: "radial",
    name: "METAL THREAD",
    tag: "04 / FILAMENTS",
    description: "Des filaments tendus sur ton onde.",
    colors: ["#13151c", "#f3ede1", "#b0bbfa", "#8f8a80"],
  },
  {
    id: "flow",
    name: "LIQUID SIGNAL",
    tag: "05 / RIBBONS",
    description: "Les contours du son deviennent matière.",
    colors: ["#e8e4db", "#1c2626", "#e94e32", "#7a7f7a"],
  },
  {
    id: "type",
    name: "TYPE SIGNAL",
    tag: "06 / TYPEFORM",
    description: "La waveform sculpte la lettre.",
    colors: ["#c6ff42", "#10110c", "#626a44", "#3c4028"],
  },
  {
    id: "rings",
    name: "PARTICLE SIGNAL",
    tag: "07 / PARTICLES",
    description: "Des particules dessinent ton onde.",
    colors: ["#151716", "#f0f0ec", "#e2a776", "#8a8a86"],
  },
];
export function applyPreset(s: Settings, id: Preset): Settings {
  const p = PRESETS.find((p) => p.id === id)!;
  return {
    ...s,
    preset: id,
    background: p.colors[0],
    foreground: p.colors[1],
    accent: p.colors[2],
    secondary: p.colors[3],
    typeColor: p.colors[1],
  };
}
