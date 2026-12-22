/**
 * Helpers shared by the phase-portrait scripts, which repeat them verbatim in Python: `orbit`,
 * `arrow_on` and Python's `assert`. Not an example itself.
 */
import type { Plot, Pt } from "../../src/plot.js";
import { pyHypot } from "../../src/py/math.js";

/** Python `assert cond`. */
export function pyAssert(cond: boolean, message = "assertion failed"): asserts cond {
  if (!cond) throw new Error(message);
}

/** RK4 orbit of x' = sign * f(x), stopping once it is far outside the window. */
export function orbit(
  f: (x: number, y: number) => Pt,
  start: Pt,
  tEnd = 3.0,
  steps = 900,
  sign = 1.0,
  bound = 9.0,
): Pt[] {
  const h = (sign * tEnd) / steps;
  let [x, y] = start;
  const out: Pt[] = [[x, y]];
  for (let s = 0; s < steps; s++) {
    const k1 = f(x, y);
    const k2 = f(x + (h / 2) * k1[0], y + (h / 2) * k1[1]);
    const k3 = f(x + (h / 2) * k2[0], y + (h / 2) * k2[1]);
    const k4 = f(x + h * k3[0], y + h * k3[1]);
    x += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    y += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    out.push([x, y]);
    if (Math.abs(x) > bound || Math.abs(y) > bound) break;
  }
  return out;
}

/** An arrowhead on the visible part of `pts`, `frac` of the way along it (pixel arc length). */
export function arrowOn(p: Plot, pts: readonly Pt[], frac: number, colour: string, length = 12.0, reverse = false): void {
  const vis = pts.filter((q) => p.inside(q));
  if (vis.length < 3) return;
  const px = vis.map((q) => p.px(q[0], q[1]));
  const cum = [0.0];
  for (let k = 0; k + 1 < px.length; k++) {
    cum.push(cum[cum.length - 1]! + pyHypot(px[k + 1]![0] - px[k]![0], px[k + 1]![1] - px[k]![1]));
  }
  const target = frac * cum[cum.length - 1]!;
  let i = cum.findIndex((c) => c >= target);
  if (i < 0) throw new Error("StopIteration");
  i = Math.min(Math.max(i, 1), px.length - 2);
  let j = i;
  while (j < px.length - 1 && pyHypot(px[j]![0] - px[i]![0], px[j]![1] - px[i]![1]) < length) j += 1;
  let [a, b] = [px[i]!, px[j]!];
  if (reverse) [a, b] = [b, a];
  p.d.connect(a, b, { routing: "direct", width: 1.8, color: colour, head: "stealth", arrowSize: 0.9 });
}
