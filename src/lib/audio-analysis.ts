import type { AudioAnalysis, AudioDetail, Bands } from "./types";
/** Radix-2 FFT, Hann window. Returned powers are linear, not dB. */
export function powerSpectrum(
  samples: Float32Array,
  offset: number,
  size = 2048,
): Float64Array {
  const re = new Float64Array(size),
    im = new Float64Array(size);
  for (let i = 0; i < size; i++)
    re[i] =
      (Number.isFinite(samples[offset + i]) ? samples[offset + i] : 0) *
      (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= size; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    for (let i = 0; i < size; i += len) {
      for (let j = 0; j < len / 2; j++) {
        const c = Math.cos(angle * j),
          s = Math.sin(angle * j),
          k = i + j,
          l = k + len / 2;
        const tr = re[l] * c - im[l] * s,
          ti = re[l] * s + im[l] * c;
        re[l] = re[k] - tr;
        im[l] = im[k] - ti;
        re[k] += tr;
        im[k] += ti;
      }
    }
  }
  return Float64Array.from(
    re.slice(0, size / 2),
    (v, i) => (v * v + im[i] * im[i]) / (size * size),
  );
}
const clamp = (v: number) => Math.max(0, Math.min(1, v));
/** Fixed-reference compression, never per-file min/max: quiet tracks stay quieter. */
export const normalizeAmplitude = (v: number) => Math.sqrt(clamp(v));
function average(v: number[]) {
  return v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
}
function percentile(v: number[], p: number) {
  const sorted = [...v].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * p)] ?? 0;
}
export function estimateTempo(
  envelope: number[],
  rate: number,
): { bpm: number | null; confidence: number } {
  const max = envelope.reduce((a, b) => Math.max(a, b), 0),
    mean = average(envelope);
  if (envelope.length < rate * 4 || max < 0.005)
    return { bpm: null, confidence: 0 };
  const threshold = Math.max(0.003, mean * 0.12),
    onsets = envelope.map((v, i) =>
      Math.max(0, v - (envelope[i - 1] ?? v) - threshold),
    );
  if (onsets.filter((v) => v > threshold).length < 6)
    return { bpm: null, confidence: 0 };
  const center = average(onsets),
    values = onsets.map((v) => v - center);
  let best = 0,
    bpm = 0;
  for (
    let lag = Math.floor((rate * 60) / 180);
    lag <= Math.ceil((rate * 60) / 70);
    lag++
  ) {
    let sum = 0,
      a = 0,
      b = 0;
    for (let i = lag; i < values.length; i++) {
      sum += values[i] * values[i - lag];
      a += values[i] ** 2;
      b += values[i - lag] ** 2;
    }
    const score = sum / (Math.sqrt(a * b) || 1);
    if (score > best) {
      best = score;
      bpm = Math.round((rate * 60) / lag);
    }
  }
  return { bpm: best >= 0.62 ? bpm : null, confidence: best };
}
/** Up to 65,536 bins over the whole file: finer levels are never invented, coarser ones are pooled. */
export const DETAIL_BINS = 65536;
export const SPECTRO_BANDS = 24;
/** Continuous low/mid/high split of the full PCM, unlike the sparser FFT frames. */
function detailEnvelopes(
  channels: Float32Array[],
  sampleRate: number,
): AudioDetail {
  const length = channels[0].length,
    bins = Math.min(DETAIL_BINS, length),
    make = () => new Float32Array(bins);
  const d = {
      positive: make(),
      negative: make(),
      rms: make(),
      low: make(),
      mid: make(),
      high: make(),
    },
    pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / sampleRate),
    kl = pole(250),
    kh = pole(4000);
  for (const ch of channels) {
    let l1 = 0,
      l2 = 0,
      h1 = 0,
      h2 = 0;
    for (let i = 0; i < length; i++) {
      const x = Number.isFinite(ch[i]) ? ch[i] : 0,
        bin = Math.floor((i / length) * bins);
      l1 += (x - l1) * kl;
      l2 += (l1 - l2) * kl;
      h1 += (x - h1) * kh;
      h2 += (h1 - h2) * kh;
      if (x > d.positive[bin]) d.positive[bin] = x;
      if (-x > d.negative[bin]) d.negative[bin] = -x;
      d.rms[bin] += x * x;
      d.low[bin] += l2 * l2;
      d.mid[bin] += (h2 - l2) ** 2;
      d.high[bin] += (x - h2) ** 2;
    }
  }
  for (let b = 0; b < bins; b++) {
    const size =
      (Math.ceil(((b + 1) * length) / bins) - Math.ceil((b * length) / bins)) *
      channels.length;
    for (const key of ["rms", "low", "mid", "high"] as const)
      d[key][b] = Math.sqrt(d[key][b] / Math.max(1, size));
  }
  return d;
}
/**
 * Beat length from band-wise attacks over the whole file. Dense music rarely
 * correlates above the strict single-envelope gate, but stays far above chance.
 */
export function estimateBeat(
  d: AudioDetail,
  duration: number,
): { beat: number; confidence: number } | null {
  const rate = 100,
    n = Math.floor(duration * rate);
  if (duration < 6 || d.rms.length < n) return null;
  const novelty = new Float64Array(n);
  for (const key of ["low", "mid", "high"] as const) {
    const src = d[key],
      env = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const from = Math.floor((i * src.length) / n),
        to = Math.max(from + 1, Math.floor(((i + 1) * src.length) / n));
      for (let j = from; j < to; j++) env[i] += src[j] / (to - from);
      env[i] = Math.log1p(env[i] * 200);
    }
    // 40 ms windows hide the ripple of low steady tones against the bin grid.
    const level = (i: number) =>
      (env[i] + env[i - 1] + env[i - 2] + env[i - 3]) / 4;
    for (let i = 7; i < n; i++)
      novelty[i] += Math.max(0, level(i) - level(i - 4));
  }
  const sorted = Float64Array.from(novelty).sort();
  if (sorted[Math.floor(n * 0.95)] < 0.2) return null;
  // Remove the local average, then widen attacks to tolerate human timing.
  const v = new Float64Array(n),
    prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + novelty[i];
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - 50),
      hi = Math.min(n, i + 51);
    v[i] = Math.max(0, novelty[i] - (prefix[hi] - prefix[lo]) / (hi - lo));
  }
  const x = new Float64Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    x[i] =
      ((v[i - 2] ?? 0) +
        2 * (v[i - 1] ?? 0) +
        3 * v[i] +
        2 * (v[i + 1] ?? 0) +
        (v[i + 2] ?? 0)) /
      9;
    mean += x[i] / n;
  }
  let zero = 0;
  for (let i = 0; i < n; i++) zero += (x[i] -= mean) * x[i];
  if (zero < 1e-6) return null;
  const correlation = (lag: number) => {
    let sum = 0;
    for (let i = lag; i < n; i++) sum += x[i] * x[i - lag];
    return (sum / zero) * (n / (n - lag));
  };
  const longest = Math.min(Math.floor(n / 2), 700),
    ac = Float64Array.from({ length: longest }, (_, i) => correlation(i)),
    at = (lag: number) => {
      const i = Math.floor(lag);
      return i + 1 < longest ? ac[i] + (ac[i + 1] - ac[i]) * (lag - i) : 0;
    };
  let best = 0,
    beat = 0;
  for (let bpm = 65; bpm <= 185; bpm += 0.25) {
    const lag = 6000 / bpm,
      score = (at(lag) + at(lag * 2) + at(lag * 3) * 0.5 + at(lag * 4)) / 3.5,
      prior = Math.exp(-0.5 * (Math.log2(bpm / 118) / 0.7) ** 2);
    if (score * prior > best) [best, beat] = [score * prior, lag];
  }
  const chance = 5 / Math.sqrt(n / 5);
  if (best < Math.max(0.09, chance)) return null;
  // Sharpen on ever longer multiples, so turns stay aligned for minutes.
  for (const k of [8, 16, 32, 64]) {
    const centre = beat * k;
    if (centre > n / 2) break;
    let peak = -1,
      found = centre;
    for (
      let lag = Math.ceil(centre - beat * 0.2);
      lag <= centre + beat * 0.2;
      lag++
    ) {
      const c = correlation(lag);
      if (c > peak) [peak, found] = [c, lag];
    }
    if (peak > best * 0.5) beat = found / k;
  }
  return { beat: beat / rate, confidence: Math.min(1, best) };
}
export function analyzeSamples(
  samples: Float32Array,
  sampleRate: number,
): AudioAnalysis {
  return analyzeChannels([samples], sampleRate);
}
/** Channel powers are averaged; anti-phase stereo cannot cancel during analysis. */
export function analyzeChannels(
  channels: Float32Array[],
  sampleRate: number,
): AudioAnalysis {
  const length = channels[0]?.length ?? 0;
  if (
    !length ||
    !Number.isFinite(sampleRate) ||
    sampleRate <= 0 ||
    channels.some((c) => c.length !== length)
  )
    throw new Error("Données audio invalides ou vides.");
  const count = channels.length,
    duration = length / sampleRate,
    bins = 256;
  const peaks = Array(bins).fill(0) as number[],
    squares = Array(bins).fill(0) as number[],
    sizes = Array(bins).fill(0) as number[];
  const detailBins = Math.min(2048, length),
    positive = Array(detailBins).fill(0) as number[],
    negative = Array(detailBins).fill(0) as number[],
    detailSquares = Array(detailBins).fill(0) as number[],
    detailSizes = Array(detailBins).fill(0) as number[];
  const envHop = Math.max(1, Math.round(sampleRate / 100)),
    envelope = Array(Math.ceil(length / envHop)).fill(0) as number[],
    envSizes = Array(envelope.length).fill(0) as number[];
  let sum = 0,
    peak = 0;
  for (let i = 0; i < length; i++) {
    let power = 0,
      absolute = 0;
    const detailBin = Math.min(
      detailBins - 1,
      Math.floor((i / length) * detailBins),
    );
    for (const ch of channels) {
      const value = Number.isFinite(ch[i]) ? ch[i] : 0;
      power += (value * value) / count;
      absolute = Math.max(absolute, Math.abs(value));
      positive[detailBin] = Math.max(positive[detailBin], value);
      negative[detailBin] = Math.max(negative[detailBin], -value);
    }
    detailSquares[detailBin] += power;
    detailSizes[detailBin]++;
    sum += power;
    peak = Math.max(peak, absolute);
    const bin = Math.min(bins - 1, Math.floor((i / length) * bins));
    peaks[bin] = Math.max(peaks[bin], absolute);
    squares[bin] += power;
    sizes[bin]++;
    const env = Math.floor(i / envHop);
    envelope[env] += power;
    envSizes[env]++;
  }
  const rmsEnvelope = squares.map((v, i) =>
    Math.sqrt(v / Math.max(1, sizes[i])),
  );
  for (let i = 0; i < envelope.length; i++)
    envelope[i] = Math.sqrt(envelope[i] / Math.max(1, envSizes[i]));
  const rms = Math.sqrt(sum / length),
    p95 = percentile(rmsEnvelope, 0.95),
    p10 = percentile(rmsEnvelope, 0.1);
  const variation = clamp(
    Math.sqrt(average(rmsEnvelope.map((v) => (v - rms) ** 2))) /
      (rms + 0.00001),
  );
  const frames: AudioAnalysis["frames"] = [],
    totals: Bands = { bass: 0, mid: 0, high: 0 },
    spectrum = Array(64).fill(0) as number[];
  const fft = 2048,
    hop = Math.max(512, Math.ceil(length / 1800));
  const spectro = new Float32Array(Math.ceil(length / hop) * SPECTRO_BANDS),
    nyquist = sampleRate / 2,
    bandOf = (hz: number) =>
      Math.max(
        0,
        Math.min(
          SPECTRO_BANDS - 1,
          Math.floor(
            (Math.log(hz / 40) / Math.log(Math.min(16000, nyquist) / 40)) *
              SPECTRO_BANDS,
          ),
        ),
      );
  const previous = new Float64Array(fft / 2);
  let centroidSum = 0,
    totalPower = 0;
  for (let offset = 0; offset < length; offset += hop) {
    const powers = new Float64Array(fft / 2);
    for (const ch of channels) {
      const p = powerSpectrum(ch, offset);
      for (let i = 0; i < p.length; i++) powers[i] += p[i] / count;
    }
    const bands: Bands = { bass: 0, mid: 0, high: 0 };
    let energy = 0,
      weighted = 0,
      flux = 0,
      amplitude = 0;
    for (let i = 1; i < powers.length; i++) {
      const hz = (i * sampleRate) / fft,
        power = (powers[i] * 2) / (3 / 8),
        mag = Math.sqrt(power);
      energy += power;
      weighted += hz * power;
      amplitude += mag;
      flux += Math.max(0, mag - previous[i]);
      previous[i] = mag;
      if (hz >= 20 && hz < 250) bands.bass += power;
      else if (hz >= 250 && hz < 4000) bands.mid += power;
      else if (hz >= 4000) bands.high += power;
      const bin = Math.min(
        63,
        Math.floor(
          (Math.log2(1 + hz / 20) / Math.log2(1 + sampleRate / 40)) * 64,
        ),
      );
      spectrum[bin] += power;
      spectro[frames.length * SPECTRO_BANDS + bandOf(hz)] += power;
    }
    const centroid = energy > 1e-12 ? weighted / energy : 0;
    totals.bass += bands.bass;
    totals.mid += bands.mid;
    totals.high += bands.high;
    centroidSum += weighted;
    totalPower += energy;
    const localRms =
      rmsEnvelope[Math.min(bins - 1, Math.floor((offset / length) * bins))];
    frames.push({
      time: offset / sampleRate,
      rms: localRms,
      bass: normalizeAmplitude(Math.sqrt(bands.bass)),
      mid: normalizeAmplitude(Math.sqrt(bands.mid)),
      high: normalizeAmplitude(Math.sqrt(bands.high)),
      centroid,
      brightness: clamp(centroid / (sampleRate / 2)),
      onset:
        offset === 0
          ? 0
          : clamp(flux / (amplitude + 1e-8)) * normalizeAmplitude(localRms),
    });
  }
  const onsetEnvelope = Array(bins).fill(0) as number[];
  for (const frame of frames) {
    const bin = Math.min(bins - 1, Math.floor((frame.time / duration) * bins));
    onsetEnvelope[bin] = Math.max(onsetEnvelope[bin], frame.onset);
  }
  // Fast RMS attacks also capture percussion between sparse FFT windows on long files.
  for (let i = 1; i < envelope.length; i++) {
    const attack = Math.max(0, envelope[i] - envelope[i - 1]);
    const bin = Math.min(bins - 1, Math.floor((i / envelope.length) * bins));
    onsetEnvelope[bin] = Math.max(
      onsetEnvelope[bin],
      normalizeAmplitude(attack),
    );
  }
  const attacks = new Float32Array(envelope.length);
  for (let i = 1; i < envelope.length; i++) {
    const before =
      (envelope[i - 1] +
        (envelope[i - 2] ?? envelope[i - 1]) +
        (envelope[i - 3] ?? envelope[i - 1])) /
      3;
    attacks[i] = Math.max(0, envelope[i] - before);
  }
  const energy = totals.bass + totals.mid + totals.high,
    centroid = totalPower > 1e-12 ? centroidSum / totalPower : 0;
  const detail = detailEnvelopes(channels, sampleRate),
    strict = estimateTempo(envelope, sampleRate / envHop),
    tracked = strict.bpm || rms < 1e-6 ? null : estimateBeat(detail, duration);
  const features: AudioAnalysis = {
    hash: 0,
    duration,
    sampleRate,
    channels: count,
    rms,
    peak,
    waveform: peaks,
    waveformDetail: {
      positive,
      negative,
      rms: detailSquares.map((v, i) =>
        Math.sqrt(v / Math.max(1, detailSizes[i])),
      ),
    },
    peakEnvelope: peaks.map(normalizeAmplitude),
    rmsEnvelope,
    loudnessEnvelope: rmsEnvelope.map(normalizeAmplitude),
    onsetEnvelope,
    variation,
    dynamicRange: p95 > 1e-6 ? clamp((p95 - p10) / p95) : 0,
    centroid,
    brightness: clamp(centroid / (sampleRate / 2)),
    bands:
      energy > 1e-12
        ? {
            bass: totals.bass / energy,
            mid: totals.mid / energy,
            high: totals.high / energy,
          }
        : { bass: 0, mid: 0, high: 0 },
    spectrum: spectrum.map((v) =>
      normalizeAmplitude(Math.sqrt(v / frames.length)),
    ),
    frames,
    detail,
    attacks,
    attackRate: sampleRate / envHop,
    spectro: {
      bands: SPECTRO_BANDS,
      frames: frames.length,
      data: spectro.map(Math.sqrt),
    },
    bpm: strict.bpm ?? (tracked && Math.round(60 / tracked.beat)),
    beat: strict.bpm ? 60 / strict.bpm : (tracked?.beat ?? null),
    confidence: tracked?.confidence ?? strict.confidence,
  };
  let hash = 2166136261;
  const values = [
    duration,
    sampleRate,
    rms,
    peak,
    features.brightness,
    variation,
    ...positive,
    ...negative,
    ...features.waveformDetail.rms,
    ...features.peakEnvelope,
    ...features.loudnessEnvelope,
    ...onsetEnvelope,
    ...frames.flatMap((f) => [f.bass, f.mid, f.high, f.brightness]),
  ];
  for (const value of values) {
    hash ^= Math.round(value * 100000);
    hash = Math.imul(hash, 16777619);
  }
  features.hash = hash >>> 0;
  return features;
}
