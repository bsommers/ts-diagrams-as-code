/** Circuit symbols built as SVG path data, shared by the electronics examples (each Python script repeats them). */
import { pyFormatFixed, pyRepr } from "../../src/py/format.js";
import { pyHypot } from "../../src/py/math.js";
import { Style } from "../../src/style.js";

export type Pt = [number, number];

export const INK = "#111111";
export const WIRE = new Style({ fill: "none", stroke: INK, strokeWidth: 2.0 });
export const WHITE = new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 2.0 });

export const f2 = (x: number): string => pyFormatFixed(x, 2);

export function seg(...pts: Pt[]): string {
  return "M " + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join(" L ");
}

/** Length of a->b and a map from local (along, across) to canvas points. */
export function frame(a: Pt, b: Pt): [number, (u: number, v: number) => Pt] {
  const [[x0, y0], [x1, y1]] = [a, b];
  const n = pyHypot(x1 - x0, y1 - y0);
  const [ux, uy] = [(x1 - x0) / n, (y1 - y0) / n];
  return [n, (u, v) => [x0 + u * ux - v * uy, y0 + u * uy + v * ux]];
}

export function resistor(a: Pt, b: Pt, peaks = 6, amp = 9.0, lead = 14.0): string {
  const [n, T] = frame(a, b);
  const step = (n - 2 * lead) / peaks;
  const pts: Pt[] = [T(0, 0), T(lead, 0)];
  for (let k = 0; k < peaks; k++) pts.push(T(lead + step * (k + 0.5), k % 2 ? amp : -amp));
  return seg(...pts, T(n - lead, 0), T(n, 0));
}

export function capacitor(a: Pt, b: Pt, gap = 12.0, plate = 34.0): string {
  const [n, T] = frame(a, b);
  const m = n / 2;
  return [
    seg(T(0, 0), T(m - gap / 2, 0)),
    seg(T(m - gap / 2, -plate / 2), T(m - gap / 2, plate / 2)),
    seg(T(m + gap / 2, -plate / 2), T(m + gap / 2, plate / 2)),
    seg(T(m + gap / 2, 0), T(n, 0)),
  ].join(" ");
}

export function ground(x: number, y: number): string {
  return [
    seg([x, y], [x, y + 10]),
    seg([x - 14, y + 10], [x + 14, y + 10]),
    seg([x - 9, y + 16], [x + 9, y + 16]),
    seg([x - 4, y + 22], [x + 4, y + 22]),
  ].join(" ");
}

/** A circle path; every argument is a float (Python prints `5.0` for a float radius). */
export function circle(cx: number, cy: number, r: number): string {
  const [R, Y] = [pyRepr(r), pyRepr(cy)];
  return `M ${pyRepr(cx - r)} ${Y} A ${R} ${R} 0 1 0 ${pyRepr(cx + r)} ${Y} A ${R} ${R} 0 1 0 ${pyRepr(cx - r)} ${Y} Z`;
}

/** `circle(cx, cy, r)` where Python passed an int centre x and radius and a float centre y (`circle(80, rail + 50, 22)`). */
export function circleIntXR(cx: number, cy: number, r: number): string {
  const Y = pyRepr(cy);
  return `M ${cx - r} ${Y} A ${r} ${r} 0 1 0 ${cx + r} ${Y} A ${r} ${r} 0 1 0 ${cx - r} ${Y} Z`;
}

/** `circle(cx, cy, r)` where Python passed ints for all three. */
export function circleInt(cx: number, cy: number, r: number): string {
  return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
}
