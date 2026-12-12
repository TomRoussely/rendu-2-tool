import type { Command } from "../renderers/shared";
import {
  attackList,
  blur,
  memo,
  percentile,
  silenceLevel,
  track,
} from "../signal";
import type { AudioFeatures } from "../types";
import { clamp, ease, mix, Ribbon } from "./geometry";
import { inks, type VisualEngine } from "./types";
const TAU = Math.PI * 2;
/** One turn lasts a whole number of beats, so a steady pulse lines up into spokes. */
export function turnLength(a: AudioFeatures, rings: number) {
  const raw = a.duration / rings;
  if (!a.beat) return raw;
  const beat = a.beat,
    beats = Math.ceil(raw / beat - 1e-6);
  // Very short turns would lose too many rings to rounding.
  return raw / (beats * beat) > 0.7 ? beats * beat : raw;
}
/** Remix moves the framing only; measured data never depends on the seed. */
const FRAMES = [
  [0.5, 0.5, 0],
  [0.64, 0.42, 0.25],
  [0.34, 0.56, 0.5],
  [0.5, 0.72, 0.75],
  [0.78, 0.5, 0.125],
  [0.3, 0.34, 0.625],
];
/** Angles where attacks accumulate over the whole record: that is where the disc splits. */
function sectorAngles(a: AudioFeatures, turn: number, count: number) {
  return memo(a, `sectors/${turn}/${count}`, () => {
    const bins = 360,
      raw = new Float32Array(bins * 3);
    for (const { t, v } of attackList(a)) {
      const b = Math.floor(((t / turn) % 1) * bins);
      for (let k = 0; k < 3; k++) raw[b + k * bins] += v;
    }
    const v = blur(raw, 3).slice(bins, bins * 2),
      kept: number[] = [];
    const order = Array.from(v.keys()).sort((x, y) => v[y] - v[x] || x - y);
    for (const i of order) {
      if (kept.length >= count || v[i] <= 0) break;
      if (
        kept.every((k) => {
          const d = Math.abs(k - i);
          return Math.min(d, bins - d) >= 300 / (count + 1);
        })
      )
        kept.push(i);
    }
    return kept.sort((x, y) => x - y).map((i) => i / bins);
  });
}
export const radialCut: VisualEngine = ({ s, a, w, h, quality, live }) => {
  const p = s.radial,
    ink = inks(s),
    turn = turnLength(a, p.rings),
    turns = a.duration / turn,
    // Even, so half-resolution grooves also close exactly.
    steps =
      2 * Math.max(60, Math.round(mix(650, 380, p.rings / 120) * quality)),
    total = Math.max(2, Math.ceil(turns * steps)),
    rows = Math.ceil(turns);
  const [fx, fy, spin] = FRAMES[s.seed % FRAMES.length],
    R = (Math.min(w, h) / 2) * p.scale,
    outer = R * p.outer,
    inner = Math.min(R * p.inner, outer * 0.9),
    cx = w * fx,
    cy = h * fy;
  // — Measurements, one value per step along the groove.
  const fine = Math.round(steps * 0.012 * p.smoothing),
    broad = steps * (0.012 + p.smoothing * 0.06),
    pos = track(a, "positive", total, fine),
    neg = track(a, "negative", total, fine),
    rms = track(a, "rms", total, broad),
    low = track(a, "low", total, broad),
    lowFine = track(a, "low", total, fine + 1),
    high = track(a, "high", total, fine),
    level = track(a, "rms", total, 1, false),
    silence = silenceLevel(a);
  // — Growth: each groove is pushed out by the energy of the one beneath it.
  const size = (rows + 1) * steps + 1;
  const { radius, gaps } = memo(
    a,
    `radial/${total}/${steps}/${broad}/${p.deform}/${p.frequency}/${inner}/${outer}`,
    () => {
      const energy = new Float32Array(total);
      for (let i = 0; i < total; i++)
        energy[i] = mix(rms[i], low[i], p.frequency * 0.8);
      // Neighbouring turns share their relief, so ridges read across the disc.
      const relief = new Float32Array(total);
      let mean = 0;
      for (let i = 0; i < total; i++) {
        let sum = 0,
          weight = 0;
        for (let k = -1; k <= 1; k++) {
          const j = i + k * steps;
          if (j < 0 || j >= total) continue;
          const f = 2 - Math.abs(k);
          sum += energy[j] * f;
          weight += f;
        }
        relief[i] = sum / weight;
        mean += relief[i] / total;
      }
      const gap = new Float32Array(size),
        r = new Float32Array(size);
      for (let i = 0; i < size; i++) {
        const e = relief[Math.min(total - 1, i)];
        gap[i] = Math.max(0.14, 1 + p.deform * 4.6 * (e - mean));
      }
      for (let i = 0; i < size; i++)
        // This base makes the end of each turn meet the start of the next.
        r[i] = i < steps ? gap[steps] * (i / steps) : r[i - steps] + gap[i];
      const reach = percentile(
        r.subarray(Math.max(0, total - steps), total),
        0.5,
      );
      const k = (outer - inner) / Math.max(1e-6, reach);
      for (let i = 0; i < size; i++) {
        r[i] = inner + r[i] * k;
        gap[i] *= k;
      }
      return { radius: r, gaps: gap };
    },
  );
  // — Cuts: attacks open slits; accumulated attacks split the disc into sectors.
  const slit = new Uint8Array(total);
  if (p.cuts > 0) {
    const limit = 1 - p.cuts * 0.5,
      open = steps * (0.004 + 0.012 * p.cuts);
    for (const { t, v } of attackList(a)) {
      if (v < limit) continue;
      const at = Math.round((t / turn) * steps),
        span = Math.max(1, Math.round(open * (0.4 + v)));
      for (let i = Math.max(0, at - span); i < Math.min(total, at); i++)
        slit[i] = 1;
    }
  }
  const angles = sectorAngles(a, turn, Math.round(p.cuts * 7)),
    sweep = TAU - (p.opening * Math.PI) / 180,
    origin =
      -Math.PI / 2 +
      (p.rotation * Math.PI) / 180 +
      spin * TAU +
      (TAU - sweep) / 2 +
      (live ? live.time * 0.12 : 0);
  const sectorOf = new Uint8Array(steps + 1),
    shift: [number, number][] = [];
  for (let i = 0; i <= steps; i++)
    sectorOf[i] = angles.filter((x) => x <= (i % steps) / steps).length;
  // With no opening, the last sector wraps around to join the first one.
  if (p.opening === 0)
    for (let i = 0; i <= steps; i++)
      if (sectorOf[i] === angles.length) sectorOf[i] = 0;
  const sectors =
    angles.length < 2 ? 1 : p.opening === 0 ? angles.length : angles.length + 1;
  const weights = new Float64Array(sectors),
    counts = new Float64Array(sectors);
  if (sectors > 1) {
    for (let i = 0; i < total; i++) {
      weights[sectorOf[i % steps]] += rms[i];
      counts[sectorOf[i % steps]]++;
    }
    const means = weights.map((v, i) => v / Math.max(1, counts[i])),
      lo = Math.min(...means),
      range = Math.max(1e-6, Math.max(...means) - lo);
    for (let k = 0; k < sectors; k++) {
      const from =
          k === 0 && p.opening === 0
            ? angles.at(-1)! - 1
            : (angles[k - 1] ?? 0),
        to = angles[k] ?? 1,
        dir = origin + ((from + to) / 2) * sweep,
        push =
          p.cuts *
          outer *
          (0.012 + 0.085 * ((means[k] - lo) / range)) *
          (1 + (live ? live.attack * 0.8 : 0));
      shift.push([Math.cos(dir) * push, Math.sin(dir) * push]);
    }
  } else shift.push([0, 0]);
  // — Colour: accent marks the most intense turn, the second ink the brightest passages.
  let loudest = 0;
  if (a.variation > 0.02 && turns >= 3) {
    let best = -1;
    for (let r = 0; r + 1 <= turns; r++) {
      let sum = 0;
      for (let i = 0; i < steps; i++) sum += rms[r * steps + i] ?? 0;
      if (sum > best) [best, loudest] = [sum, r];
    }
  } else loudest = -1;
  const bright = track(a, "high", total, steps * 0.15),
    brightLimit = percentile(bright, 0.8);
  const layers: Record<"main" | "second" | "accent", number[][]> = {
      main: [],
      second: [],
      accent: [],
    },
    hairlines: Ribbon[] = [];
  const fill = mix(0.92, 0.34, p.spacing) * p.thickness,
    head = live ? (live.time / turn) * steps : Infinity,
    limit = (gap: number, width: number) =>
      Math.min(width, gap * 0.62 * Math.max(1, p.thickness));
  let run = new Ribbon(),
    key = "";
  const flush = () => {
    if (run.length > 1)
      layers[key.split("/")[0] as keyof typeof layers].push(run.outline());
    run = new Ribbon();
  };
  // One continuous groove: a turn only ends where the disc is really open.
  for (let r = 0; r < rows; r++) {
    if (p.opening > 0) flush();
    for (let k = 0; k < steps + (p.opening > 0 ? 1 : 0); k++) {
      const i = Math.min(total - 1, r * steps + k);
      if (r * steps + k >= total) break;
      const sector = sectors > 1 ? sectorOf[k] : 0,
        tone =
          r === loudest
            ? "accent"
            : bright[i] > brightLimit
              ? "second"
              : "main",
        next = `${tone}/${sector}`,
        mute = level[i] < silence || slit[i];
      const theta = origin + (k / steps) * sweep,
        c = Math.cos(theta),
        n = Math.sin(theta),
        [dx, dy] = shift[sector],
        gap = gaps[i],
        ahead = i > head,
        near = live ? Math.exp(-(((i - head) / (steps * 0.6)) ** 2)) : 0,
        pulse = live ? near * live.level * 0.5 * gap : 0,
        rad = radius[r * steps + k] + pulse;
      const edge = p.frequency * 0.55,
        body = ease(Math.pow(clamp(pos[i]), 1.7)),
        under = ease(Math.pow(clamp(neg[i]), 1.7));
      let out =
          gap *
          fill *
          (0.045 + 0.5 * body * (1 - edge * 0.5) + 0.4 * edge * high[i] * body),
        inn =
          gap *
          fill *
          (0.045 +
            0.5 * under * (1 - edge * 0.5) +
            0.4 * edge * lowFine[i] * under);
      if (ahead) out = inn = gap * 0.03;
      out = limit(gap, Math.max(0.13, out));
      inn = limit(gap, Math.max(0.13, inn));
      const x = cx + dx + c * rad,
        y = cy + dy + n * rad;
      if (mute) {
        flush();
        key = next;
        continue;
      }
      if (next !== key) {
        // A colour change stays continuous; a sector change is a real cut.
        if (key.split("/")[1] === String(sector)) run.add(x, y, c, n, out, inn);
        flush();
        key = next;
      }
      run.add(x, y, c, n, out, inn);
    }
  }
  flush();
  // — Secondary grooves, only where the passage carries enough energy.
  const extra = Math.round(p.density * 4);
  for (let e = 1; e <= extra; e++)
    for (let r = 0; r < rows; r++) {
      let run = new Ribbon(),
        last = -1;
      for (let k = 0; k <= steps; k += 2) {
        const i = r * steps + k;
        if (i >= total || i > head) break;
        const sector = sectors > 1 ? sectorOf[k] : 0,
          on =
            level[i] >= silence &&
            !slit[i] &&
            rms[i] > 0.28 + (e / (extra + 1)) * 0.5;
        if (!on || sector !== last) {
          if (run.length > 1) hairlines.push(run);
          run = new Ribbon();
          last = sector;
          if (!on) continue;
        }
        const theta = origin + (k / steps) * sweep,
          c = Math.cos(theta),
          n = Math.sin(theta),
          rad = radius[i] - (gaps[i] * e) / (extra + 1);
        if (rad < 0) continue;
        run.add(
          cx + shift[sector][0] + c * rad,
          cy + shift[sector][1] + n * rad,
          c,
          n,
          0.11 + 0.1 * rms[i],
        );
      }
      if (run.length > 1) hairlines.push(run);
    }
  const out: Command[] = [
    {
      kind: "shape",
      paths: hairlines.map((r) => r.outline()),
      fill: ink.main,
      opacity: 0.75,
    },
    { kind: "shape", paths: layers.main, fill: ink.main },
    { kind: "shape", paths: layers.second, fill: ink.second },
    { kind: "shape", paths: layers.accent, fill: ink.accent },
  ];
  if (live) {
    const i = Math.min(size - 1, Math.floor(head)),
      theta = origin + ((i % steps) / steps) * sweep,
      rad = radius[i],
      tip = new Ribbon(),
      c = Math.cos(theta),
      n = Math.sin(theta);
    tip.add(cx + c * (rad - 6), cy + n * (rad - 6), -n, c, 1);
    tip.add(cx + c * (outer + 14), cy + n * (outer + 14), -n, c, 1);
    out.push({ kind: "shape", paths: [tip.outline()], fill: ink.accent });
  }
  return out.filter((c) => c.kind !== "shape" || c.paths.length > 0);
};
