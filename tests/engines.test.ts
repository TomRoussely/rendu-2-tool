import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeSamples } from "../src/lib/audio-analysis";
import {
  FLOW_PARAMS,
  RADIAL_PARAMS,
  type Param,
} from "../src/lib/engines/params";
import { turnLength } from "../src/lib/engines/radial-cut";
import { withDensity } from "../src/lib/export";
import { validSettings } from "../src/lib/history";
import { posterCommands } from "../src/lib/poster";
import { applyPreset } from "../src/lib/presets";
import type { Command } from "../src/lib/renderers/shared";
import { liveAt, resample } from "../src/lib/signal";
import { posterSVG } from "../src/lib/svg";
import {
  DEFAULTS,
  dimensions,
  exportPixels,
  type Settings,
} from "../src/lib/types";
import { RATE, signal } from "./signals";
const ENGINES = ["radial-cut", "flow-distort"] as const;
const analyses = {
  beat: analyzeSamples(signal("beat"), RATE),
  tone: analyzeSamples(signal("tone"), RATE),
  noise: analyzeSamples(signal("noise"), RATE),
  silence: analyzeSamples(signal("silence"), RATE),
};
const settings = (id: (typeof ENGINES)[number]): Settings => ({
  ...applyPreset(DEFAULTS, id),
  grain: 0,
});
function shapes(commands: Command[]): Extract<Command, { kind: "shape" }>[] {
  return commands.flatMap((c) =>
    c.kind === "group" ? shapes(c.children) : c.kind === "shape" ? [c] : [],
  );
}
const finite = (c: Command[]) =>
  shapes(c).every((s) =>
    s.paths.every((p) => Array.from(p).every(Number.isFinite)),
  );
test("engines are deterministic and driven by sound, not by hash or metadata", () => {
  for (const id of ENGINES) {
    const s = settings(id),
      forms = [analyses.beat, analyses.tone, analyses.noise].map((a) =>
        JSON.stringify(shapes(posterCommands(s, { ...a, hash: 1 }))),
      );
    assert.equal(new Set(forms).size, 3, id);
    assert.equal(
      forms[0],
      JSON.stringify(shapes(posterCommands(s, { ...analyses.beat, hash: 99 }))),
    );
    const again = analyzeSamples(signal("beat"), RATE);
    assert.deepEqual(
      posterCommands(s, again),
      posterCommands(s, analyses.beat),
    );
  }
});
test("silence and missing audio draw no form", () => {
  for (const id of ENGINES)
    for (const a of [null, analyses.silence])
      assert.equal(shapes(posterCommands(settings(id), a)).length, 0);
});
test("a silent passage stays empty in both engines", () => {
  const pcm = signal("noise", 10);
  pcm.fill(0, RATE * 4, RATE * 6);
  const a = analyzeSamples(pcm, RATE);
  // Every groove or thread is interrupted by the pause.
  for (const id of ENGINES) {
    const area = (x: typeof a) =>
      shapes(posterCommands({ ...settings(id), titleMode: "over" }, x)).reduce(
        (sum, s) => sum + s.paths.reduce((n, p) => n + p.length, 0),
        0,
      );
    assert.ok(
      area(a) < area(analyzeSamples(signal("noise", 10), RATE)) * 0.9,
      id,
    );
  }
});
test("every engine parameter changes the form and stays finite at both ends", () => {
  for (const [id, key, list] of [
    ["radial-cut", "radial", RADIAL_PARAMS],
    ["flow-distort", "flow", FLOW_PARAMS],
  ] as const)
    for (const p of list as readonly Param[]) {
      const at = (v: number) =>
        posterCommands(
          { ...settings(id), [key]: { ...settings(id)[key], [p.key]: v } },
          analyses.beat,
          0.3,
        );
      const [lo, hi] = [at(p.min), at(p.max)];
      assert.ok(finite(lo) && finite(hi), `${id} ${p.key}`);
      // 0° and 360° are the same angle, hence the intermediate value.
      const base = JSON.stringify(at(p.min + (p.max - p.min) / 3));
      assert.ok(
        base !== JSON.stringify(lo) || base !== JSON.stringify(hi),
        `${id} ${p.key}`,
      );
    }
});
test("very short sounds and live frames stay finite", () => {
  const short = analyzeSamples(signal("tone", 0.1), RATE);
  for (const id of ENGINES) {
    assert.ok(finite(posterCommands(settings(id), short)));
    const s = settings(id),
      one = posterCommands(s, analyses.beat, 0.4, liveAt(analyses.beat, 1)),
      two = posterCommands(s, analyses.beat, 0.4, liveAt(analyses.beat, 5));
    assert.ok(finite(one));
    assert.notDeepEqual(one, two);
  }
});
test("radial turns last whole beats when a tempo is known", () => {
  const beats = turnLength(analyses.beat, 8) / analyses.beat.beat!;
  assert.ok(Math.abs(beats - Math.round(beats)) < 1e-9);
  assert.equal(turnLength(analyses.tone, 8), 1);
});
test("reduction keeps a single-sample peak", () => {
  const v = new Float32Array(65536);
  v[40001] = 0.9;
  assert.ok(Math.abs(Math.max(...resample(v, 500, "peak")) - 0.9) < 1e-6);
});
test("print sizes are exact at 300 DPI", () => {
  const px = (patch: Partial<Settings>) =>
    exportPixels({ ...DEFAULTS, ...patch });
  assert.deepEqual(px({ format: "a4" }), [2480, 3508]);
  assert.deepEqual(px({ format: "a3" }), [3508, 4961]);
  assert.deepEqual(px({ format: "a2" }), [4961, 7016]);
  assert.deepEqual(px({ format: "a3", landscape: true }), [4961, 3508]);
  assert.deepEqual(px({ format: "portrait" }), [2400, 3000]);
  assert.deepEqual(
    px({ format: "custom", customWidth: 254, customHeight: 127 }),
    [3000, 1500],
  );
  assert.deepEqual(
    dimensions({
      ...DEFAULTS,
      format: "custom",
      customWidth: 200,
      customHeight: 100,
    }),
    [1600, 800],
  );
});
test("PNG density chunk is inserted after IHDR", () => {
  const png = Uint8Array.from({ length: 60 }, (_, i) => i),
    out = withDensity(png, 300),
    view = new DataView(out.buffer);
  assert.equal(out.length, 81);
  assert.equal(String.fromCharCode(...out.subarray(37, 41)), "pHYs");
  assert.equal(view.getUint32(41), 11811);
  assert.deepEqual(out.slice(54), png.slice(33));
});
test("every style serializes to SVG with its physical size", () => {
  for (const id of [
    ...ENGINES,
    "raw",
    "radial",
    "flow",
    "type",
    "rings",
  ] as const) {
    const svg = posterSVG(
      { ...applyPreset(DEFAULTS, id), format: "a3", title: "A & <B>" },
      analyses.beat,
    );
    assert.match(svg, /width="297mm" height="420mm"/);
    assert.ok(svg.includes("A &amp; &lt;B&gt;"));
    assert.ok(!/NaN|undefined|Infinity/.test(svg), id);
  }
});
test("engine settings are validated and older sessions migrate", () => {
  assert.equal(
    validSettings(
      { ...DEFAULTS, radial: { ...DEFAULTS.radial, rings: 9999 } },
      DEFAULTS,
    ),
    null,
  );
  const old: Record<string, unknown> = {
    ...DEFAULTS,
    preset: "raw",
    foreground: "#123456",
  };
  for (const k of [
    "radial",
    "flow",
    "typeColor",
    "secondary",
    "dpi",
    "landscape",
  ])
    delete old[k];
  const migrated = validSettings(old, DEFAULTS);
  assert.equal(migrated?.typeColor, "#123456");
  assert.deepEqual(migrated?.radial, DEFAULTS.radial);
});
