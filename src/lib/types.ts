import {
  FLOW_DEFAULTS,
  RADIAL_DEFAULTS,
  type FlowParams,
  type RadialParams,
} from "./engines/params";
export type Preset =
  "radial-cut" | "flow-distort" | "raw" | "radial" | "flow" | "type" | "rings";
export type FontName = "Anton" | "IBM Plex Mono" | "Inter Tight";
export type Bands = { bass: number; mid: number; high: number };
export type AudioFrame = Bands & {
  time: number;
  rms: number;
  centroid: number;
  brightness: number;
  onset: number;
};
/** Envelopes of the entire file. Every decoded sample falls in exactly one bin. */
export type AudioDetail = {
  positive: Float32Array;
  negative: Float32Array;
  rms: Float32Array;
  low: Float32Array;
  mid: Float32Array;
  high: Float32Array;
};
export type AudioFeatures = {
  hash: number;
  duration: number;
  sampleRate: number;
  rms: number;
  peak: number;
  bands: Bands;
  waveform: number[];
  waveformDetail: { positive: number[]; negative: number[]; rms: number[] };
  spectrum: number[];
  frames: AudioFrame[];
  rmsEnvelope: number[];
  peakEnvelope: number[];
  loudnessEnvelope: number[];
  onsetEnvelope: number[];
  centroid: number;
  brightness: number;
  variation: number;
  dynamicRange: number;
  channels: number;
  bpm: number | null;
  confidence: number;
  /** Unrounded beat length in seconds, when a tempo is found. */
  beat: number | null;
  detail: AudioDetail;
  /** Positive RMS attacks, sampled at `attackRate` Hz over the whole file. */
  attacks: Float32Array;
  attackRate: number;
  /** Row-major [frame][band] log-spaced spectral magnitudes. */
  spectro: { bands: number; frames: number; data: Float32Array };
};
export type AudioAnalysis = AudioFeatures;
export type Settings = {
  preset: Preset;
  seed: number;
  artist: string;
  title: string;
  subtitle: string;
  genre: string;
  date: string;
  background: string;
  foreground: string;
  accent: string;
  intensity: number;
  density: number;
  scale: number;
  grain: number;
  spacing: number;
  smoothing: number;
  thickness: number;
  distortion: number;
  orientation: "horizontal" | "vertical" | "diagonal";
  font: FontName;
  typeScale: number;
  secondary: string;
  typeColor: string;
  colorMode: "mono" | "duo" | "multi";
  weight: number;
  tracking: number;
  align: "left" | "center" | "right";
  titlePosition: "auto" | "top" | "middle" | "bottom";
  titleMode: "cut" | "over";
  notes: string;
  showData: boolean;
  format: "square" | "portrait" | "a4" | "a3" | "a2" | "custom";
  landscape: boolean;
  customWidth: number;
  customHeight: number;
  dpi: number;
  radial: RadialParams;
  flow: FlowParams;
};
export const DEFAULTS: Settings = {
  preset: "radial-cut",
  seed: 0,
  artist: "UNKNOWN FREQUENCIES",
  title: "YOUR\nSOUND.",
  subtitle: "AN EXPERIMENT IN SOUND & FORM",
  genre: "",
  date: "",
  background: "#ecebe6",
  foreground: "#0c0c0d",
  accent: "#ff3d14",
  secondary: "#6f6d68",
  typeColor: "#0c0c0d",
  colorMode: "duo",
  weight: 800,
  tracking: 0,
  align: "left",
  titlePosition: "auto",
  titleMode: "cut",
  notes: "",
  showData: true,
  intensity: 0.7,
  density: 0.6,
  scale: 1,
  grain: 0.12,
  spacing: 0.4,
  smoothing: 0.2,
  thickness: 1,
  distortion: 0.35,
  orientation: "horizontal",
  font: "Inter Tight",
  typeScale: 1,
  format: "portrait",
  landscape: false,
  customWidth: 300,
  customHeight: 400,
  dpi: 300,
  radial: RADIAL_DEFAULTS,
  flow: FLOW_DEFAULTS,
};
type FormatSettings = Pick<
  Settings,
  "format" | "landscape" | "customWidth" | "customHeight"
>;
/** Physical print size in millimetres. 4:5 and 1:1 are 8 inches wide. */
export function printSize(s: FormatSettings): [number, number] {
  const size: [number, number] =
    s.format === "custom"
      ? [s.customWidth, s.customHeight]
      : s.format === "square"
        ? [203.2, 203.2]
        : s.format === "portrait"
          ? [203.2, 254]
          : ({ a4: [210, 297], a3: [297, 420], a2: [420, 594] }[s.format] as [
              number,
              number,
            ]);
  return s.landscape && s.format !== "custom" ? [size[1], size[0]] : size;
}
/** Poster units: the short side always measures 800. */
export function dimensions(s: FormatSettings): [number, number] {
  const [w, h] = printSize(s),
    k = 800 / Math.min(w, h);
  return [w * k, h * k];
}
export function exportPixels(s: FormatSettings & { dpi: number }) {
  return printSize(s).map((mm) => Math.round((mm / 25.4) * s.dpi)) as [
    number,
    number,
  ];
}
export function timeLabel(n: number) {
  return `${Math.floor(n / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(n % 60)
    .toString()
    .padStart(2, "0")}`;
}
export function rng(seed: number) {
  let a = seed | 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
