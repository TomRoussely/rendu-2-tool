import type { Command } from "../renderers/shared";
import type { Live } from "../signal";
import type { AudioFeatures, Settings } from "../types";
export type EngineInput = {
  s: Settings;
  a: AudioFeatures;
  w: number;
  h: number;
  /** 1 = print geometry. Thumbnails and live frames sample fewer points. */
  quality: number;
  live: Live | null;
};
/** Every engine reads the same analysis and returns resolution-independent vectors. */
export type VisualEngine = (input: EngineInput) => Command[];
export const inks = (s: Settings) => ({
  main: s.foreground,
  second: s.colorMode === "multi" ? s.secondary : s.foreground,
  accent: s.colorMode === "mono" ? s.foreground : s.accent,
});
