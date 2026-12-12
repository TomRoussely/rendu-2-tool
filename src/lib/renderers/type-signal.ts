import type { AudioFeatures, Settings } from "../types";
import { text, path, type Command, type Area } from "./shared";
import { waveform, contour } from "./waveform";
export function typeSignalGeometry(
  s: Settings,
  a: AudioFeatures | null,
  area: Area,
): Command[] {
  const wave = waveform(s, a, area);
  if (!wave.length) return [];
  const c: Command[] = [],
    title = s.title.toUpperCase().replaceAll("\n", " "),
    size = area.h * 0.84 * s.typeScale,
    cy = area.y + area.h / 2,
    base = text(
      area.x + area.w / 2,
      cy + size * 0.36,
      title,
      size,
      s.foreground,
      s.font,
      area.w * s.scale,
      "center",
    );
  // A faint readable master lies beneath the waveform-clipped letterpress treatment.
  c.push({ ...base, opacity: 0.13, clip: [area.x, area.y, area.w, area.h] });
  const stride = Math.max(1, Math.round(8 - s.density * 6));
  for (let i = 0; i < wave.length; i += stride) {
    const p = wave[i],
      next = wave[Math.min(wave.length - 1, i + stride)];
    const width = Math.max(0.5, next.x - p.x + 0.3),
      height = p.lower - p.upper;
    if (height < 0.2) continue;
    const shift =
      (p.rms - (wave[Math.max(0, i - stride)]?.rms ?? 0)) *
      area.h *
      0.16 *
      s.distortion;
    const onset = p.onset * 15 * s.distortion * s.intensity;
    c.push({
      ...base,
      y: base.kind === "text" ? base.y + shift - onset : cy,
      clip: [p.x, p.upper, width, height],
      opacity: 0.9,
    });
    if (s.intensity > 0)
      c.push({
        ...path(
          [
            [p.x, p.upper],
            [next.x, next.upper],
          ],
          s.accent,
          s.thickness * s.intensity * 0.65,
        ),
        opacity: 0.7,
      });
  }
  c.push(path(contour(wave, 1), s.accent, s.thickness * 0.6));
  return c;
}
