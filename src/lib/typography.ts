import type { Command } from "./renderers/shared";
import { text } from "./renderers/shared";
import type { FontName, Settings } from "./types";
export const FONTS: { name: FontName; label: string; weights: boolean }[] = [
  { name: "Inter Tight", label: "Inter Tight · grotesque", weights: true },
  { name: "Anton", label: "Anton · condensée", weights: false },
  { name: "IBM Plex Mono", label: "IBM Plex Mono", weights: false },
];
/** Anton and Plex ship one weight; asking for more would fake a bold. */
export const weightOf = (font: FontName, weight: number) =>
  font === "Inter Tight" ? weight : 400;
let ruler: CanvasRenderingContext2D | null = null;
/** Advance width at size 1. Falls back to an average outside the browser (tests). */
export function measure(
  value: string,
  font: FontName,
  weight: number,
  tracking = 0,
): number {
  const extra = Math.max(0, value.length - 1) * tracking;
  if (typeof document === "undefined")
    return (
      value.length *
        (font === "Anton" ? 0.45 : font === "IBM Plex Mono" ? 0.6 : 0.62) +
      extra
    );
  ruler ??= document.createElement("canvas").getContext("2d")!;
  ruler.font = `${weightOf(font, weight)} 100px "${font}"`;
  return ruler.measureText(value).width / 100 + extra;
}
const CAP: Record<FontName, number> = {
  Anton: 0.86,
  "IBM Plex Mono": 0.7,
  "Inter Tight": 0.73,
};
/** Every way to break words over at most `max` lines; manual breaks always win. */
function breaks(title: string, max: number): string[][] {
  const manual = title
    .toUpperCase()
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (manual.length !== 1) return [manual.slice(0, 4)];
  const words = manual[0].split(/\s+/),
    out: string[][] = [];
  const walk = (from: number, lines: string[]) => {
    if (from === words.length) return void out.push(lines);
    if (lines.length === max) return;
    for (let to = from + 1; to <= words.length; to++)
      walk(to, [...lines, words.slice(from, to).join(" ")]);
  };
  // Long titles would explode combinatorially: fall back to even chunks.
  if (words.length > 12) {
    const per = Math.ceil(words.length / max);
    return [
      Array.from({ length: Math.ceil(words.length / per) }, (_, i) =>
        words.slice(i * per, (i + 1) * per).join(" "),
      ),
    ];
  }
  walk(0, []);
  return out;
}
export type TitleBlock = { commands: Command[]; top: number; bottom: number };
/** Picks the line breaks that let the title be set largest, then places the block. */
export function titleBlock(
  s: Settings,
  box: { x: number; w: number; maxH: number },
  place: (height: number) => number,
): TitleBlock {
  const weight = weightOf(s.font, s.weight),
    cap = CAP[s.font],
    // Accented capitals rise above cap height: give them air.
    accented = (line: string) => /[À-ÖØ-Ý]/.test(line),
    leadFor = (lines: string[]) =>
      cap + (lines.slice(1).some(accented) ? 0.27 : 0.13);
  let size = 0,
    lines: string[] = [];
  for (const option of breaks(s.title, 3)) {
    if (!option.length) continue;
    const widest = Math.max(
        ...option.map((l) => measure(l, s.font, weight, s.tracking)),
      ),
      fit = Math.min(
        box.w / Math.max(0.1, widest),
        box.maxH / (cap + leadFor(option) * (option.length - 1)),
      );
    if (fit > size) [size, lines] = [fit, option];
  }
  if (!lines.length) return { commands: [], top: 0, bottom: 0 };
  size *= s.typeScale;
  const lead = leadFor(lines),
    height = size * (cap + lead * (lines.length - 1)),
    top = place(height),
    x =
      s.align === "left"
        ? box.x
        : s.align === "right"
          ? box.x + box.w
          : box.x + box.w / 2;
  return {
    top: accented(lines[0]) ? top - size * 0.17 : top,
    bottom: top + height,
    commands: lines.map((line, i) => ({
      ...text(
        x,
        top + size * (cap + lead * i),
        line,
        size,
        s.typeColor,
        s.font,
        box.w * Math.max(1, s.typeScale),
        s.align,
      ),
      weight,
      tracking: s.tracking,
    })),
  };
}
