import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
async function openDemo(page: Page, engine: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Essayer le son démo" }).click();
  await expect(
    page.getByRole("button", { name: "EXPORTER PNG" }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: new RegExp(`Variation ${engine}`) })
    .click();
  await expect(page.locator(".poster-topline")).toContainText(engine);
  await page.waitForTimeout(300);
}
/** Mean channel difference between the on-screen poster and an exported file. */
const compare = (page: Page, bytes: Buffer, type: string) =>
  page.evaluate(
    async ([base64, mime]) => {
      const preview =
          document.querySelector<HTMLCanvasElement>(".poster-canvas")!,
        image = new Image();
      image.src = `data:${mime};base64,${base64}`;
      await image.decode();
      // SVG fonts load just after decoding.
      await new Promise((r) => setTimeout(r, 400));
      const read = (source: CanvasImageSource) => {
        const c = document.createElement("canvas");
        c.width = 600;
        c.height = Math.round((600 * preview.height) / preview.width);
        const ctx = c.getContext("2d")!;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(source, 0, 0, c.width, c.height);
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      const a = read(preview),
        b = read(image);
      let sum = 0;
      for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
      return sum / a.length;
    },
    [bytes.toString("base64"), type] as const,
  );
for (const engine of ["RADIAL CUT", "FLOW DISTORT"]) {
  test(`${engine}: PNG and SVG match the preview`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await openDemo(page, engine);
    await page
      .locator(".poster-canvas")
      .screenshot({ path: info.outputPath("preview.png") });
    let wait = page.waitForEvent("download");
    await page.getByRole("button", { name: "EXPORTER PNG" }).click();
    const png = await readFile((await (await wait).path())!);
    expect(png.readUInt32BE(16)).toBe(2400);
    expect(png.includes(Buffer.from("pHYs"))).toBe(true);
    expect(await compare(page, png, "image/png")).toBeLessThan(5);
    wait = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exporter SVG" }).click();
    const svg = await readFile((await (await wait).path())!);
    expect(svg.toString()).toContain("@font-face");
    expect(await compare(page, svg, "image/svg+xml")).toBeLessThan(5);
    expect(errors).toEqual([]);
  });
  test(`${engine}: animated mode follows playback, print mode ignores it`, async ({
    page,
  }, info) => {
    await openDemo(page, engine);
    const canvas = page.locator(".poster-canvas"),
      image = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL()),
      print = await image();
    await page.getByRole("button", { name: "Lire", exact: true }).click();
    await page.waitForTimeout(700);
    expect(await image()).toBe(print);
    await page.getByRole("button", { name: "ANIMÉ" }).click();
    await page.waitForTimeout(500);
    const one = await image();
    await page.waitForTimeout(500);
    expect(await image()).not.toBe(one);
    await canvas.screenshot({ path: info.outputPath("live.png") });
    await page.getByRole("button", { name: "AFFICHE", exact: true }).click();
    await expect.poll(image).toBe(print);
  });
}
test("landscape, custom size and A2 export at exact print pixels", async ({
  page,
}) => {
  await openDemo(page, "RADIAL CUT");
  const size = async () => {
    const wait = page.waitForEvent("download");
    await page.getByRole("button", { name: "EXPORTER PNG" }).click();
    const b = await readFile((await (await wait).path())!);
    return [b.readUInt32BE(16), b.readUInt32BE(20)];
  };
  await page.getByLabel("Format de l’affiche").selectOption("a2");
  expect(await size()).toEqual([4961, 7016]);
  await page.getByRole("button", { name: "Format paysage" }).click();
  await page.getByLabel("Format de l’affiche").selectOption("a4");
  expect(await size()).toEqual([3508, 2480]);
  await page.getByLabel("Format de l’affiche").selectOption("custom");
  await page.getByLabel("Largeur · mm").fill("254");
  await page.getByLabel("Largeur · mm").press("Enter");
  await page.getByLabel("Hauteur · mm").fill("127");
  await page.getByLabel("Hauteur · mm").press("Enter");
  expect(await size()).toEqual([3000, 1500]);
});
test("engine sliders redraw without analysing the file again", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const Original = window.Worker;
    (window as unknown as { workers: number }).workers = 0;
    window.Worker = class extends Original {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        (window as unknown as { workers: number }).workers++;
      }
    };
  });
  await openDemo(page, "RADIAL CUT");
  const canvas = page.locator(".poster-canvas"),
    image = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  for (const [name, value] of [
    ["Nombre d’anneaux", "20"],
    ["Ouverture angulaire", "120"],
    ["Déformation", "1"],
  ]) {
    const before = await image();
    await page.getByRole("slider", { name, exact: true }).fill(value);
    await expect.poll(image).not.toBe(before);
  }
  expect(
    await page.evaluate(
      () => (window as unknown as { workers: number }).workers,
    ),
  ).toBe(1);
});
