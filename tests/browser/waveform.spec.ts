import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("INK WAVE: real audio, live parameters and PNG export", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Essayer le son démo" }).click();
  await expect(
    page.getByRole("button", { name: "EXPORTER PNG" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: /Variation INK WAVE/ }).click();
  await expect(page.locator(".poster-topline")).toContainText("INK WAVE");
  const canvas = page.locator(".poster-canvas");
  for (const [name, value] of [
    ["Lissage", "0.8"],
    ["Épaisseur", "2.5"],
    ["Distorsion", "0.9"],
  ]) {
    const before = await canvas.evaluate((c: HTMLCanvasElement) =>
      c.toDataURL(),
    );
    await page.getByRole("slider", { name, exact: true }).fill(value);
    await expect
      .poll(() => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL()))
      .not.toBe(before);
  }
  await page.getByLabel("Orientation").selectOption("diagonal");
  await page.getByLabel("Police de l’affiche").selectOption("IBM Plex Mono");
  await canvas.screenshot({ path: info.outputPath("ink-priority.png") });
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "EXPORTER PNG" }).click();
  const file = await downloaded;
  const data = await readFile((await file.path())!);
  expect(data.readUInt32BE(16)).toBe(2400);
  expect(data.readUInt32BE(20)).toBe(3000);
  await file.saveAs(info.outputPath("ink-export.png"));
});

test("new waveform controls alter each engine live and survive reload with existing edits", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Essayer le son démo" }).click();
  await expect(
    page.getByRole("button", { name: "EXPORTER PNG" }),
  ).toBeEnabled();
  await page.getByLabel("Titre du morceau").fill("WAVE STUDY");
  const canvas = page.locator(".poster-canvas");
  for (const name of [
    "INK WAVE",
    "METAL THREAD",
    "LIQUID SIGNAL",
    "TYPE SIGNAL",
    "PARTICLE SIGNAL",
  ]) {
    await page
      .getByRole("button", { name: new RegExp(`Variation ${name}`) })
      .click();
    for (const [label, low, high] of [
      ["Lissage", "0", "0.9"],
      ["Épaisseur", "0.5", "3"],
      ["Distorsion", "0", "0.9"],
      ["Densité", "0.2", "0.8"],
    ]) {
      await page.getByRole("slider", { name: label, exact: true }).fill(low);
      // The preview redraws on the next animation frame.
      await page.waitForTimeout(80);
      const before = await canvas.evaluate((c: HTMLCanvasElement) =>
        c.toDataURL(),
      );
      await page.getByRole("slider", { name: label, exact: true }).fill(high);
      await expect
        .poll(() => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL()))
        .not.toBe(before);
    }
    const before = await canvas.evaluate((c: HTMLCanvasElement) =>
      c.toDataURL(),
    );
    await page.getByLabel("Orientation").selectOption("vertical");
    await expect
      .poll(() => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL()))
      .not.toBe(before);
    await page.getByLabel("Orientation").selectOption("horizontal");
  }
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByLabel("Titre du morceau")).toHaveValue("WAVE STUDY");
  await expect(
    page.getByRole("slider", { name: "Épaisseur", exact: true }),
  ).toHaveValue("3");
});
