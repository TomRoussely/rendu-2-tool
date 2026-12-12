import type { AudioFeatures, Settings } from "./types";
import { inkGeometry } from "./renderers/ink-wave";
import { metalGeometry } from "./renderers/metal-thread";
import { liquidGeometry } from "./renderers/liquid-signal";
import { typeSignalGeometry } from "./renderers/type-signal";
import { particleGeometry } from "./renderers/particle-signal";
import { waveformPoster } from "./renderers/waveform-poster";
import { orient, orientedArea } from "./renderers/waveform";
import type { Area } from "./renderers/shared";
import { ENGINES, enginePoster } from "./engines/poster";
import type { Live } from "./signal";
export type { Command, Point } from "./renderers/shared";
export { sample } from "./renderers/shared";
// Stable internal IDs retain existing user settings; public names describe the new treatments.
const geometry: Record<
  Exclude<Settings["preset"], "radial-cut" | "flow-distort">,
  typeof inkGeometry
> = {
  raw: inkGeometry,
  radial: metalGeometry,
  flow: liquidGeometry,
  type: typeSignalGeometry,
  rings: particleGeometry,
};
export function styleCommands(
  s: Settings,
  a: AudioFeatures | null,
  area: Area,
) {
  const engine = ENGINES[s.preset];
  if (engine)
    return a && a.peak > 1e-8
      ? engine({ s, a, w: area.w, h: area.h, quality: 1, live: null })
      : [];
  const transformed = orientedArea(s, area);
  return orient(
    geometry[s.preset as keyof typeof geometry](s, a, transformed.area),
    s,
    area,
  );
}
export function renderPreset(
  s: Settings,
  a: AudioFeatures | null,
  quality = 1,
  live: Live | null = null,
) {
  const engine = ENGINES[s.preset];
  if (engine) return enginePoster(s, a, engine, quality, live);
  // Waveform styles breathe with the measured level while keeping their drawing.
  const played = live
    ? {
        ...s,
        intensity: s.intensity * (0.55 + live.level * 0.75),
        distortion: Math.min(1, s.distortion * (0.6 + live.attack * 1.6)),
      }
    : s;
  return waveformPoster(s, a, (area) => styleCommands(played, a, area));
}
