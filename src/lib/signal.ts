/**
 * Styling-side view of the analysis. Raw measurements stay in AudioFeatures;
 * everything here is a pure, cached reduction of them for the graphic engines.
 */
import type { AudioDetail, AudioFeatures } from "./types";
type Values = ArrayLike<number>;
/** Peak/energy-preserving reduction, or linear interpolation when upsampling. */
export function resample(
  src: Values,
  count: number,
  mode: "peak" | "rms",
): Float32Array {
  const out = new Float32Array(count),
    n = src.length;
  if (!n) return out;
  if (count >= n) {
    for (let i = 0; i < count; i++) {
      const p = (i / Math.max(1, count - 1)) * (n - 1),
        k = Math.floor(p);
      out[i] = src[k] + (src[Math.min(n - 1, k + 1)] - src[k]) * (p - k);
    }
    return out;
  }
  for (let i = 0; i < count; i++) {
    const from = Math.floor((i * n) / count),
      to = Math.max(from + 1, Math.floor(((i + 1) * n) / count));
    let v = 0;
    for (let j = from; j < to; j++)
      if (mode === "peak") v = Math.max(v, src[j]);
      else v += src[j] * src[j];
    out[i] = mode === "peak" ? v : Math.sqrt(v / (to - from));
  }
  return out;
}
/** Three box passes: near-gaussian, O(n) at any radius, edges clamped. */
export function blur(src: Float32Array, radius: number): Float32Array {
  const r = Math.min(Math.round(radius), Math.floor(src.length / 2));
  if (r < 1) return src;
  let a = src;
  const n = src.length;
  for (let pass = 0; pass < 3; pass++) {
    const b = new Float32Array(n);
    let sum = 0;
    for (let j = -r; j <= r; j++) sum += a[Math.max(0, Math.min(n - 1, j))];
    for (let i = 0; i < n; i++) {
      b[i] = sum / (2 * r + 1);
      sum += a[Math.min(n - 1, i + r + 1)] - a[Math.max(0, i - r)];
    }
    a = b;
  }
  return a;
}
export function percentile(src: Values, p: number): number {
  const step = Math.max(1, Math.floor(src.length / 4096)),
    v: number[] = [];
  for (let i = 0; i < src.length; i += step) v.push(src[i]);
  v.sort((a, b) => a - b);
  return v[Math.floor((v.length - 1) * p)] ?? 0;
}
/**
 * Reveals the dynamics inside one track. A flat signal stays flat: the range
 * never narrows below 35 % of the loud level, so noise floors are not inflated.
 */
export function contrast(src: Float32Array): Float32Array {
  const hi = percentile(src, 0.97),
    span = Math.max(hi - percentile(src, 0.04), hi * 0.35);
  if (hi <= 1e-7) return new Float32Array(src.length);
  return src.map((v) => Math.max(0, Math.min(1.25, (v - hi + span) / span)));
}
const cache = new WeakMap<AudioFeatures, Map<string, unknown>>();
export function memo<T>(a: AudioFeatures, key: string, make: () => T): T {
  let m = cache.get(a);
  if (!m) cache.set(a, (m = new Map()));
  if (m.has(key)) {
    const hit = m.get(key) as T;
    m.delete(key);
    m.set(key, hit);
    return hit;
  }
  const value = make();
  m.set(key, value);
  // Slider drags create many keys: keep only the recently used ones.
  if (m.size > 80) m.delete(m.keys().next().value!);
  return value;
}
/** Whole-file envelope at `count` points, smoothed over `radius` points. */
export function track(
  a: AudioFeatures,
  channel: keyof AudioDetail,
  count: number,
  radius = 0,
  normalized = true,
): Float32Array {
  const r = Math.round(radius);
  return memo(a, `${channel}/${count}/${r}/${normalized}`, () => {
    const peak = channel === "positive" || channel === "negative",
      v = blur(resample(a.detail[channel], count, peak ? "peak" : "rms"), r);
    return normalized ? contrast(v) : v;
  });
}
export type Attack = { t: number; v: number };
/** Local maxima of the measured attacks, strongest = 1, in chronological order. */
export function attackList(a: AudioFeatures): Attack[] {
  return memo(a, "attacks", () => {
    const src = a.attacks,
      top = percentile(src, 0.998),
      reach = Math.max(1, Math.round(a.attackRate * 0.06)),
      out: Attack[] = [];
    if (top < 0.002) return out;
    for (let i = 0; i < src.length; i++) {
      if (src[i] < top * 0.15) continue;
      let peak = true;
      for (let j = Math.max(0, i - reach); j <= i + reach; j++)
        if (src[j] > src[i] || (src[j] === src[i] && j < i)) peak = false;
      if (peak) out.push({ t: i / a.attackRate, v: Math.min(1, src[i] / top) });
    }
    return out;
  });
}
/** Keeps the strongest attacks at least `gap` seconds apart. */
export function strongest(list: Attack[], count: number, gap: number) {
  const kept: Attack[] = [];
  for (const item of [...list].sort((a, b) => b.v - a.v || a.t - b.t)) {
    if (kept.length >= count) break;
    if (kept.every((k) => Math.abs(k.t - item.t) >= gap)) kept.push(item);
  }
  return kept.sort((a, b) => a.t - b.t);
}
/** Below roughly −46 dB of the track's loud level, or digital silence. */
export function silenceLevel(a: AudioFeatures) {
  return memo(a, "silence", () =>
    Math.max(1e-4, percentile(a.detail.rms, 0.95) * 0.005),
  );
}
/** Spectrogram resampled to rows×columns, each band scaled by its own loud level. */
export function spectralSheet(
  a: AudioFeatures,
  rows: number,
  columns: number,
  smoothing: number,
): Float32Array {
  return memo(a, `sheet/${rows}/${columns}/${smoothing}`, () => {
    const { bands, frames, data } = a.spectro,
      tracks: Float32Array[] = [];
    let loud = 0;
    for (let b = 0; b < bands; b++) {
      const v = new Float32Array(frames);
      for (let f = 0; f < frames; f++) v[f] = data[f * bands + b];
      const t = blur(
        resample(v, columns, "rms"),
        columns * (0.003 + smoothing * 0.035),
      );
      tracks.push(t);
      loud = Math.max(loud, percentile(t, 0.97));
    }
    const scaled = tracks.map((t) => {
      // Empty bands keep a floor relative to the loudest one: no amplified noise.
      const top = Math.max(percentile(t, 0.97), loud * 0.02, 1e-6);
      return t.map((v) => Math.min(1.3, v / top));
    });
    const out = new Float32Array(rows * columns);
    for (let r = 0; r < rows; r++) {
      const p = (r / Math.max(1, rows - 1)) * (bands - 1),
        k = Math.floor(p),
        f = p - k,
        e = f * f * (3 - 2 * f),
        lo = scaled[k],
        hi = scaled[Math.min(bands - 1, k + 1)];
      for (let c = 0; c < columns; c++)
        out[r * columns + c] = lo[c] + (hi[c] - lo[c]) * e;
    }
    return out;
  });
}
/** Playback state for the animated mode; null renders the complete print. */
export type Live = {
  time: number;
  level: number;
  low: number;
  high: number;
  attack: number;
};
export function liveAt(a: AudioFeatures, time: number): Live {
  const n = 65536,
    at = (values: Float32Array) =>
      values[
        Math.max(
          0,
          Math.min(
            values.length - 1,
            Math.floor((time / a.duration) * values.length),
          ),
        )
      ] ?? 0,
    perSecond = n / a.duration;
  let attack = 0;
  for (const { t, v } of attackList(a)) {
    if (t > time) break;
    if (time - t < 0.6) attack = Math.max(attack, v * Math.exp((t - time) * 7));
  }
  return {
    time,
    level: at(track(a, "rms", n, perSecond * 0.05)),
    low: at(track(a, "low", n, perSecond * 0.05)),
    high: at(track(a, "high", n, perSecond * 0.03)),
    attack,
  };
}
