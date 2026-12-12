export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function crc32(bytes: Uint8Array) {
  let crc = ~0;
  for (const b of bytes) {
    crc ^= b;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}
/** Canvas PNGs carry no density: insert a pHYs chunk so print software reads the real size. */
export function withDensity(png: Uint8Array, dpi: number): Uint8Array {
  const chunk = new Uint8Array(21),
    view = new DataView(chunk.buffer),
    perMetre = Math.round(dpi / 0.0254);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4);
  view.setUint32(8, perMetre);
  view.setUint32(12, perMetre);
  chunk[16] = 1;
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  // 8-byte signature + 25-byte IHDR chunk always come first.
  const out = new Uint8Array(png.length + 21);
  out.set(png.subarray(0, 33));
  out.set(chunk, 33);
  out.set(png.subarray(33), 54);
  return out;
}
export async function exportPNG(
  canvas: HTMLCanvasElement,
  name: string,
  dpi: number,
) {
  const blob = await new Promise<Blob | null>((r) =>
    canvas.toBlob(r, "image/png"),
  );
  // Release the full-size bitmap right away: A2 at 300 DPI is about 140 MB.
  canvas.width = canvas.height = 0;
  if (!blob)
    throw new Error(
      "Export PNG impossible à cette taille. Baisse la résolution ou exporte en SVG.",
    );
  const bytes = withDensity(new Uint8Array(await blob.arrayBuffer()), dpi);
  download(new Blob([bytes as BlobPart], { type: "image/png" }), name);
}
export function exportSVG(svg: string, name: string) {
  download(new Blob([svg], { type: "image/svg+xml" }), name);
}
