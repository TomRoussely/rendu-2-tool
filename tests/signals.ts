import { rng } from "../src/lib/types";
export const RATE = 22050;
export function signal(
  kind: "silence" | "tone" | "beat" | "noise",
  seconds = 8,
) {
  const random = rng(719);
  return Float32Array.from({ length: Math.floor(RATE * seconds) }, (_, i) => {
    const t = i / RATE;
    if (kind === "silence") return 0;
    if (kind === "tone") return 0.45 * Math.sin(2 * Math.PI * 80 * t);
    if (kind === "noise") return (random() * 2 - 1) * 0.55;
    const p = t % 0.5;
    return (
      0.85 *
      Math.sin(2 * Math.PI * (65 * p + 2 * (1 - Math.exp(-p * 45)))) *
      Math.exp(-p * 23)
    );
  });
}
export function wav(channels: Float32Array[], rate = RATE) {
  const length = channels[0].length,
    n = channels.length,
    buffer = Buffer.alloc(44 + length * n * 2);
  buffer.write("RIFF");
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(n, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * n * 2, 28);
  buffer.writeUInt16LE(n * 2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(length * n * 2, 40);
  for (let i = 0; i < length; i++)
    for (let c = 0; c < n; c++)
      buffer.writeInt16LE(
        Math.round(Math.max(-1, Math.min(1, channels[c][i])) * 32767),
        44 + (i * n + c) * 2,
      );
  return buffer;
}
