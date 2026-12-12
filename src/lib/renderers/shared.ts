import { PRESETS } from "../presets";
import {
  dimensions,
  rng,
  timeLabel,
  type AudioFeatures,
  type FontName,
  type Settings,
} from "../types";
export type Point = [number, number];
type Common = {
  opacity?: number;
  clip?: [number, number, number, number];
  viewport?: [number, number, number, number];
  transform?: { cx: number; cy: number; angle: number };
};
export type Command = Common &
  (
    | { kind: "rect"; x: number; y: number; w: number; h: number; fill: string }
    | {
        kind: "path";
        points: Point[];
        stroke: string;
        width: number;
        closed?: boolean;
        fill?: string;
        smooth?: boolean;
      }
    | {
        kind: "text";
        x: number;
        y: number;
        text: string;
        size: number;
        fill: string;
        font: FontName;
        align?: CanvasTextAlign;
        maxWidth?: number;
        rotation?: number;
        weight?: number;
        /** Letter spacing in em. */
        tracking?: number;
      }
    /** Many flat [x0, y0, x1, y1…] outlines sharing one style. */
    | {
        kind: "shape";
        paths: ArrayLike<number>[];
        fill?: string;
        stroke?: string;
        width?: number;
      }
    /** Clipped, then shifted: one half of a composition sliced by its title. */
    | { kind: "group"; children: Command[]; dx: number; dy: number }
  );
export type Area = { x: number; y: number; w: number; h: number };
export function sample(values: readonly number[], position: number) {
  if (!values.length) return 0;
  const p = Math.max(0, Math.min(1, position)) * (values.length - 1),
    i = Math.floor(p);
  return (
    values[i] +
    (values[Math.min(i + 1, values.length - 1)] - values[i]) * (p - i)
  );
}
/** Smooth only real samples, with no synthetic oscillator or random waveform. */
export function smooth(values: number[], radius = 2) {
  return values.map((_, i) => {
    let sum = 0,
      weight = 0;
    for (let j = -radius; j <= radius; j++) {
      const w = radius + 1 - Math.abs(j);
      sum += values[Math.max(0, Math.min(values.length - 1, i + j))] * w;
      weight += w;
    }
    return sum / weight;
  });
}
export function tracks(a: AudioFeatures | null) {
  return {
    peaks: a?.peakEnvelope ?? [],
    rms: a?.loudnessEnvelope ?? [],
    onsets: a?.onsetEnvelope ?? [],
    bass: smooth(a?.frames.map((f) => f.bass) ?? []),
    mid: smooth(a?.frames.map((f) => f.mid) ?? []),
    high: smooth(a?.frames.map((f) => f.high) ?? []),
    brightness: smooth(a?.frames.map((f) => f.brightness) ?? []),
  };
}
export function frame(s: Settings, a: AudioFeatures | null) {
  const [w, h] = dimensions(s);
  return {
    w,
    h,
    m: 28 + s.spacing * 42,
    phase: rng((a?.hash ?? 0) + s.seed * 1537)() * Math.PI * 2,
  };
}
export const rectangle = (
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  opacity = 1,
): Command => ({ kind: "rect", x, y, w, h, fill, opacity });
export const text = (
  x: number,
  y: number,
  value: string,
  size: number,
  fill: string,
  font: FontName = "IBM Plex Mono",
  maxWidth = 720,
  align: CanvasTextAlign = "left",
): Extract<Command, { kind: "text" }> => ({
  kind: "text",
  x,
  y,
  text: value,
  size,
  fill,
  font,
  maxWidth,
  align,
});
export const path = (
  points: Point[],
  stroke: string,
  width = 1,
  closed = false,
  fill?: string,
  smooth = false,
  opacity = 1,
): Command => ({
  kind: "path",
  points,
  stroke,
  width,
  closed,
  fill,
  smooth,
  opacity,
});
export function titleLines(title: string, maxChars = 11): string[] {
  const input = title.toUpperCase().split("\n").filter(Boolean);
  if (input.length !== 1) return input.slice(0, 3);
  const words = input[0].split(/\s+/),
    lines: string[] = [];
  for (const word of words) {
    if (
      !lines.length ||
      (lines.at(-1)!.length + word.length + 1 > maxChars && lines.length < 3)
    )
      lines.push(word);
    else lines[lines.length - 1] += " " + word;
  }
  return lines;
}
export function metadata(
  s: Settings,
  a: AudioFeatures | null,
  x: number,
  y: number,
  w: number,
): Command[] {
  return [
    text(
      x,
      y,
      s.artist.toUpperCase(),
      20,
      s.typeColor,
      "Anton",
      Math.max(60, w - 145),
    ),
    ...(a?.bpm
      ? [
          text(
            x + w,
            y,
            `≈ ${a.bpm} BPM`,
            12,
            s.typeColor,
            "IBM Plex Mono",
            130,
            "right",
          ),
        ]
      : []),
    text(
      x,
      y + 25,
      s.subtitle.toUpperCase(),
      10,
      s.typeColor,
      "IBM Plex Mono",
      w,
    ),
    text(
      x,
      y + 49,
      [s.genre.toUpperCase(), s.date].filter(Boolean).join(" / "),
      10,
      s.accent,
      "IBM Plex Mono",
      Math.max(60, w - 150),
    ),
    text(
      x + w,
      y + 49,
      a ? `${timeLabel(a.duration)} / AUDIO PRINT` : "IMPORT YOUR AUDIO",
      9,
      s.typeColor,
      "IBM Plex Mono",
      145,
      "right",
    ),
  ];
}
export function paper(s: Settings, a: AudioFeatures | null): Command[] {
  const { w, h } = frame(s, a);
  return [rectangle(0, 0, w, h, s.background)];
}
export function finish(s: Settings, a: AudioFeatures | null): Command[] {
  const { w, h, m } = frame(s, a),
    c: Command[] = [];
  c.push(
    text(
      m,
      h - 17,
      "SOUNDPRINT® / " +
        (PRESETS.find((p) => p.id === s.preset)?.name ?? s.preset),
      8,
      s.typeColor,
    ),
    text(
      w - m,
      h - 17,
      a
        ? `SP—${a.hash.toString(16).toUpperCase()} / ${String(s.seed + 1).padStart(2, "0")}`
        : "NO AUDIO / WAITING FOR SIGNAL",
      8,
      s.typeColor,
      "IBM Plex Mono",
      350,
      "right",
    ),
  );
  const random = rng((a?.hash ?? 0) + 311 + s.seed);
  for (let i = 0; i < 4200 * s.grain; i++)
    c.push(
      rectangle(
        random() * w,
        random() * h,
        random() * 1.5 + 0.5,
        random() * 1.5 + 0.5,
        random() > 0.5 ? s.foreground : s.background,
        0.06 + random() * 0.12,
      ),
    );
  return c;
}
