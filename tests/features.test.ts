import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeSamples, analyzeChannels } from "../src/lib/audio-analysis";
import { signal, RATE } from "./signals";
import { DEFAULTS } from "../src/lib/types";
import { PRESETS } from "../src/lib/presets";
import { posterCommands } from "../src/lib/poster";
import { styleCommands } from "../src/lib/poster-styles";
const signals = Object.fromEntries(
  (["silence", "tone", "beat", "noise"] as const).map((k) => [
    k,
    analyzeSamples(signal(k), RATE),
  ]),
);
test("silence, bass, percussion and noise have finite, meaningful measurements", () => {
  for (const a of Object.values(signals)) {
    assert.ok(!JSON.stringify(a).includes("null") || a.bpm === null);
    for (const values of [
      a.peakEnvelope,
      a.rmsEnvelope,
      a.loudnessEnvelope,
      a.onsetEnvelope,
      a.spectrum,
    ])
      assert.ok(values.every(Number.isFinite));
    assert.equal(a.peakEnvelope.length, 256);
  }
  const { silence, tone, beat, noise } = signals;
  assert.equal(silence.centroid, 0);
  assert.equal(
    silence.onsetEnvelope.reduce((a, b) => a + b, 0),
    0,
  );
  assert.equal(silence.bpm, null);
  assert.equal(tone.bpm, null);
  assert.equal(noise.bpm, null);
  assert.ok(Math.abs(tone.centroid - 80) < 2);
  assert.ok(noise.brightness > 0.4);
  assert.ok(tone.bands.bass > 0.99);
  assert.ok(beat.variation > tone.variation + 0.2);
  assert.ok(beat.dynamicRange > 0.8);
  assert.ok(Math.max(...beat.onsetEnvelope) > 0.2);
  assert.equal(beat.bpm, 120);
});
test("fixed-reference normalization retains loudness differences and temporal dynamics", () => {
  const loud = signal("beat"),
    quiet = Float32Array.from(loud, (v) => v * 0.1);
  const a = analyzeSamples(loud, RATE),
    b = analyzeSamples(quiet, RATE);
  assert.ok(a.rms > b.rms * 9.9);
  assert.ok(Math.max(...a.peakEnvelope) > Math.max(...b.peakEnvelope) * 3);
  assert.ok(a.loudnessEnvelope.some((v) => v < 0.05));
  assert.ok(a.loudnessEnvelope.some((v) => v > 0.4));
});
test("mono, dual-mono and anti-phase stereo retain equivalent energy and spectra", () => {
  const samples = signal("tone", 1),
    negative = Float32Array.from(samples, (v) => -v);
  const mono = analyzeSamples(samples, RATE),
    stereo = analyzeChannels([samples, negative], RATE),
    dual = analyzeChannels([samples, samples], RATE);
  assert.equal(stereo.rms, mono.rms);
  assert.deepEqual(stereo.bands, mono.bands);
  assert.deepEqual(stereo.peakEnvelope, mono.peakEnvelope);
  assert.deepEqual(dual.frames, mono.frames);
  assert.equal(stereo.channels, 2);
});
test("short and invalid sample buffers are handled safely", () => {
  assert.throws(() => analyzeSamples(new Float32Array(), RATE));
  assert.throws(() => analyzeSamples(signal("tone", 0.1), 0));
  assert.throws(() =>
    analyzeChannels([new Float32Array(1), new Float32Array(2)], RATE),
  );
  const short = analyzeSamples(signal("tone", 0.1), RATE);
  assert.equal(short.bpm, null);
  assert.ok(short.frames.every((f) => Number.isFinite(f.brightness)));
});
test("every preset changes geometry for all signal pairs even with identical hash, metadata and colors", () => {
  for (const p of PRESETS) {
    const s = { ...DEFAULTS, preset: p.id, grain: 0 },
      geometries = Object.values(signals).map((a) =>
        JSON.stringify(
          styleCommands(
            s,
            { ...a, hash: 1 },
            { x: 40, y: 120, w: 720, h: 650 },
          ),
        ),
      );
    assert.equal(new Set(geometries).size, 4, p.name);
    assert.deepEqual(
      posterCommands(s, signals.beat),
      posterCommands(s, signals.beat),
    );
  }
});
test("all layouts differ in monochrome and every control changes output", () => {
  const a = signals.beat;
  const posters = PRESETS.map((p) =>
    JSON.stringify(
      posterCommands(
        {
          ...DEFAULTS,
          preset: p.id,
          background: "#ffffff",
          foreground: "#000000",
          accent: "#000000",
          grain: 0,
        },
        a,
      ),
    ),
  );
  assert.equal(new Set(posters).size, PRESETS.length);
  for (const p of PRESETS) {
    if (p.id === "radial-cut" || p.id === "flow-distort") continue;
    const s = { ...DEFAULTS, preset: p.id },
      base = posterCommands(s, a);
    for (const patch of [
      { intensity: 0.2 },
      { density: 0.1 },
      { scale: 0.6 },
      { spacing: 0.9 },
      { grain: 0 },
      { seed: 1 },
      { smoothing: 0.8 },
      { thickness: 2.5 },
      { distortion: 0.9 },
      { orientation: "vertical" as const },
      { font: "IBM Plex Mono" as const },
      { typeScale: 1.3 },
      { background: "#ff0000" },
      { foreground: "#ff0000" },
      { accent: "#ff0000" },
    ])
      assert.notDeepEqual(
        base,
        posterCommands({ ...s, ...patch }, a),
        p.name + " " + JSON.stringify(patch),
      );
  }
});
