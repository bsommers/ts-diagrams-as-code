/**
 * The circumcircle of a triangle, constructed from its perpendicular bisectors.
 *
 * Every coordinate is computed from the three vertices: the midpoints of the
 * sides, the circumcentre $O$ where the perpendicular bisectors meet, and the
 * radius $R$. Equal tick marks show each side cut in half, small squares mark the
 * right angles, and the three radii show that $O$ is equally far from the vertices.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed } from "../../src/py/format.js";
import { pyAtan2, pyCos, pyHypot, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

type P = [number, number];

const [A, B, C]: [P, P, P] = [[210.0, 80.0], [110.0, 330.0], [430.0, 330.0]];
const TRIANGLE = new Style({ fill: "#DCE6F2", fillOpacity: 0.5, stroke: "#111111", strokeWidth: 1.6 });
const FINE = new Style({ fill: "none", stroke: "#222222", strokeWidth: 0.9 });
const CONSTRUCTION = { routing: "direct", arrowHead: false, width: 0.9, style: "dashed", color: "#555555" };
const RADIUS = { routing: "direct", arrowHead: false, width: 0.9, color: "#1F2F57" };
const TAU = 2 * Math.PI;
const f2 = (x: number): string => pyFormatFixed(x, 2);
const dist = (p: P, q: P): number => pyHypot(p[0] - q[0], p[1] - q[1]);

/** The point equally far from `a`, `b` and `c`. */
function circumcentre(a: P, b: P, c: P): P {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  const sq = [a, b, c].map((p) => p[0] * p[0] + p[1] * p[1]);
  const x = (sq[0]! * (b[1] - c[1]) + sq[1]! * (c[1] - a[1]) + sq[2]! * (a[1] - b[1])) / d;
  const y = (sq[0]! * (c[0] - b[0]) + sq[1]! * (a[0] - c[0]) + sq[2]! * (b[0] - a[0])) / d;
  return [x, y];
}

/** The unit vector from `p` towards `q`. */
function unit(p: P, q: P): P {
  const length = dist(p, q);
  return [(q[0] - p[0]) / length, (q[1] - p[1]) / length];
}

function along(p: P, direction: P, distance: number): P {
  return [p[0] + direction[0] * distance, p[1] + direction[1] * distance];
}

/** SVG path data for separate straight strokes. */
function strokes(pairs: [P, P][]): string {
  return pairs.map(([p, q]) => `M ${f2(p[0])} ${f2(p[1])} L ${f2(q[0])} ${f2(q[1])}`).join(" ");
}

/** The unit vector from `origin` down the middle of the widest gap between `points`. */
function widestGap(origin: P, points: P[]): P {
  const angles = points.map((p) => pyAtan2(p[1] - origin[1], p[0] - origin[0])).sort((x, y) => x - y);
  const shifted = [...angles.slice(1), angles[0]! + TAU];
  const gaps: [number, number][] = angles.map((a, i) => [shifted[i]! - a, a]);
  // Python `max` of tuples: the largest width, then the largest start; the first of equals wins.
  let [width, start] = gaps[0]!;
  for (const [w, s] of gaps.slice(1)) {
    if (w > width || (w === width && s > start)) [width, start] = [w, s];
  }
  return [pyCos(start + width / 2), pySin(start + width / 2)];
}

export function diagram(): Diagram {
  const o = circumcentre(A, B, C);
  const r = dist(o, A);
  return Diagram.run("Circumcircle of a triangle", { theme: "paper" }, (diag) => {
    diag.path(
      `M ${f2(o[0] - r)} ${f2(o[1])} A ${f2(r)} ${f2(r)} 0 1 0 ${f2(o[0] + r)} ${f2(o[1])} ` +
        `A ${f2(r)} ${f2(r)} 0 1 0 ${f2(o[0] - r)} ${f2(o[1])} Z`,
      { style: new Style({ fill: "none", stroke: "#1F2F57", strokeWidth: 1.2 }) },
    );
    diag.polygon([A, B, C], { style: TRIANGLE, z: -1 });
    const centre = diag.point(o[0], o[1], { dot: true });

    const name = (text: string, where: P, size = 15): void => {
      diag.text(text, { size }).at(where[0], where[1], "center");
    };

    const midpoints: P[] = [];
    const marks: [P, P][] = [];
    // Each side, the name of its midpoint and the number of ticks that marks its halves.
    const sides: [[P, P], string, number][] = [[[B, C], "a", 1], [[C, A], "b", 2], [[A, B], "c", 3]];
    for (const [[p, q], letter, count] of sides) {
      const m: P = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      midpoints.push(m);
      const [side, inward] = [unit(p, q), unit(m, o)];
      diag.connect(along(m, inward, -30), centre, { ...CONSTRUCTION });
      diag.point(m[0], m[1], { dot: true, radius: 2.0 });
      name(`$M_${letter}$`, along(along(m, inward, -14), side, 18), 13);
      // A right-angle mark in the corner between the side and its bisector.
      const corner = along(m, side, -8);
      marks.push([corner, along(corner, inward, 8)], [along(corner, inward, 8), along(m, inward, 8)]);
      for (const end of [p, q]) {
        const quarter: P = [(m[0] + end[0]) / 2, (m[1] + end[1]) / 2];
        for (let k = 0; k < count; k++) {
          const tick = along(quarter, side, (k - (count - 1) / 2) * 4);
          marks.push([along(tick, inward, -5), along(tick, inward, 5)]);
        }
      }
    }
    diag.path(strokes(marks), { style: FINE });

    for (const [vertex, letter] of [[A, "A"], [B, "B"], [C, "C"]] as [P, string][]) {
      diag.connect(centre, diag.point(vertex[0], vertex[1], { dot: true }), { ...RADIUS });
      name(`$${letter}$`, along(vertex, unit(o, vertex), 15));
    }
    name("$O$", along(o, widestGap(o, [A, B, C, ...midpoints]), 17));
    name("$R$", along(along(o, unit(o, C), r / 2), [0.0, -1.0], 11), 13);

    diag.text(
      "The perpendicular bisectors of the\nsides meet at the circumcentre $O$,\n" +
        "which is equally far from the vertices:\n\n" +
        "$|OA| = |OB| = |OC| = R$",
      { size: 13 },
    ).at(o[0] + r + 40, o[1] - 45);
    diag.caption(
      "**Figure 10:** The circumcircle of triangle $ABC$, centred where the perpendicular bisectors meet",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
