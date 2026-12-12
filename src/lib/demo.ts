/** A real, locally synthesized WAV. It follows the same decoding/analysis path as uploads. */
export function demoFile(): File {
  const rate = 22050,
    seconds = 12,
    n = rate * seconds,
    buffer = new ArrayBuffer(44 + n * 2),
    v = new DataView(buffer);
  const str = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
  };
  str(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      beat = t % 0.5,
      hat = t % 0.25;
    const kick =
      Math.sin(2 * Math.PI * (48 * beat + 5 * (1 - Math.exp(-30 * beat)))) *
      Math.exp(-12 * beat);
    const bass = Math.sin(2 * Math.PI * (t % 2 < 1 ? 55 : 65.4) * t) * 0.2;
    const hiss =
      ((Math.sin(i * 78.233) * 43758.5453) % 1) * Math.exp(-70 * hat) * 0.15;
    const fade = Math.min(1, t * 20, (seconds - t) * 15);
    v.setInt16(
      44 + i * 2,
      Math.max(-1, Math.min(1, (kick * 0.65 + bass + hiss) * fade)) * 32767,
      true,
    );
  }
  return new File([buffer], "DEMO — Sublevel.wav", { type: "audio/wav" });
}
