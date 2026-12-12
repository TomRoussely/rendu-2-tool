import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { demoFile } from "../../src/lib/demo";
test("audio → every style → metadata and controls → matching PNG", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type.includes("webgl")) throw new Error("WebGL must not be used");
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "EXPORTER PNG" }),
  ).toBeDisabled();
  await expect(page.locator(".preset-image img")).toHaveCount(7);
  await page.getByRole("button", { name: "Essayer le son démo" }).click();
  await expect(page.getByText("AUDIO ANALYSÉ", { exact: true })).toBeVisible();
  await expect(page.locator(".audio-stats")).toContainText("120");
  await page.getByLabel("Titre du morceau").fill("AFTER\nHOURS.");
  await page.getByLabel("Artiste", { exact: true }).fill("SUBLEVEL RECORDS");
  await page.getByLabel("Sous-titre").fill("AN INDEPENDENT SESSION");
  await page.getByLabel("Genre").fill("TECHNO");
  await page.getByLabel("Date · facultative").fill("2026-10-30");
  const canvas = page.locator(".poster-canvas"),
    images = new Set<string>();
  for (const name of [
    "RADIAL CUT",
    "FLOW DISTORT",
    "INK WAVE",
    "METAL THREAD",
    "LIQUID SIGNAL",
    "TYPE SIGNAL",
    "PARTICLE SIGNAL",
  ]) {
    await page
      .getByRole("button", { name: new RegExp(`Variation ${name}`) })
      .click();
    await expect(page.locator(".poster-topline")).toContainText(name);
    images.add(await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL()));
    await canvas.screenshot({
      path: info.outputPath(`${name.toLowerCase().replaceAll(" ", "-")}.png`),
    });
  }
  expect(images.size).toBe(7);
  await page.getByRole("button", { name: /Variation INK WAVE/ }).click();
  await expect(page.getByLabel("Fond", { exact: true })).toHaveValue("#080809");
  const before = await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page
    .getByRole("slider", { name: "Intensité", exact: true })
    .fill("0.2");
  await expect
    .poll(() => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL()))
    .not.toBe(before);
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(
    page.getByRole("slider", { name: "Intensité", exact: true }),
  ).toHaveValue("0.7");
  await page.getByRole("button", { name: "REMIX" }).click();
  await expect(page.getByText("EDITION 002")).toBeVisible();
  await page.screenshot({
    path: info.outputPath("studio.png"),
    fullPage: true,
  });
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "EXPORTER PNG" }).click();
  const download = await downloadPromise;
  const bytes = await readFile((await download.path())!);
  expect(bytes.readUInt32BE(16)).toBe(2400);
  expect(bytes.readUInt32BE(20)).toBe(3000);
  await download.saveAs(info.outputPath("export.png"));
  const difference = await page.evaluate(async (base64) => {
    const preview =
        document.querySelector<HTMLCanvasElement>(".poster-canvas")!,
      image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const c = document.createElement("canvas");
    c.width = preview.width;
    c.height = preview.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(image, 0, 0, c.width, c.height);
    const expected = preview
        .getContext("2d")!
        .getImageData(0, 0, c.width, c.height).data,
      actual = ctx.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    for (let i = 0; i < actual.length; i += 4)
      sum +=
        Math.abs(expected[i] - actual[i]) +
        Math.abs(expected[i + 1] - actual[i + 1]) +
        Math.abs(expected[i + 2] - actual[i + 2]);
    return sum / ((actual.length / 4) * 3);
  }, bytes.toString("base64"));
  expect(difference).toBeLessThan(8);
  await page.getByRole("button", { name: "Lire", exact: true }).click();
  await expect
    .poll(() =>
      page.locator("audio").evaluate((el: HTMLAudioElement) => el.currentTime),
    )
    .toBeGreaterThan(0.1);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByLabel("Artiste", { exact: true })).toHaveValue(
    "SUBLEVEL RECORDS",
  );
  await expect(page.getByLabel("Genre")).toHaveValue("TECHNO");
  await expect(
    page.getByRole("button", { name: "EXPORTER PNG" }),
  ).toBeDisabled();
  expect(errors).toEqual([]);
});
test("upload accepts actual WAV; all styles remain exportable for silence", async ({
  page,
}) => {
  const wav = Buffer.from(await demoFile().arrayBuffer());
  wav.fill(0, 44);
  await page.goto("/");
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "silence.wav", mimeType: "audio/wav", buffer: wav });
  await expect(page.getByText("AUDIO ANALYSÉ", { exact: true })).toBeVisible();
  await expect(page.locator(".audio-stats")).toContainText("0.000");
  await expect(
    page.getByText("Tempo non déterminé pour ce signal"),
  ).toBeVisible();
  for (const name of [
    "RADIAL CUT",
    "FLOW DISTORT",
    "INK WAVE",
    "METAL THREAD",
    "LIQUID SIGNAL",
    "TYPE SIGNAL",
    "PARTICLE SIGNAL",
  ]) {
    await page
      .getByRole("button", { name: new RegExp(`Variation ${name}`) })
      .click();
    const promise = page.waitForEvent("download");
    await page.getByRole("button", { name: "EXPORTER PNG" }).click();
    expect((await promise).suggestedFilename()).toMatch(/\.png$/);
  }
  await page.getByLabel("Format de l’affiche").selectOption("square");
  await expect(page.locator(".poster-canvas")).toHaveAttribute(
    "height",
    "1200",
  );
  await page.getByLabel("Format de l’affiche").selectOption("a3");
  await expect(page.locator(".poster-canvas")).toHaveAttribute(
    "height",
    "1697",
  );
});
test("invalid files show clear errors and mobile stays inside the viewport", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not audio"),
  });
  await expect(page.locator(".toast[role=alert]")).toContainText(
    "Format incompatible",
  );
  await page.getByRole("button", { name: "Fermer le message" }).click();
  await page.locator("input[type=file]").setInputFiles({
    name: "bad.wav",
    mimeType: "audio/wav",
    buffer: Buffer.from("not audio"),
  });
  await expect(page.locator(".toast[role=alert]")).toContainText(
    "Impossible de décoder",
  );
  await page.getByRole("button", { name: "Fermer le message" }).click();
  await expect(page.locator(".preset-image img")).toHaveCount(7);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("mobile.png"),
    fullPage: true,
  });
});

test("signal geometry changes in grayscale, metadata persists, every preset exports the same composition", async ({
  page,
}, info) => {
  await page.goto("/");
  const { signal, wav } = await import("../signals");
  const styles = [
    "RADIAL CUT",
    "FLOW DISTORT",
    "INK WAVE",
    "METAL THREAD",
    "LIQUID SIGNAL",
    "TYPE SIGNAL",
    "PARTICLE SIGNAL",
  ];
  const snapshots: Record<string, number[][]> = {};
  for (const kind of ["silence", "tone", "beat", "noise"] as const) {
    await page.locator("input[type=file]").setInputFiles({
      name: "SIGNAL.wav",
      mimeType: "audio/wav",
      buffer: wav([signal(kind)]),
    });
    await expect(
      page.getByRole("button", { name: "EXPORTER PNG" }),
    ).toBeEnabled();
    await page.getByLabel("Titre du morceau").fill("AFTER\nHOURS.");
    await page.getByLabel("Artiste", { exact: true }).fill("FIXED ARTIST");
    await page.getByRole("slider", { name: "Grain", exact: true }).fill("0");
    snapshots[kind] = [];
    for (const name of styles) {
      await page
        .getByRole("button", { name: new RegExp(`Variation ${name}`) })
        .click();
      for (const [label, value] of [
        ["Fond", "#ffffff"],
        ["Forme", "#000000"],
        ["Texte", "#000000"],
        ["Accent", "#000000"],
      ])
        await page.getByLabel(label, { exact: true }).fill(value);
      await expect(page.getByLabel("Artiste", { exact: true })).toHaveValue(
        "FIXED ARTIST",
      );
      // The preview redraws on the next animation frame.
      await page.waitForTimeout(80);
      const stats = (await page.locator(".audio-stats").textContent())!;
      const pixels = await page
        .locator(".poster-canvas")
        .evaluate((canvas: HTMLCanvasElement) => {
          const c = document.createElement("canvas");
          c.width = 100;
          c.height = 125;
          const ctx = c.getContext("2d")!;
          ctx.drawImage(
            canvas,
            0,
            canvas.height * 0.3,
            canvas.width,
            canvas.height * 0.52,
            0,
            0,
            100,
            125,
          );
          return Array.from(ctx.getImageData(0, 0, 100, 125).data).filter(
            (_, i) => i % 4 === 0,
          );
        });
      snapshots[kind].push(pixels);
      await page
        .locator(".poster-canvas")
        .screenshot({ path: info.outputPath(`${kind}-${name}.png`) });
      if (kind === "beat") {
        const download = page.waitForEvent("download");
        await page.getByRole("button", { name: "EXPORTER PNG" }).click();
        const bytes = await readFile((await (await download).path())!);
        const difference = await page.evaluate(async (base64) => {
          const preview =
              document.querySelector<HTMLCanvasElement>(".poster-canvas")!,
            image = new Image();
          image.src = `data:image/png;base64,${base64}`;
          await image.decode();
          const c = document.createElement("canvas");
          c.width = preview.width;
          c.height = preview.height;
          const ctx = c.getContext("2d")!;
          ctx.drawImage(image, 0, 0, c.width, c.height);
          const actual = ctx.getImageData(0, 0, c.width, c.height).data,
            expected = preview
              .getContext("2d")!
              .getImageData(0, 0, c.width, c.height).data;
          let sum = 0;
          for (let i = 0; i < actual.length; i += 4)
            sum += Math.abs(actual[i] - expected[i]);
          return sum / (actual.length / 4);
        }, bytes.toString("base64"));
        expect(difference).toBeLessThan(8);
        await expect(page.locator(".audio-stats")).toHaveText(stats);
      }
    }
  }
  const difference = (a: number[], b: number[]) =>
    a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
  for (let i = 0; i < styles.length; i++) {
    for (const [a, b] of [
      ["tone", "beat"],
      ["tone", "noise"],
      ["silence", "beat"],
    ])
      expect(
        difference(snapshots[a][i], snapshots[b][i]),
        `${styles[i]}: ${a} vs ${b}`,
      ).toBeGreaterThan(0.6);
  }
  for (let i = 0; i < styles.length; i++)
    for (let j = i + 1; j < styles.length; j++)
      expect(
        difference(snapshots.beat[i], snapshots.beat[j]),
        `${styles[i]} vs ${styles[j]}`,
        // The five waveform styles share one spine: INK WAVE vs LIQUID SIGNAL
        // already measured 5.9 before the engines below were added.
      ).toBeGreaterThan(i < 2 ? 8 : 5);
});

test("short and stereo WAV uploads keep meaningful energy", async ({
  page,
}) => {
  const { signal, wav } = await import("../signals");
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({
    name: "tiny.wav",
    mimeType: "audio/wav",
    buffer: wav([signal("tone", 0.02)]),
  });
  await expect(page.locator(".toast[role=alert]")).toContainText("0,1 seconde");
  const tone = signal("tone", 1);
  await page.locator("input[type=file]").setInputFiles({
    name: "stereo.wav",
    mimeType: "audio/wav",
    buffer: wav([tone, Float32Array.from(tone, (v) => -v)]),
  });
  await expect(
    page.getByRole("button", { name: "EXPORTER PNG" }),
  ).toBeEnabled();
  await expect(page.locator(".audio-stats")).toContainText("0.318");
  await expect(
    page.getByText("Tempo non déterminé pour ce signal"),
  ).toBeVisible();
});

test("two local real music tracks produce different artwork", async ({
  page,
}, info) => {
  const { readdir } = await import("node:fs/promises"),
    { join } = await import("node:path"),
    { homedir } = await import("node:os");
  const root = process.env.SOUNDPRINT_MUSIC_DIR ?? join(homedir(), "Music");
  let files: string[] = [];
  try {
    const entries = await readdir(root, { recursive: true });
    files = entries
      .filter((p) => /\.(mp3|wav|ogg)$/i.test(p))
      .slice(0, 2)
      .map((p) => join(root, p));
  } catch {
    /* Optional local recordings. */
  }
  test.skip(
    files.length < 2,
    "Two real music files are not available locally.",
  );
  await page.goto("/");
  const outputs: number[][][] = [];
  for (let index = 0; index < files.length; index++) {
    await page.locator("input[type=file]").setInputFiles(files[index]);
    await expect(
      page.getByRole("button", { name: "EXPORTER PNG" }),
    ).toBeEnabled();
    await page.getByLabel("Titre du morceau").fill("SAME\nTITLE");
    await page.getByLabel("Artiste", { exact: true }).fill("SAME ARTIST");
    await page.getByRole("slider", { name: "Grain", exact: true }).fill("0");
    outputs[index] = [];
    for (const name of [
      "RADIAL CUT",
      "FLOW DISTORT",
      "INK WAVE",
      "METAL THREAD",
      "LIQUID SIGNAL",
      "TYPE SIGNAL",
      "PARTICLE SIGNAL",
    ]) {
      await page
        .getByRole("button", { name: new RegExp(`Variation ${name}`) })
        .click();
      outputs[index].push(
        await page
          .locator(".poster-canvas")
          .evaluate((canvas: HTMLCanvasElement) => {
            const c = document.createElement("canvas");
            c.width = 100;
            c.height = 100;
            const ctx = c.getContext("2d")!;
            ctx.drawImage(
              canvas,
              canvas.width * 0.08,
              canvas.height * 0.14,
              canvas.width * 0.84,
              canvas.height * 0.68,
              0,
              0,
              100,
              100,
            );
            const p = ctx.getImageData(0, 0, 100, 100).data;
            const result: number[] = [];
            for (let i = 0; i < p.length; i += 4)
              result.push((p[i] + p[i + 1] + p[i + 2]) / 3);
            return result;
          }),
      );
      await page.locator(".poster-canvas").screenshot({
        path: info.outputPath(`music-${index + 1}-${name}.png`),
      });
    }
  }
  const differences = outputs[0].map(
    (first, i) =>
      first.reduce((sum, v, j) => sum + Math.abs(v - outputs[1][i][j]), 0) /
      first.length,
  );
  for (const d of differences) expect(d).toBeGreaterThan(0.5);
  await info.attach("music-geometry-differences", {
    body: JSON.stringify(differences),
    contentType: "application/json",
  });
});
