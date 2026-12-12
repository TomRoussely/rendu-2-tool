import { dimensions, type Settings, type AudioAnalysis } from "./types";
import { renderPreset } from "./poster-styles";
import type { Command } from "./renderers/shared";
import type { Live } from "./signal";
import { weightOf } from "./typography";
export const posterCommands = renderPreset;
export type DrawOptions = {
  width?: number;
  /** Exact pixel height; defaults to the format ratio. */
  height?: number;
  quality?: number;
  live?: Live | null;
};
/** Quadratics through segment midpoints: smooth at print size without new samples. */
function trace(ctx: CanvasRenderingContext2D, d: ArrayLike<number>) {
  const n = d.length;
  ctx.beginPath();
  ctx.moveTo((d[n - 2] + d[0]) / 2, (d[n - 1] + d[1]) / 2);
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    ctx.quadraticCurveTo(
      d[i],
      d[i + 1],
      (d[i] + d[j]) / 2,
      (d[i + 1] + d[j + 1]) / 2,
    );
  }
  ctx.closePath();
}
function run(ctx: CanvasRenderingContext2D, commands: Command[]) {
  for (const c of commands) {
    ctx.save();
    ctx.globalAlpha *= c.opacity ?? 1;
    if (c.viewport) {
      ctx.beginPath();
      ctx.rect(...c.viewport);
      ctx.clip();
    }
    if (c.transform) {
      const { cx, cy, angle } = c.transform;
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.translate(-cx, -cy);
    }
    if (c.kind === "group") ctx.translate(c.dx, c.dy);
    if (c.clip) {
      ctx.beginPath();
      ctx.rect(...c.clip);
      ctx.clip();
    }
    switch (c.kind) {
      case "group":
        run(ctx, c.children);
        break;
      case "shape":
        if (c.fill) ctx.fillStyle = c.fill;
        if (c.stroke) ctx.strokeStyle = c.stroke;
        ctx.lineWidth = c.width ?? 1;
        for (const d of c.paths) {
          trace(ctx, d);
          if (c.fill) ctx.fill();
          if (c.stroke) ctx.stroke();
        }
        break;
      case "rect":
        ctx.fillStyle = c.fill;
        ctx.fillRect(c.x, c.y, c.w, c.h);
        break;
      case "path":
        ctx.strokeStyle = c.stroke;
        ctx.lineWidth = c.width;
        ctx.lineJoin = "round";
        ctx.beginPath();
        c.points.forEach(([x, y], i) => {
          if (!i) ctx.moveTo(x, y);
          else if (c.smooth && i < c.points.length - 1) {
            const next = c.points[i + 1];
            ctx.quadraticCurveTo(x, y, (x + next[0]) / 2, (y + next[1]) / 2);
          } else ctx.lineTo(x, y);
        });
        if (c.closed) ctx.closePath();
        if (c.fill) {
          ctx.fillStyle = c.fill;
          ctx.fill();
        }
        ctx.stroke();
        break;
      case "text":
        ctx.fillStyle = c.fill;
        ctx.font = `${weightOf(c.font, c.weight ?? 400)} ${c.size}px "${c.font}"`;
        ctx.letterSpacing = `${(c.tracking ?? 0) * c.size}px`;
        ctx.textAlign = c.align ?? "left";
        if (c.rotation) {
          ctx.translate(c.x, c.y);
          ctx.rotate(c.rotation);
          ctx.fillText(c.text, 0, 0, c.maxWidth);
        } else ctx.fillText(c.text, c.x, c.y, c.maxWidth);
        break;
    }
    ctx.restore();
  }
}
/** Preview, thumbnails, PNG and SVG all interpret the exact same vector command list. */
export function drawPoster(
  canvas: HTMLCanvasElement,
  s: Settings,
  a: AudioAnalysis | null,
  { width = 800, height, quality = 1, live = null }: DrawOptions = {},
) {
  const [w, h] = dimensions(s),
    ch = height ?? Math.round((width * h) / w);
  // Reassigning the size reallocates the buffer: avoid it on animation frames.
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== ch) canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponible.");
  ctx.setTransform(width / w, 0, 0, ch / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  run(ctx, posterCommands(s, a, quality, live));
}
