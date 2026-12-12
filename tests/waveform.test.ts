import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeSamples } from "../src/lib/audio-analysis";
import { DEFAULTS, type Settings } from "../src/lib/types";
import { waveform, pool } from "../src/lib/renderers/waveform";
import { styleCommands } from "../src/lib/poster-styles";
import { validSettings } from "../src/lib/history";
import { PRESETS } from "../src/lib/presets";
import { signal, RATE } from "./signals";
const area = { x: 40, y: 200, w: 720, h: 450 };
test("high-resolution envelopes retain signed peaks and true RMS from every source bin", () => {
  const samples = new Float32Array(4096);
  samples[200] = 0.8;
  samples[201] = -0.5;
  samples[3000] = 0.3;
  const a = analyzeSamples(samples, 4096);
  assert.equal(a.waveformDetail.positive.length, 2048);
  assert.ok(Math.abs(a.waveformDetail.positive[100] - 0.8) < 1e-6);
  assert.equal(a.waveformDetail.negative[100], 0.5);
  assert.ok(
    Math.abs(a.waveformDetail.rms[100] - Math.sqrt((0.64 + 0.25) / 2)) < 1e-6,
  );
  assert.ok(a.waveformDetail.positive[1500] > 0.29);
  assert.equal(a.waveformDetail.positive[1501], 0);
});
test("peak pooling never skips a transient during reduction", () => {
  const a = Array(2048).fill(0);
  a[1751] = 0.97;
  assert.equal(Math.max(...pool(a, 256)), 0.97);
});
test("all styling shares monotonic chronological coordinates with no seeded waveform variation", () => {
  const a = analyzeSamples(signal("beat"), RATE),
    settings = { ...DEFAULTS, smoothing: 0 };
  const base = waveform(settings, a, area);
  assert.ok(base.every((p, i) => i === 0 || p.x > base[i - 1].x));
  assert.ok(base.every((p, i) => i === 0 || p.t > base[i - 1].t));
  assert.equal(base[0].t, 0);
  assert.equal(base.at(-1)!.t, 1);
  assert.deepEqual(
    base,
    waveform({ ...settings, seed: 99 }, { ...a, hash: 42 }, area),
  );
  for (const p of PRESETS)
    assert.deepEqual(base, waveform({ ...settings, preset: p.id }, a, area));
});
test("a late impulse remains late, including after smoothing; silence has no styled geometry", () => {
  const pcm = new Float32Array(RATE);
  pcm[Math.floor(RATE * 0.8)] = 1;
  const a = analyzeSamples(pcm, RATE);
  for (const smoothing of [0, 0.5, 1]) {
    const wave = waveform({ ...DEFAULTS, smoothing }, a, area),
      max = wave.reduce((best, p) => (p.peak > best.peak ? p : best));
    assert.ok(max.t > 0.76 && max.t < 0.84);
  }
  const silence = analyzeSamples(new Float32Array(RATE), RATE);
  for (const p of PRESETS) {
    assert.deepEqual(
      styleCommands({ ...DEFAULTS, preset: p.id }, silence, area),
      [],
    );
    assert.deepEqual(
      styleCommands({ ...DEFAULTS, preset: p.id }, null, area),
      [],
    );
  }
});
test("legacy saved settings migrate without dropping edits; malformed new parameters are rejected", () => {
  const legacy: Partial<Settings> = {
    ...DEFAULTS,
    title: "MY TRACK",
    artist: "MY ARTIST",
    background: "#112233",
  };
  for (const key of [
    "smoothing",
    "thickness",
    "distortion",
    "orientation",
    "font",
    "typeScale",
  ] as const)
    delete legacy[key];
  const migrated = validSettings(legacy, DEFAULTS);
  assert.equal(migrated?.title, "MY TRACK");
  assert.equal(migrated?.background, "#112233");
  assert.equal(migrated?.thickness, 1);
  assert.equal(validSettings({ ...DEFAULTS, thickness: 999 }, DEFAULTS), null);
  assert.equal(
    validSettings({ ...DEFAULTS, orientation: "reverse" }, DEFAULTS),
    null,
  );
});
