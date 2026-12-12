import type { AudioFeatures, Settings } from "../types";
import { path, type Command, type Area, type Point } from "./shared";
import { waveform } from "./waveform";
export function liquidGeometry(
  s: Settings,
  a: AudioFeatures | null,
  area: Area,
): Command[] {
  const wave = waveform(s, a, area);
  if (!wave.length) return [];
  const c: Command[] = [],
    layers = 3 + Math.round(s.density * 10);
  for (let j = 0; j < layers; j++) {
    const top: Point[] = [],
      bottom: Point[] = [],
      q = -1 + (j * 2) / layers;
    for (const p of wave) {
      const bandWidth =
        (2 / layers) * Math.min(0.94, 0.4 + s.thickness * 0.1 + p.rms * 0.25);
      const y = (fraction: number) =>
        p.center +
        (fraction < 0 ? p.center - p.upper : p.lower - p.center) * fraction;
      top.push([p.x, y(q)]);
      bottom.unshift([p.x, y(Math.min(1, q + bandWidth))]);
    }
    c.push(
      path(
        [...top, ...bottom],
        j % 3 === 0 ? s.accent : s.foreground,
        s.thickness * (0.35 + s.intensity * 0.45),
        true,
        j % 3 === 0 ? s.accent : s.foreground,
        true,
        0.6 + (0.35 * j) / layers,
      ),
    );
  }
  return c;
}
