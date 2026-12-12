import type { Command } from "./renderers/shared";
import { posterCommands } from "./poster";
import type { Live } from "./signal";
import { measure, weightOf } from "./typography";
import {
  dimensions,
  printSize,
  type AudioAnalysis,
  type FontName,
  type Settings,
} from "./types";
const n = (v: number) => String(Math.round(v * 100) / 100);
const esc = (v: string) =>
  v.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );
/** Same midpoint quadratics as the canvas renderer. */
function outline(d: ArrayLike<number>) {
  const len = d.length,
    out = [`M${n((d[len - 2] + d[0]) / 2)} ${n((d[len - 1] + d[1]) / 2)}`];
  for (let i = 0; i < len; i += 2) {
    const j = (i + 2) % len;
    out.push(
      `Q${n(d[i])} ${n(d[i + 1])} ${n((d[i] + d[j]) / 2)} ${n((d[i + 1] + d[j + 1]) / 2)}`,
    );
  }
  return out.join("") + "Z";
}
function polyline(c: Extract<Command, { kind: "path" }>) {
  return (
    c.points
      .map(([x, y], i) => {
        if (!i) return `M${n(x)} ${n(y)}`;
        if (c.smooth && i < c.points.length - 1) {
          const next = c.points[i + 1];
          return `Q${n(x)} ${n(y)} ${n((x + next[0]) / 2)} ${n((y + next[1]) / 2)}`;
        }
        return `L${n(x)} ${n(y)}`;
      })
      .join("") + (c.closed ? "Z" : "")
  );
}
/** Pure serializer of the shared command list; `fontCss` embeds the typefaces. */
export function posterSVG(
  s: Settings,
  a: AudioAnalysis | null,
  live: Live | null = null,
  fontCss = "",
): string {
  const [w, h] = dimensions(s),
    [mmW, mmH] = printSize(s),
    defs: string[] = [],
    clips = new Map<string, string>(),
    shared = new Map<Command[], string>();
  const clip = (r: [number, number, number, number]) => {
    const key = r.map(n).join(" ");
    let id = clips.get(key);
    if (!id) {
      clips.set(key, (id = `clip${clips.size}`));
      const [x, y, cw, ch] = r.map(n);
      defs.push(
        `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${cw}" height="${ch}"/></clipPath>`,
      );
    }
    return `clip-path="url(#${id})"`;
  };
  const one = (c: Command): string => {
    let body = "";
    if (c.kind === "group") {
      let id = shared.get(c.children);
      if (!id) {
        shared.set(c.children, (id = `form${shared.size}`));
        defs.push(`<g id="${id}">${c.children.map(one).join("")}</g>`);
      }
      body = `<use href="#${id}"/>`;
    } else if (c.kind === "rect")
      body = `<rect x="${n(c.x)}" y="${n(c.y)}" width="${n(c.w)}" height="${n(c.h)}" fill="${c.fill}"/>`;
    else if (c.kind === "shape")
      body = `<g fill="${c.fill ?? "none"}"${c.stroke ? ` stroke="${c.stroke}" stroke-width="${n(c.width ?? 1)}"` : ""}>${c.paths.map((d) => `<path d="${outline(d)}"/>`).join("")}</g>`;
    else if (c.kind === "path")
      body = `<path d="${polyline(c)}" fill="${c.fill ?? "none"}" stroke="${c.stroke}" stroke-width="${c.width}" stroke-linejoin="round"/>`;
    else {
      const tracking = c.tracking ?? 0,
        weight = c.weight ?? 400,
        natural = measure(c.text, c.font, weight, tracking) * c.size,
        squeeze =
          c.maxWidth && natural > c.maxWidth
            ? ` textLength="${n(c.maxWidth)}" lengthAdjust="spacingAndGlyphs"`
            : "",
        anchor =
          { center: "middle", right: "end" }[c.align as string] ?? "start";
      body = `<text x="${n(c.x)}" y="${n(c.y)}" font-family="${c.font}" font-weight="${weightOf(c.font, weight)}" font-size="${n(c.size)}" letter-spacing="${n(tracking * c.size)}" text-anchor="${anchor}" fill="${c.fill}" xml:space="preserve"${squeeze}${c.rotation ? ` transform="rotate(${n((c.rotation * 180) / Math.PI)} ${n(c.x)} ${n(c.y)})"` : ""}>${esc(c.text)}</text>`;
    }
    if (c.clip) body = `<g ${clip(c.clip)}>${body}</g>`;
    if (c.kind === "group")
      body = `<g transform="translate(${n(c.dx)} ${n(c.dy)})">${body}</g>`;
    if (c.transform) {
      const { cx, cy, angle } = c.transform;
      body = `<g transform="rotate(${n((angle * 180) / Math.PI)} ${n(cx)} ${n(cy)})">${body}</g>`;
    }
    if (c.viewport) body = `<g ${clip(c.viewport)}>${body}</g>`;
    if (c.opacity !== undefined && c.opacity < 1)
      body = `<g opacity="${Math.round(c.opacity * 1000) / 1000}">${body}</g>`;
    return body;
  };
  const content = posterCommands(s, a, 1, live).map(one).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${n(mmW)}mm" height="${n(mmH)}mm" viewBox="0 0 ${n(w)} ${n(h)}">
<title>${esc(s.title.replaceAll("\n", " "))}</title>
<defs>${fontCss ? `<style>${fontCss}</style>` : ""}${defs.join("")}</defs>
${content}
</svg>`;
}
const FILES: Record<FontName, string> = {
  Anton: "/fonts/Anton-Regular.ttf",
  "IBM Plex Mono": "/fonts/IBMPlexMono-Regular.ttf",
  "Inter Tight": "/fonts/InterTight-Variable.ttf",
};
/** Base64 @font-face rules for the fonts the poster really uses. */
export async function embeddedFonts(commands: Command[]): Promise<string> {
  const used = new Set<FontName>();
  const visit = (list: Command[]) =>
    list.forEach((c) => {
      if (c.kind === "text") used.add(c.font);
      if (c.kind === "group") visit(c.children);
    });
  visit(commands);
  const rules = await Promise.all(
    [...used].map(async (name) => {
      const response = await fetch(FILES[name]);
      if (!response.ok)
        throw new Error("Police introuvable pour l’export SVG.");
      const bytes = new Uint8Array(await response.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 32768)
        binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return `@font-face{font-family:"${name}";font-weight:${name === "Inter Tight" ? "100 900" : "400"};src:url(data:font/ttf;base64,${btoa(binary)}) format("truetype")}`;
    }),
  );
  return rules.join("");
}
