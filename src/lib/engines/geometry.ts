/** Growable ribbon: a centre line with a measured width on each side. */
export class Ribbon {
  private left: number[] = [];
  private right: number[] = [];
  add(x: number, y: number, nx: number, ny: number, out: number, inn = out) {
    this.left.push(x + nx * out, y + ny * out);
    this.right.push(x - nx * inn, y - ny * inn);
  }
  get length() {
    return this.left.length / 2;
  }
  outline(): number[] {
    // Doubled end points keep both ends square under midpoint smoothing.
    const { left, right } = this,
      path = [left[0], left[1]];
    for (let i = 0; i < left.length; i++) path.push(left[i]);
    path.push(left[left.length - 2], left[left.length - 1]);
    path.push(right[right.length - 2], right[right.length - 1]);
    for (let i = right.length - 2; i >= 0; i -= 2)
      path.push(right[i], right[i + 1]);
    path.push(right[0], right[1]);
    return path;
  }
}
export const clamp = (v: number, lo = 0, hi = 1) =>
  Math.max(lo, Math.min(hi, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
