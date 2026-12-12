import { Euler, Matrix4, PerspectiveCamera, Vector3 } from "three";
import type { Command } from "../renderers/shared";
import {
  attackList,
  memo,
  percentile,
  silenceLevel,
  spectralSheet,
  strongest,
  track,
} from "../signal";
import { clamp, ease, mix, Ribbon } from "./geometry";
import { inks, type VisualEngine } from "./types";
/** Remix changes the point of view: [in-plane angle, tilt around the time axis]. */
const VIEWS = [
  [0, 0],
  [56, 0.5],
  [-124, -0.35],
  [28, 0.9],
  [-28, -0.8],
];
/**
 * A 3D sheet swept along time. Each warp line follows one band of the
 * spectrogram; loudness sets the width, cumulative energy the twist, and the
 * strongest attacks shear the whole surface. Three.js supplies the camera and
 * transforms; the projected curves stay vectors for print.
 */
export const flowDistort: VisualEngine = ({ s, a, w, h, quality, live }) => {
  const p = s.flow,
    ink = inks(s),
    rows = p.lines,
    cols = Math.max(90, Math.round(760 * quality)),
    page = Math.hypot(w, h),
    span = page * 0.7 * p.stretch * p.scale,
    unit = Math.min(w, h) * p.scale;
  // — Measurements along time.
  const broad = cols * (0.006 + p.smoothing * 0.035),
    rms = track(a, "rms", cols, broad),
    low = track(a, "low", cols, broad * 1.6),
    mid = track(a, "mid", cols, broad * 1.6),
    high = track(a, "high", cols, broad * 1.6),
    level = track(a, "rms", cols, 1, false),
    sheet = spectralSheet(a, rows, cols, p.smoothing),
    // Signed wave detail at four points per column.
    grain = Math.round(1 + p.smoothing * 9),
    pos = track(a, "positive", cols * 4, grain),
    neg = track(a, "negative", cols * 4, grain),
    silence = silenceLevel(a);
  // — Twist and shear accumulate, so the silhouette records the whole history.
  const cuts = strongest(
      attackList(a),
      Math.round(2 + p.distort * 7),
      a.duration * 0.06,
    ),
    cutAt = new Map(
      cuts.map((c) => [
        clamp(Math.round((c.t / a.duration) * (cols - 1)), 1, cols - 2),
        c.v,
      ]),
    );
  const { twist, slide, spine } = memo(
    a,
    `flow/${cols}/${broad}/${p.distort}/${[...cutAt.keys()].join()}`,
    () => {
      const twist = new Float32Array(cols),
        slide = new Float32Array(cols),
        spine = new Float32Array(cols);
      let sum = 0,
        offset = 0,
        mean = 0,
        loud = 0;
      for (let i = 0; i < cols; i++) {
        mean += (low[i] - high[i]) / cols;
        loud += rms[i] / cols;
      }
      let drift = 0;
      for (let i = 0; i < cols; i++) {
        // Louder than average turns one way, quieter the other; timbre adds its own turn.
        sum += ((rms[i] - loud) * 5 + (low[i] - high[i]) * 1.2 + 0.3) / cols;
        twist[i] = sum;
        drift += low[i] - high[i] - mean;
        spine[i] = drift;
        const v = cutAt.get(i);
        // Direction of each shear: does the passage open towards lows or highs?
        if (v)
          offset +=
            v *
            (low[Math.min(cols - 1, i + 8)] >= high[Math.min(cols - 1, i + 8)]
              ? 1
              : -1) *
            (offset > 1 ? -1 : offset < -1 ? -1 : 1);
        slide[i] = offset;
      }
      const reach = Math.max(1e-6, percentile(spine.map(Math.abs), 1));
      for (let i = 0; i < cols; i++) {
        spine[i] /= Math.max(reach, cols * 0.04);
      }
      return { twist, slide, spine };
    },
  );
  // — Camera. One world unit is one poster unit on the plane z = 0.
  const fov = mix(8, 70, p.perspective),
    distance = h / 2 / Math.tan((fov * Math.PI) / 360),
    camera = new PerspectiveCamera(fov, w / h, 1, distance * 4);
  camera.position.z = distance;
  camera.updateMatrixWorld();
  const [turn, tilt] = VIEWS[s.seed % VIEWS.length],
    model = new Matrix4()
      .makeRotationZ(((p.rotation + turn) * Math.PI) / 180)
      .multiply(
        new Matrix4().makeRotationFromEuler(
          new Euler(tilt, 0.34 * p.depth * (0.4 + p.perspective), 0),
        ),
      ),
    view = new Matrix4()
      .copy(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse)
      .multiply(model),
    m = view.elements,
    point = new Vector3();
  const head = live ? live.time / a.duration : -9;
  // — Surface.
  const X = new Float32Array(rows * cols),
    Y = new Float32Array(rows * cols),
    Z = new Float32Array(rows * cols),
    W = new Float32Array(cols);
  for (let c = 0; c < cols; c++) {
    const t = c / (cols - 1),
      e = ease(rms[c]),
      near = live ? Math.exp(-(((t - head) / 0.07) ** 2)) : 0,
      width =
        unit *
        0.4 *
        p.spacing *
        Math.sqrt(rows / 130) *
        mix(1, 0.035 + 1.35 * Math.pow(e, 1.15), p.compression) *
        (1 + near * (live?.low ?? 0) * 0.45);
    W[c] = e;
    const angle =
        0.25 +
        a.bands.mid * 1.8 +
        twist[c] * p.distort * Math.PI * 3.4 +
        (live ? Math.sin(live.time * 0.35) * 0.25 : 0),
      ca = Math.cos(angle),
      sa = Math.sin(angle),
      curl = 0.35 + p.distort * 1.9 * (0.35 + 0.65 * mid[c]),
      axis = (t - 0.5) * span,
      lateral =
        spine[c] * unit * 0.16 * p.amplitude +
        slide[c] * unit * 0.045 * p.distort * 2;
    for (let r = 0; r < rows; r++) {
      const v = (r / (rows - 1)) * 2 - 1,
        band = sheet[r * cols + c],
        // A time lag across the sheet turns attacks into diagonal creases.
        lag = clamp(Math.round((c + v * cols * 0.012) * 4), 0, cols * 4 - 1),
        wave = ((r & 1 ? pos[lag] : neg[lag]) - 0.5) * (r & 1 ? 1 : -1),
        relief =
          (band - 0.4) * mix(0.35, 1, p.frequency) * 0.34 +
          wave * 0.018 * (1 - p.smoothing * 0.7);
      const bend = v * curl,
        across = (Math.sin(bend) / curl) * width,
        rise =
          (((1 - Math.cos(bend) - (1 - Math.cos(curl)) * 0.4) / curl) *
            width *
            0.9 +
            relief * p.amplitude * (width * 0.75 + unit * 0.02)) *
          p.depth;
      point.set(
        axis + band * p.amplitude * p.distort * unit * 0.05 * v,
        lateral + across * ca - rise * sa,
        across * sa * p.depth + rise * ca,
      );
      const { x, y, z } = point,
        q = m[3] * x + m[7] * y + m[11] * z + m[15],
        k = r * cols + c,
        safe = Math.max(distance * 0.12, q);
      X[k] =
        w / 2 + ((m[0] * x + m[4] * y + m[8] * z + m[12]) / safe) * (w / 2);
      Y[k] =
        h / 2 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / safe) * (h / 2);
      Z[k] = distance / safe;
    }
  }
  // — Centre the projected form, without rescaling what the parameters asked for.
  const bounds = [Infinity, -Infinity, Infinity, -Infinity];
  for (let k = 0; k < X.length; k += 7) {
    bounds[0] = Math.min(bounds[0], X[k]);
    bounds[1] = Math.max(bounds[1], X[k]);
    bounds[2] = Math.min(bounds[2], Y[k]);
    bounds[3] = Math.max(bounds[3], Y[k]);
  }
  const ox = live ? 0 : w / 2 - (bounds[0] + bounds[1]) / 2,
    oy = live ? 0 : h / 2 - (bounds[2] + bounds[3]) / 2;
  const layers: Record<"main" | "second" | "accent", number[][]> = {
      main: [],
      second: [],
      accent: [],
    },
    stroke = 0.42 * p.thickness;
  // The accent follows the band that dominates the whole track.
  let dominant = 0,
    best = -1;
  for (let r = 0; r < rows; r++) {
    let sum = 0;
    for (let c = 0; c < cols; c += 4) sum += sheet[r * cols + c];
    if (sum > best) [best, dominant] = [sum, r];
  }
  for (let r = 0; r < rows; r++) {
    const tone =
      Math.abs(r - dominant) < Math.max(1, rows * 0.012)
        ? "accent"
        : r > rows * 0.68
          ? "second"
          : "main";
    let run = new Ribbon();
    const flush = () => {
      if (run.length > 1) layers[tone].push(run.outline());
      run = new Ribbon();
    };
    for (let c = 0; c < cols; c++) {
      if (level[c] < silence) {
        flush();
        continue;
      }
      if (cutAt.has(c)) flush();
      const k = r * cols + c,
        // Never measure a direction across a shear: it would bend the line ends.
        i = (cutAt.has(c) ? c : Math.max(0, c - 1)) + r * cols,
        j = (cutAt.has(c + 1) ? c : Math.min(cols - 1, c + 1)) + r * cols,
        tx = X[j] - X[i],
        ty = Y[j] - Y[i],
        len = Math.hypot(tx, ty) || 1,
        weight =
          stroke *
          Math.pow(Z[k], 2.6) *
          (0.3 + 1.2 * sheet[k] * p.frequency + 0.45 * W[c]) *
          (tone === "accent" ? 1.7 : 1) *
          (live && c / (cols - 1) > head ? 0.5 : 1);
      run.add(
        X[k] + ox,
        Y[k] + oy,
        -ty / len,
        tx / len,
        Math.max(0.08, weight),
      );
    }
    flush();
  }
  // — Weft: threads across the sheet at measured attacks, strongest first.
  const weft: number[][] = [];
  if (p.density > 0)
    for (const { t, v } of strongest(
      attackList(a),
      Math.round(p.density * 170),
      a.duration / 400,
    )) {
      const c = Math.round((t / a.duration) * (cols - 1));
      if (level[c] < silence) continue;
      const run = new Ribbon();
      for (let r = 0; r < rows; r++) {
        const k = r * cols + c,
          i = Math.max(0, r - 1) * cols + c,
          j = Math.min(rows - 1, r + 1) * cols + c,
          tx = X[j] - X[i],
          ty = Y[j] - Y[i],
          len = Math.hypot(tx, ty) || 1;
        run.add(
          X[k] + ox,
          Y[k] + oy,
          -ty / len,
          tx / len,
          stroke * (0.25 + 0.9 * v) * Z[k],
        );
      }
      weft.push(run.outline());
    }
  const out: Command[] = [
    { kind: "shape", paths: layers.second, fill: ink.second },
    { kind: "shape", paths: layers.main, fill: ink.main },
    { kind: "shape", paths: weft, fill: ink.main },
    { kind: "shape", paths: layers.accent, fill: ink.accent },
  ];
  return out.filter((c) => c.kind !== "shape" || c.paths.length > 0);
};
