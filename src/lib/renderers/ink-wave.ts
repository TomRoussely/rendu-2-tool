import type { AudioFeatures, Settings } from "../types";
import { rng } from "../types";
import { path, type Command, type Area, type Point } from "./shared";
import { waveform, contour } from "./waveform";
/** Engraved longitudinal strokes and short oblique hatching, all bounded by the source envelope. */
export function inkGeometry(
  s: Settings,
  a: AudioFeatures | null,
  area: Area,
): Command[] {
  const wave = waveform(s, a, area);
  if (!wave.length) return [];
  const c: Command[] = [],
    layers = 10 + Math.round(s.density * 50),
    texture = rng((a?.hash ?? 0) + s.seed * 7919);
  for (let j = 0; j <= layers; j++) {
    const fraction = -1 + (2 * j) / layers;
    const points = contour(wave, fraction);
    c.push(
      path(
        points,
        j % 7 === 0 ? s.accent : s.foreground,
        s.thickness * (0.35 + s.intensity * 0.6) * (j % 7 === 0 ? 1.4 : 1),
        false,
        undefined,
        s.smoothing > 0.1,
        0.65 + 0.3 * Math.abs(fraction),
      ),
    );
  }
  // Fine, deterministic cross-hatching is secondary ink texture; it never defines the waveform.
  const step = Math.max(2, Math.round(10 - s.density * 7));
  for (let i = 0; i < wave.length - step; i += step) {
    const p = wave[i],
      next = wave[i + step],
      height = p.lower - p.upper;
    if (height < 0.5) continue;
    const cuts = 2 + Math.floor(s.density * 5 + p.rms * 3);
    for (let j = 0; j < cuts; j++) {
      const f = (j + texture() * 0.35) / cuts,
        y = p.upper + height * f;
      const endY = Math.min(
        next.lower,
        Math.max(next.upper, y + height * (0.06 + s.distortion * 0.09)),
      );
      const points: Point[] = [
        [p.x, y],
        [next.x, endY],
      ];
      c.push(
        path(
          points,
          s.foreground,
          s.thickness * 0.45,
          false,
          undefined,
          false,
          0.3 + s.intensity * 0.3,
        ),
      );
    }
  }
  c.push(
    path(contour(wave, -1), s.foreground, s.thickness * 1.1),
    path(contour(wave, 1), s.foreground, s.thickness * 1.1),
  );
  return c;
}
