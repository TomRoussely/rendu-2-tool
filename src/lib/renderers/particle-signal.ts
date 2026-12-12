import type { AudioFeatures, Settings } from "../types";
import { rng } from "../types";
import { type Command, type Area, path } from "./shared";
import { waveform, contour } from "./waveform";
/** Seeded marks occupy measured waveform columns; time positions never get shuffled. */
export function particleGeometry(
  s: Settings,
  a: AudioFeatures | null,
  area: Area,
): Command[] {
  const wave = waveform(s, a, area);
  if (!wave.length) return [];
  const random = rng((a?.hash ?? 0) + s.seed * 7919),
    c: Command[] = [],
    stride = Math.max(1, Math.round(5 - s.density * 4));
  for (let i = 0; i < wave.length; i += stride) {
    const p = wave[i],
      height = p.lower - p.upper;
    if (height < 0.2) continue;
    const marks = Math.floor(
      (12 + s.density * 120) *
        (p.peak * 0.6 + p.energy * 0.4) *
        (0.5 + s.intensity * 0.7),
    );
    for (let j = 0; j < marks; j++) {
      const t = random(),
        offset =
          (random() - 0.5) *
          s.distortion *
          (wave[Math.min(wave.length - 1, i + stride)].x - p.x);
      const size = (1.2 + random() * 1.8 + p.energy * 1.2) * s.thickness;
      const x = p.x + offset,
        y = p.upper + t * height;
      const r = size / 2;
      c.push(
        path(
          [
            [x - r, y],
            [x, y - r],
            [x + r, y],
            [x, y + r],
          ],
          j % 5 === 0 ? s.accent : s.foreground,
          0.25,
          true,
          j % 5 === 0 ? s.accent : s.foreground,
          false,
          0.45 + random() * 0.5,
        ),
      );
    }
  }
  c.push(
    path(
      contour(wave, -1),
      s.accent,
      s.thickness * 0.35,
      false,
      undefined,
      s.smoothing > 0.1,
      0.35,
    ),
    path(
      contour(wave, 1),
      s.foreground,
      s.thickness * 0.35,
      false,
      undefined,
      s.smoothing > 0.1,
      0.35,
    ),
  );
  return c;
}
