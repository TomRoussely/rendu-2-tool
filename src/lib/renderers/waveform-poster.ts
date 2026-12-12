import type { Settings, AudioFeatures } from "../types";
import {
  frame,
  paper,
  finish,
  metadata,
  text,
  titleLines,
  path,
  type Command,
  type Area,
} from "./shared";
export function waveformPoster(
  s: Settings,
  a: AudioFeatures | null,
  draw: (area: Area) => Command[],
): Command[] {
  const { w, h, m } = frame(s, a),
    c = paper(s, a);
  c.push(
    text(m, m + 12, "SOUNDPRINT®", 16, s.typeColor, "Anton"),
    text(
      w - m,
      m + 12,
      "WAVEFORM / PRINT STUDY",
      10,
      s.typeColor,
      "IBM Plex Mono",
      300,
      "right",
    ),
  );
  const lines = titleLines(s.title, 18),
    size = Math.min(105, 170 / Math.max(1, lines.length)) * s.typeScale,
    position = s.titlePosition === "auto" ? "top" : s.titlePosition,
    block = size * lines.length,
    area =
      position === "bottom"
        ? { x: m, y: h * 0.1, w: w - m * 2, h: h * 0.49 }
        : { x: m, y: h * 0.32, w: w - m * 2, h: h * 0.49 },
    start =
      position === "top"
        ? m + 48
        : position === "bottom"
          ? h - 168 - block
          : area.y + (area.h - block) / 2 - size * 0.1;
  const title: Command[] = lines.map((line, i) => ({
    ...text(
      s.align === "left" ? m : s.align === "right" ? w - m : w / 2,
      start + size * (i + 1),
      line,
      size,
      s.typeColor,
      s.font,
      w - m * 2,
      s.align,
    ),
    weight: s.weight,
    tracking: s.tracking,
  }));
  c.push(...draw(area), ...title);
  if (!a)
    c.push(
      text(
        w / 2,
        h * 0.57,
        "IMPORT YOUR SOUND",
        13,
        s.typeColor,
        "IBM Plex Mono",
        400,
        "center",
      ),
    );
  else if (a.peak <= 1e-8)
    c.push(
      text(
        w / 2,
        h * 0.57,
        "SILENCE / NO WAVEFORM ENERGY",
        10,
        s.typeColor,
        "IBM Plex Mono",
        500,
        "center",
      ),
    );
  c.push(
    path(
      [
        [m, h - 143],
        [w - m, h - 143],
      ],
      s.typeColor,
      0.6,
    ),
    ...metadata(s, a, m, h - 113, w - m * 2),
    ...finish(s, a),
  );
  return c;
}
