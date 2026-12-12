import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeSamples, estimateTempo } from "../src/lib/audio-analysis";
import { DEFAULTS, rng } from "../src/lib/types";
import { PRESETS, applyPreset } from "../src/lib/presets";
import { styleCommands } from "../src/lib/poster-styles";
import { historyReducer, validSettings } from "../src/lib/history";
import { posterCommands } from "../src/lib/poster";
const rate = 22050;
function sine(hz: number, seconds = 1) {
  return Float32Array.from(
    { length: rate * seconds },
    (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate),
  );
}
test("RMS and bands reflect known sine-wave energy", () => {
  for (const [hz, band] of [
    [80, "bass"],
    [1000, "mid"],
    [6000, "high"],
  ] as const) {
    const a = analyzeSamples(sine(hz), rate);
    assert.ok(Math.abs(a.rms - 0.5 / Math.sqrt(2)) < 0.001);
    assert.ok(a.bands[band] > 0.98, `${hz} Hz should dominate ${band}`);
    assert.equal(a.duration, 1);
  }
});
test("silence contains no invented energy or tempo", () => {
  const a = analyzeSamples(new Float32Array(rate * 5), rate);
  assert.equal(a.rms, 0);
  assert.equal(a.bpm, null);
  assert.deepEqual(a.bands, { bass: 0, mid: 0, high: 0 });
  assert.ok(a.spectrum.every((v) => v === 0));
});
test("tempo estimator detects a measured 120 BPM pulse envelope", () => {
  const env = Array.from({ length: 1200 }, (_, i) => Math.exp(-(i % 50) / 3));
  const result = estimateTempo(env, 100);
  assert.equal(result.bpm, 120);
  assert.ok(result.confidence > 0.8);
});
test("audio fingerprint and composition are reproducible; remix changes composition", () => {
  const samples = sine(110);
  const a = analyzeSamples(samples, rate),
    b = analyzeSamples(samples, rate);
  assert.deepEqual(a, b);
  assert.notEqual(a.hash, analyzeSamples(sine(120), rate).hash);
  const one = posterCommands(DEFAULTS, a),
    two = posterCommands(DEFAULTS, b);
  assert.deepEqual(one, two);
  assert.notDeepEqual(one, posterCommands({ ...DEFAULTS, seed: 1 }, a));
  const r = rng(20),
    r2 = rng(20);
  assert.equal(r(), r2());
});
test("history preserves undo/redo and invalidates future after branching", () => {
  const initial = { past: [], present: DEFAULTS, future: [] };
  const changed = historyReducer(initial, {
    type: "set",
    value: { ...DEFAULTS, title: "TEST" },
  });
  const undone = historyReducer(changed, { type: "undo" });
  assert.equal(undone.present.title, DEFAULTS.title);
  assert.equal(historyReducer(undone, { type: "redo" }).present.title, "TEST");
  assert.equal(
    historyReducer(undone, {
      type: "set",
      value: { ...DEFAULTS, title: "NEW" },
    }).future.length,
    0,
  );
});
test("local settings validation rejects corrupt and unbounded state", () => {
  assert.deepEqual(validSettings(DEFAULTS, DEFAULTS), DEFAULTS);
  assert.equal(validSettings({ ...DEFAULTS, scale: 500 }, DEFAULTS), null);
  assert.equal(validSettings({ ...DEFAULTS, preset: "other" }, DEFAULTS), null);
  assert.equal(validSettings({ title: "x" }, DEFAULTS), null);
});
test("seven styles produce distinct deterministic, audio-responsive geometry", () => {
  const a = analyzeSamples(sine(80), rate),
    b = analyzeSamples(sine(6000), rate),
    area = { x: 40, y: 300, w: 720, h: 500 };
  const compositions = PRESETS.map((p) =>
    JSON.stringify(styleCommands(applyPreset(DEFAULTS, p.id), a, area)),
  );
  assert.equal(new Set(compositions).size, PRESETS.length);
  for (const p of PRESETS) {
    const s = applyPreset(DEFAULTS, p.id),
      original = styleCommands(s, a, area);
    assert.deepEqual(original, styleCommands(s, a, area));
    assert.notDeepEqual(original, styleCommands(s, b, area));
    if (p.id === "radial-cut" || p.id === "flow-distort") continue;
    for (const patch of [{ density: 0.1 }, { scale: 0.6 }, { intensity: 0.1 }])
      assert.notDeepEqual(original, styleCommands({ ...s, ...patch }, a, area));
  }
});
test("optional metadata and spacing affect the rendered composition", () => {
  const s = {
    ...DEFAULTS,
    preset: "raw" as const,
    subtitle: "A LOCAL SESSION",
    genre: "TECHNO",
    date: "2026-10-30",
  };
  const c = posterCommands(s, null);
  assert.ok(
    c.some((c) => c.kind === "text" && c.text === "TECHNO / 2026-10-30"),
  );
  assert.ok(c.some((c) => c.kind === "text" && c.text === "A LOCAL SESSION"));
  assert.notDeepEqual(c, posterCommands({ ...s, spacing: 0.9 }, null));
});
test("legacy 3D settings are ignored instead of corrupting the new studio", () => {
  assert.equal(
    validSettings({ ...DEFAULTS, preset: "chrome" }, DEFAULTS),
    null,
  );
});
