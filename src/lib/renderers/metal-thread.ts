import type { AudioFeatures, Settings } from "../types";
import { path, type Command, type Area } from "./shared";
import { waveform, contour } from "./waveform";
function mix(a: string, b: string, t: number) {
  const ca = parseInt(a.slice(1), 16),
    cb = parseInt(b.slice(1), 16);
  return (
    "#" +
    [16, 8, 0]
      .map((shift) =>
        Math.round(((ca >> shift) & 255) * (1 - t) + ((cb >> shift) & 255) * t)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
/** Edge, body and highlight strokes follow the very same amplitude contour. */
export function metalGeometry(
  s: Settings,
  a: AudioFeatures | null,
  area: Area,
): Command[] {
  const wave = waveform(s, a, area);
  if (!wave.length) return [];
  const c: Command[] = [],
    layers = 4 + Math.round(s.density * 10);
  for (let j = 0; j <= layers; j++) {
    const q = -1 + (2 * j) / layers;
    const points = contour(wave, q);
    const shine = (j % 4) / 3,
      body = mix(s.accent, s.foreground, 0.35 + shine * 0.6);
    c.push(
      path(
        points,
        mix(s.background, s.foreground, 0.24),
        s.thickness * (5 + s.intensity * 2),
        false,
        undefined,
        true,
        0.85,
      ),
    );
    c.push(
      path(
        points,
        body,
        s.thickness * (2 + s.intensity * 0.8),
        false,
        undefined,
        true,
      ),
    );
    const glint = points.map(
      ([x, y], i) =>
        [
          x,
          y -
            Math.min(
              s.thickness * 0.8,
              (wave[i].lower - wave[i].upper) * 0.025,
            ),
        ] as [number, number],
    );
    c.push(
      path(
        glint,
        s.foreground,
        s.thickness * 0.65,
        false,
        undefined,
        true,
        0.45 + shine * 0.5,
      ),
    );
  }
  return c;
}
