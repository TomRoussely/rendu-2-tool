import {
  finish,
  paper,
  rectangle,
  text,
  type Command,
} from "../renderers/shared";
import type { Live } from "../signal";
import { measure, titleBlock } from "../typography";
import {
  dimensions,
  timeLabel,
  type AudioFeatures,
  type Settings,
} from "../types";
import { flowDistort } from "./flow-distort";
import { radialCut, turnLength } from "./radial-cut";
import type { VisualEngine } from "./types";
export const ENGINES: Partial<Record<Settings["preset"], VisualEngine>> = {
  "radial-cut": radialCut,
  "flow-distort": flowDistort,
};
const FAR = 20000;
/** Small type keeps a paper-coloured label so lines never run through it. */
function caption(
  s: Settings,
  x: number,
  y: number,
  value: string,
  align: "left" | "right" = "left",
  size = 10.5,
  weight = 600,
): Command[] {
  if (!value) return [];
  const w = measure(value, "Inter Tight", weight) * size,
    left = align === "right" ? x - w : x;
  return [
    rectangle(left - 4, y - size * 0.98, w + 8, size * 1.38, s.background),
    {
      ...text(x, y, value, size, s.typeColor, "Inter Tight", w + 1, align),
      weight,
    },
  ];
}
export function enginePoster(
  s: Settings,
  a: AudioFeatures | null,
  engine: VisualEngine,
  quality: number,
  live: Live | null,
): Command[] {
  const [w, h] = dimensions(s),
    m = 30,
    radial = s.preset === "radial-cut",
    out = paper(s, a),
    sounding = !!a && a.peak > 1e-8;
  const form = sounding ? engine({ s, a: a!, w, h, quality, live }) : [];
  const position =
      s.titlePosition === "auto"
        ? radial
          ? "middle"
          : "bottom"
        : s.titlePosition,
    head = m + 44,
    foot = h - m - 46;
  const title = titleBlock(
    s,
    { x: m, w: w - m * 2, maxH: h * (position === "middle" ? 0.17 : 0.24) },
    (height) =>
      position === "top"
        ? head
        : position === "bottom"
          ? foot - height
          : (h - height) / 2,
  );
  if (s.titleMode === "over" || !title.commands.length) out.push(...form);
  else {
    const pad = 15,
      top = title.top - pad,
      bottom = title.bottom + pad;
    if (position === "middle") {
      // The title splits the form: both halves move apart, nothing is hidden.
      const gap = (bottom - top) / 2,
        half = a ? Math.floor(a.rmsEnvelope.length / 2) : 0,
        sum = (v: number[]) => v.reduce((x, y) => x + y, 0),
        first = a ? sum(a.rmsEnvelope.slice(0, half)) : 0,
        second = a ? sum(a.rmsEnvelope.slice(half)) : 0,
        slide =
          ((second - first) / Math.max(1e-6, first + second)) *
          w *
          0.35 *
          (radial ? s.radial.cuts : s.flow.distort);
      if (form.length)
        out.push(
          {
            kind: "group",
            children: form,
            dx: -slide,
            dy: -gap,
            clip: [-FAR, -FAR, FAR * 2, FAR + h / 2],
          },
          {
            kind: "group",
            children: form,
            dx: slide,
            dy: gap,
            clip: [-FAR, h / 2, FAR * 2, FAR],
          },
        );
    } else if (form.length)
      out.push({
        kind: "group",
        children: form,
        dx: 0,
        dy:
          position === "top" ? (bottom - m) / 2 - 10 : -(h - top - m) / 2 + 10,
        clip:
          position === "top"
            ? [-FAR, bottom - (bottom - m) / 2 + 10, FAR * 2, FAR]
            : [-FAR, -FAR, FAR * 2, FAR + top + (h - top - m) / 2 - 10],
      });
  }
  out.push(...title.commands);
  const line = 14;
  out.push(
    ...caption(s, m, m + 9, s.artist),
    ...caption(s, m, m + 9 + line, s.subtitle, "left", 10.5, 400),
    ...caption(
      s,
      w - m,
      m + 9,
      [s.genre, s.date].filter(Boolean).join(" — "),
      "right",
    ),
    ...caption(s, w - m, m + 9 + line, s.notes, "right", 10.5, 400),
  );
  if (!a)
    out.push(
      ...caption(
        s,
        m,
        h - m - line,
        "Importe un son : il dessinera l’affiche.",
      ),
    );
  else if (!sounding)
    out.push(
      ...caption(s, m, h - m - line, "Silence. Aucune énergie mesurée."),
    );
  else if (s.showData) {
    const unit = (v: number) => v.toFixed(v < 10 ? 2 : 1).replace(".", ",");
    out.push(
      ...caption(
        s,
        m,
        h - m - line,
        timeLabel(a.duration) + (a.bpm ? ` — ${a.bpm} BPM` : ""),
      ),
      ...caption(
        s,
        m,
        h - m,
        radial
          ? `1 tour = ${unit(turnLength(a, s.radial.rings))} s, du centre vers le bord`
          : `${s.flow.lines} lignes, du grave vers l’aigu`,
        "left",
        10.5,
        400,
      ),
      ...caption(
        s,
        w - m,
        h - m - line,
        `${(a.sampleRate / 1000).toLocaleString("fr-FR")} kHz`,
        "right",
      ),
      ...caption(
        s,
        w - m,
        h - m,
        `SP ${a.hash.toString(16).toUpperCase()}`,
        "right",
        10.5,
        400,
      ),
    );
  }
  // Shared seeded grain only; its footer labels belong to the waveform layouts.
  out.push(...finish(s, a).filter((c) => c.kind !== "text"));
  return out;
}
