/**
 * Venn diagrams of two and three sets, with De Morgan's laws shaded.
 *
 * Each panel is a universe $U$ with circles for the sets. Shaded regions are
 * computed, not drawn by hand: the circles are polygons, intersections are found
 * by convex clipping, and a region is painted by laying shade and white shapes in
 * order. Top row: two sets. Bottom row: three sets. In each pair the left panel
 * shades the complement of the union (or intersection) and the right panel
 * builds the same region from the complements of the sets; the script checks
 * every identity over all membership combinations as well.
 */
import { Diagram } from "../../src/diagram.js";
import { pyFormatFixed, pyRepr, pySum } from "../../src/py/format.js";
import { pyCos, pyHypot, pySin } from "../../src/py/math.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [PW, PH] = [190.0, 158.0]; // universe rectangle of one panel
const R = 38.0;
const SHADE = "#8FB0DC";
const INK = "#111111";

type Point = [number, number];
type Build = (sets: Point[][], universe: Point[]) => [Point[], string][];

const TAU = 2 * Math.PI;

function circlePoly(cx: number, cy: number, r: number = R, n = 160): Point[] {
  const out: Point[] = [];
  for (let k = 0; k < n; k++) out.push([cx + r * pyCos((TAU * k) / n), cy + r * pySin((TAU * k) / n)]);
  return out;
}

/** Sutherland-Hodgman: `subject` clipped to the convex polygon `clipper` (either orientation). */
function clip(subject: Point[], clipper: Point[]): Point[] {
  const pairs: [Point, Point][] = clipper.map((a, i) => [a, clipper[(i + 1) % clipper.length]!]);
  const area = pySum(pairs.map(([a, b]) => a[0] * b[1] - b[0] * a[1]));
  const sign = area > 0 ? 1.0 : -1.0;
  let out = subject;
  for (const [a, b] of pairs) {
    const inside = (p: Point): boolean => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) >= 0;
    const cross = (p: Point, q: Point): Point => {
      const d1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      const d2 = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
      const t = d1 / (d1 - d2);
      return [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
    };

    const src = out;
    out = [];
    src.forEach((p, i) => {
      const q = src[(i + 1) % src.length]!;
      if (inside(p)) {
        out.push(p);
        if (!inside(q)) out.push(cross(p, q));
      } else if (inside(q)) {
        out.push(cross(p, q));
      }
    });
    if (!out.length) break;
  }
  return out;
}

function centres(n: number, ox: number, oy: number): Point[] {
  if (n === 2) return [[ox + PW / 2 - 22, oy + PH / 2], [ox + PW / 2 + 22, oy + PH / 2]];
  const [cx, cy] = [ox + PW / 2, oy + PH / 2 - 2];
  return [[cx - 22, cy - 14], [cx + 22, cy - 14], [cx, cy + 22]];
}

/** One universe with `n` circles; `build(sets, universe)` returns [(polygon, colour), ...] to paint. */
function panel(diag: Diagram, n: number, ox: number, oy: number, build: Build, title: string): void {
  const universe: Point[] = [[ox, oy], [ox + PW, oy], [ox + PW, oy + PH], [ox, oy + PH]];
  const cs = centres(n, ox, oy);
  const sets = cs.map(([cx, cy]) => circlePoly(cx, cy));
  diag.polygon(universe, { style: new Style({ fill: "#FFFFFF", stroke: INK, strokeWidth: 1.4 }), obstacle: false });
  for (const [poly, colour] of build(sets, universe)) {
    diag.polygon(poly, { style: new Style({ fill: colour, stroke: colour, strokeWidth: 0.2 }), obstacle: false });
  }
  for (const [cx, cy] of cs) {
    diag.path(
      `M ${pyFormatFixed(cx - R, 2)} ${pyFormatFixed(cy, 2)} A ${pyRepr(R)} ${pyRepr(R)} 0 1 0 ${pyFormatFixed(cx + R, 2)} ${pyFormatFixed(cy, 2)} A ${pyRepr(R)} ${pyRepr(R)} 0 1 0 ${pyFormatFixed(cx - R, 2)} ${pyFormatFixed(cy, 2)} Z`,
      { style: new Style({ fill: "none", stroke: INK, strokeWidth: 1.3 }), obstacle: false },
    );
  }
  // set names just outside each circle, away from the others
  const mx = pySum(cs.map((c) => c[0])) / n;
  const my = pySum(cs.map((c) => c[1])) / n;
  cs.forEach(([cx, cy], i) => {
    const name = "ABC"[i]!;
    const [dx, dy] = [cx - mx, cy - my];
    const norm = pyHypot(dx, dy) || 1.0;
    diag.text("$" + name + "$", { size: 14 }).at(cx + (dx / norm) * (R + 12), cy + (dy / norm) * (R + 12), "center");
  });
  diag.text("$U$", { size: 13 }).at(ox + 7, oy + 4, "top_left");
  diag.text(title, { size: 13, align: "center" }).at(ox + PW / 2, oy + PH + 18, "top_center");
}

const WHITE = "#FFFFFF";

/** Shade the universe, then paint each given shape (list of indices or 'ALL') white. */
function complementOf(...paintedWhite: number[]): Build {
  return (sets, universe) => [[universe, SHADE], ...paintedWhite.map((i): [Point[], string] => [sets[i]!, WHITE])];
}

function complementOfLens(indices: number[]): Build {
  return (sets, universe) => {
    let poly = sets[indices[0]!]!;
    for (const i of indices.slice(1)) poly = clip(poly, sets[i]!);
    return [[universe, SHADE], [poly, WHITE]];
  };
}

/** De Morgan holds for every membership pattern of two and three sets. */
function verify(): void {
  const check = (ok: boolean): void => {
    if (!ok) throw new Error("assertion failed");
  };
  for (const a of [false, true]) {
    for (const b of [false, true]) {
      for (const c of [false, true]) {
        check(!(a || b) === (!a && !b));
        check(!(a && b) === (!a || !b));
        check(!(a || b || c) === (!a && !b && !c));
        check(!(a && b && c) === (!a || !b || !c));
      }
    }
  }
}

export function diagram(): Diagram {
  verify();
  const [left, top, gapIn, gapOut] = [40.0, 50.0, 70.0, 40.0];
  const rowGap = PH + 90;
  return Diagram.run("De Morgan's laws as Venn diagrams", { theme: "paper" }, (diag) => {
    const rows: [number, [string, Build, string, Build][]][] = [
      [2, [
        ["$(A \\cup B)'$", complementOf(0, 1), "$A' \\cap B'$", complementOf(0, 1)],
        ["$(A \\cap B)'$", complementOfLens([0, 1]), "$A' \\cup B'$", complementOfLens([0, 1])],
      ]],
      [3, [
        ["$(A \\cup B \\cup C)'$", complementOf(0, 1, 2), "$A' \\cap B' \\cap C'$", complementOf(0, 1, 2)],
        ["$(A \\cap B \\cap C)'$", complementOfLens([0, 1, 2]), "$A' \\cup B' \\cup C'$", complementOfLens([0, 1, 2])],
      ]],
    ];
    rows.forEach(([n, pairs], r) => {
      const y = top + r * rowGap;
      let x = left;
      for (const [lt, lb, rt, rb] of pairs) {
        panel(diag, n, x, y, lb, lt);
        diag.text("$=$", { size: 22 }).at(x + PW + gapIn / 2, y + PH / 2, "center");
        panel(diag, n, x + PW + gapIn, y, rb, rt);
        x += 2 * PW + gapIn + gapOut + 30;
      }
    });
    // Law names across the top of each pair.
    const pairW = 2 * PW + gapIn;
    ["First law", "Second law"].forEach((name, k) => {
      const cx = left + k * (pairW + gapOut + 30) + pairW / 2;
      diag.text(`**${name}**`, { size: 14, align: "center" }).at(cx, top - 24, "bottom_center");
    });
    diag.text("two sets", { size: 12, font: "serif", italic: true }).at(left, top - 24, "bottom_left");
    diag.text("three sets", { size: 12, font: "serif", italic: true }).at(left, top + rowGap - 24, "bottom_left");
    diag
      .text(
        "A prime denotes the complement within $U$: the complement of a union is the intersection of the " +
          "complements, and the complement of an intersection is the union of the complements.",
        { size: 12, font: "serif", italic: true, maxWidth: 2 * pairW + gapOut + 30, align: "center" },
      )
      .at(left, top + 2 * rowGap - 24);
    diag.caption(
      "**Figure 4:** De Morgan's laws for two and three sets; the shaded region is the same on both sides of each equation",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
