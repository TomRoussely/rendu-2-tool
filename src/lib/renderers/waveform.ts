import type { AudioFeatures, Settings } from "../types";
import { smooth, sample, type Area, type Point, type Command } from "./shared";
export type WavePoint = {
  t: number;
  x: number;
  center: number;
  upper: number;
  lower: number;
  peak: number;
  rms: number;
  onset: number;
  energy: number;
};
/** Retain every source peak while reducing resolution; never decimate by skipping bins. */
export function pool(
  values: readonly number[],
  count: number,
  mode: "peak" | "rms" = "peak",
): number[] {
  return Array.from({ length: count }, (_, i) => {
    const start = Math.floor((i * values.length) / count),
      end = Math.max(start + 1, Math.floor(((i + 1) * values.length) / count));
    let sum = 0,
      peak = 0,
      n = 0;
    for (let j = start; j < Math.min(end, values.length); j++) {
      peak = Math.max(peak, values[j]);
      sum += values[j] ** 2;
      n++;
    }
    return mode === "peak" ? peak : Math.sqrt(sum / Math.max(1, n));
  });
}
/** All five engines share this monotonic time-domain spine. No random phase or rescheduling. */
export function waveform(
  s: Settings,
  a: AudioFeatures | null,
  area: Area,
): WavePoint[] {
  if (!a || a.peak <= 1e-8) return [];
  const source = a.waveformDetail,
    count = Math.min(source.positive.length, Math.round(256 + s.density * 768)),
    radius = Math.round(s.smoothing * 10);
  const positive = smooth(pool(source.positive, count), radius),
    negative = smooth(pool(source.negative, count), radius),
    rms = smooth(pool(source.rms, count, "rms"), radius);
  const brightness = a.frames.map((f) => f.brightness);
  const gain = area.h * 0.4 * s.scale * (0.55 + s.intensity * 0.48),
    span = area.w * s.scale;
  return positive.map((p, i) => {
    const t = i / Math.max(1, count - 1),
      level = rms[i],
      previous = rms[Math.max(0, i - 1)],
      onset = sample(a.onsetEnvelope, t);
    const center =
      area.y + area.h / 2 + (level - previous) * gain * s.distortion * 1.6;
    const bend = 1 + s.distortion * onset * 0.3;
    return {
      t,
      x: area.x + area.w / 2 + (t - 0.5) * span,
      center,
      upper: center - Math.pow(Math.max(0, p), 0.7) * gain * bend,
      lower: center + Math.pow(Math.max(0, negative[i]), 0.7) * gain * bend,
      peak: Math.max(p, negative[i]),
      rms: level,
      onset,
      energy: sample(brightness, t),
    };
  });
}
export function contour(wave: WavePoint[], fraction: number): Point[] {
  return wave.map((p) => [
    p.x,
    fraction < 0
      ? p.center + (p.upper - p.center) * -fraction
      : p.center + (p.lower - p.center) * fraction,
  ]);
}
export function orientedArea(s: Settings, a: Area) {
  const cx = a.x + a.w / 2,
    cy = a.y + a.h / 2,
    angle =
      s.orientation === "vertical"
        ? Math.PI / 2
        : s.orientation === "diagonal"
          ? -Math.PI / 6
          : 0;
  let w = a.w,
    h = a.h;
  if (s.orientation === "vertical") [w, h] = [h, w];
  if (s.orientation === "diagonal") {
    const fit = Math.min(
      w / (w * Math.cos(angle) + h * Math.abs(Math.sin(angle))),
      h / (w * Math.abs(Math.sin(angle)) + h * Math.cos(angle)),
    );
    w *= fit;
    h *= fit;
  }
  return {
    area: { x: cx - w / 2, y: cy - h / 2, w, h },
    transform: { cx, cy, angle },
  };
}
export function orient(
  commands: Command[],
  s: Settings,
  area: Area,
): Command[] {
  const { transform } = orientedArea(s, area);
  return commands.map((c) => ({
    ...c,
    viewport: [area.x, area.y, area.w, area.h],
    transform,
  }));
}
