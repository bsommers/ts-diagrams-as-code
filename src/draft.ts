/**
 * Drafting and anatomy primitives on a Diagram, in canvas pixels.
 *
 * `Draft` draws with the diagram's own paths, polygons and text, so its output is
 * ordinary figure content (lint, SVG and PDF output see it). No dependencies.
 *
 *     const d = new Diagram("Bracket", { theme: "paper" });
 *     const k = new Draft(d);
 *     k.outline([[100, 100], [300, 100], [300, 180], [100, 180]]);
 *     k.hatch([[100, 100], [300, 100], [300, 180], [100, 180]], { angle: 45, gap: 7 });
 *     k.dimension([100, 190], [300, 190], "$200$", { offset: 24 });
 *     k.centerline([200, 80], [200, 200]);
 *
 * Engineering: `dimension` (extension lines, arrows, centred text; `side` picks
 * which way the offset runs), `radiusDim` (leader to a circle; `diameter: true` for a diameter),
 * `hatch` (section lining clipped to any polygon, even-odd so holes work),
 * `centerline` / `hiddenLine` (chain and dashed linework), `sectionArrows`
 * (cutting-plane line with lettered arrows) and `gdtFrame` (feature-control frame).
 *
 * Anatomy: `smoothClosed` / `smoothOpen` (organic outlines through points,
 * Catmull-Rom), `leader` (label with a pointer line) and `wave` (a periodic
 * trace such as an ECG built from Gaussian beats).
 *
 * Python keyword arguments become one trailing options object; the positional
 * arguments that carry geometry stay positional.
 */
import type { Diagram } from "./diagram.js";
import * as drawing from "./drawing.js";
import { pyFormatFixed, pyMax, pyMin } from "./py/format.js";
import { pyCos, pyExp, pyHypot, pyRadians, pySin } from "./py/math.js";
import { Style } from "./style.js";

export type Pt = [number, number];

export const INK = "#1F2F57";
export const THIN = 0.9;
export const THICK = 2.0;

const f2 = (v: number): string => pyFormatFixed(v, 2);
const fmt = (p: Pt): string => `${f2(p[0])} ${f2(p[1])}`;

/** Unit vector from `a` towards `b` and the distance (a zero length counts as 1). */
function unit(a: Pt, b: Pt): [number, number, number] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const n = pyHypot(dx, dy) || 1.0;
  return [dx / n, dy / n, n];
}

/** SVG path data of a cubic chain passing smoothly through `points`. */
export function catmullRom(points: ReadonlyArray<readonly [number, number]>, closed = false, tension = 1.0): string {
  const pts: Pt[] = points.map(([x, y]) => [Number(x), Number(y)]);
  const n = pts.length;
  if (n < 2) return "";
  const parts = [`M ${fmt(pts[0]!)}`];
  const segs = closed ? n : n - 1;
  const at = (i: number): Pt => pts[((i % n) + n) % n]!;
  for (let i = 0; i < segs; i++) {
    const p0 = closed || i > 0 ? at(i - 1) : pts[i]!;
    const p1 = pts[i]!;
    const p2 = at(i + 1);
    const p3 = closed || i + 2 < n ? at(i + 2) : p2;
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) * tension / 6.0, p1[1] + (p2[1] - p0[1]) * tension / 6.0];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) * tension / 6.0, p2[1] - (p3[1] - p1[1]) * tension / 6.0];
    parts.push(`C ${fmt(c1)} ${fmt(c2)} ${fmt(p2)}`);
  }
  if (closed) parts.push("Z");
  return parts.join(" ");
}

/** Parallel chords of `polygon` at `angle` degrees, `gap` pixels apart (even-odd). */
export function hatchSegments(polygon: ReadonlyArray<readonly [number, number]>, angle = 45.0, gap = 6.0): Array<[Pt, Pt]> {
  return drawing.hatchSegments(polygon, angle, gap);
}

/** `gdtFrame` cell that draws the circular-runout arrow (no font glyph needed). */
export const RUNOUT = "\u2197";

export interface DraftOptions {
  ink?: string;
  size?: number;
}

export interface SmoothOptions {
  stroke?: string | null;
  width?: number;
  tension?: number;
  dash?: string;
  z?: number;
}

/** Drafting and anatomy helpers bound to a Diagram. */
export class Draft {
  d: Diagram;
  ink: string;
  size: number;

  constructor(diagram: Diagram, options: DraftOptions = {}) {
    this.d = diagram;
    this.ink = options.ink ?? INK;
    this.size = options.size ?? 11;
  }

  // ------------------------------------------------------------ plumbing
  private line(d: string, width = THIN, dash = "", fill = "none", z = 0): void {
    this.d.path(d, { style: new Style({ fill, stroke: this.ink, strokeWidth: width, dash }), z });
  }

  private arrow(tip: Pt, toward: Pt, size = 7.0): string {
    const [ux, uy] = unit(tip, toward);
    const px = -uy;
    const py = ux;
    const a: Pt = [tip[0] + ux * size + px * size * 0.28, tip[1] + uy * size + py * size * 0.28];
    const b: Pt = [tip[0] + ux * size - px * size * 0.28, tip[1] + uy * size - py * size * 0.28];
    return `M ${fmt(tip)} L ${fmt(a)} L ${fmt(b)} Z`;
  }

  private tag(text: string, at: Pt, anchor = "center", size: number | null = null, z = 0): void {
    this.d.text(text, { size: size || this.size, z }).at(at[0], at[1], anchor);
  }

  // ------------------------------------------------------------ outlines
  /** A closed object outline (thick visible line). */
  outline(points: readonly Pt[], options: { fill?: string; width?: number; dash?: string } = {}): void {
    const { fill = "none", width = THICK, dash = "" } = options;
    const d = "M " + points.map(fmt).join(" L ") + " Z";
    this.line(d, width, dash, fill);
  }

  /** A smooth closed organic outline through `points`. */
  smoothClosed(
    points: readonly Pt[], options: SmoothOptions & { fill?: string; fillOpacity?: number | null } = {},
  ): void {
    const { fill = "none", width = 1.6, tension = 1.0, z = 0, dash = "", fillOpacity = null } = options;
    this.d.path(catmullRom(points, true, tension), {
      style: new Style({ fill, stroke: options.stroke || this.ink, strokeWidth: width, dash, fillOpacity }), z,
    });
  }

  /** A smooth open curve through `points`. */
  smoothOpen(points: readonly Pt[], options: SmoothOptions = {}): void {
    const { width = 1.6, tension = 1.0, dash = "", z = 0 } = options;
    this.d.path(catmullRom(points, false, tension), {
      style: new Style({ fill: "none", stroke: options.stroke || this.ink, strokeWidth: width, dash }), z,
    });
  }

  // ------------------------------------------------------------ linework
  /** A chain line (long dash, gap, short dash, gap) from `a` to `b`. */
  centerline(a: Pt, b: Pt, options: { overshoot?: number; long?: number; short?: number; gap?: number } = {}): void {
    const { overshoot = 0.0, long = 14.0, short = 3.0, gap = 3.0 } = options;
    const [ux, uy, n] = unit(a, b);
    const a0: Pt = [a[0] - ux * overshoot, a[1] - uy * overshoot];
    const total = n + 2 * overshoot;
    let pos = 0.0;
    const parts: string[] = [];
    let onLong = true;
    while (pos < total) {
      const seg = pyMin(onLong ? long : short, total - pos);
      const p = pos;
      const q = pos + seg;
      parts.push(`M ${fmt([a0[0] + ux * p, a0[1] + uy * p])} L ${fmt([a0[0] + ux * q, a0[1] + uy * q])}`);
      pos = q + gap;
      onLong = !onLong;
    }
    this.line(parts.join(" "), 0.8);
  }

  /** A dashed hidden-edge line. */
  hiddenLine(points: readonly Pt[], options: { width?: number } = {}): void {
    const { width = 1.1 } = options;
    this.line("M " + points.map(fmt).join(" L "), width, "5,3");
  }

  /** Section lining clipped to `polygon`; each polygon in `holes` is left empty. */
  hatch(
    polygon: readonly Pt[],
    options: { angle?: number; gap?: number; width?: number; stroke?: string | null; holes?: ReadonlyArray<readonly Pt[]> } = {},
  ): void {
    const { angle = 45.0, gap = 6.0, width = 0.7, holes = [] } = options;
    const segs = !holes.length ? hatchSegments([...polygon], angle, gap) : Draft.holed(polygon, holes, angle, gap);
    if (!segs.length) return;
    const d = segs.map(([a, b]) => `M ${fmt(a)} L ${fmt(b)}`).join(" ");
    this.d.path(d, { style: new Style({ fill: "none", stroke: options.stroke || this.ink, strokeWidth: width }), z: -1 });
  }

  // Even-odd over one combined set of rings: run the scan with every ring's edges.
  private static holed(
    polygon: readonly Pt[], holes: ReadonlyArray<readonly Pt[]>, angle: number, gap: number,
  ): Array<[Pt, Pt]> {
    const th = pyRadians(angle);
    const ux = pyCos(th);
    const uy = -pySin(th);
    const nx = -uy;
    const ny = ux;
    const rings: Pt[][] = [polygon, ...holes].map((ring) => ring.map(([x, y]): Pt => [x * ux + y * uy, x * nx + y * ny]));
    const lo = pyMin(...rings[0]!.map((r) => r[1]));
    const hi = pyMax(...rings[0]!.map((r) => r[1]));
    const out: Array<[Pt, Pt]> = [];
    let k = Math.floor(lo / gap) + 1;
    while (k * gap < hi) {
      const c = k * gap;
      const xs: number[] = [];
      for (const ring of rings) {
        for (let i = 0; i < ring.length; i++) {
          const [s0, t0] = ring[i]!;
          const [s1, t1] = ring[(i + 1) % ring.length]!;
          if ((t0 <= c && c < t1) || (t1 <= c && c < t0)) xs.push(s0 + (c - t0) * (s1 - s0) / (t1 - t0));
        }
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const a = xs[i]!;
        const b = xs[i + 1]!;
        if (b - a > 0.5) out.push([[a * ux + c * nx, a * uy + c * ny], [b * ux + c * nx, b * uy + c * ny]]);
      }
      k += 1;
    }
    return out;
  }

  // ------------------------------------------------------------ dimensions
  /**
   * A dimension between feature points `a` and `b`.
   *
   * The dimension line runs parallel to a-b at `offset` pixels on the `side`
   * (+1 or -1) of the left-hand normal; extension lines reach it from the features.
   */
  dimension(
    a: Pt, b: Pt, text: string,
    options: { offset?: number; side?: number; extGap?: number; extOver?: number; arrow?: number; textSize?: number | null } = {},
  ): void {
    const { offset = 22.0, side = 1, extGap = 3.0, extOver = 4.0, arrow = 7.0, textSize = null } = options;
    const [ux, uy, n] = unit(a, b);
    const nx = -uy * side;
    const ny = ux * side;
    const a2: Pt = [a[0] + nx * offset, a[1] + ny * offset];
    const b2: Pt = [b[0] + nx * offset, b[1] + ny * offset];
    const ext: string[] = [];
    for (const [p, q] of [[a, a2], [b, b2]] as Array<[Pt, Pt]>) {
      const s: Pt = [p[0] + nx * extGap, p[1] + ny * extGap];
      const e: Pt = [q[0] + nx * extOver, q[1] + ny * extOver];
      ext.push(`M ${fmt(s)} L ${fmt(e)}`);
    }
    this.line(ext.join(" "), 0.7);
    const nchars = Array.from(text).length;
    const inside = n >= 2.6 * arrow + 6 * nchars * 0.5;
    if (inside) {
      this.line(`M ${fmt(a2)} L ${fmt(b2)}`, 0.9);
      this.line(this.arrow(a2, b2, arrow) + " " + this.arrow(b2, a2, arrow), 0.9, "", this.ink);
    } else {
      // arrows outside, pointing in
      const ea: Pt = [a2[0] - ux * (arrow + 6), a2[1] - uy * (arrow + 6)];
      const eb: Pt = [b2[0] + ux * (arrow + 6), b2[1] + uy * (arrow + 6)];
      this.line(`M ${fmt(ea)} L ${fmt(eb)}`, 0.9);
      this.line(this.arrow(a2, ea, arrow) + " " + this.arrow(b2, eb, arrow), 0.9, "", this.ink);
    }
    // Clear the line by half the label's extent along the normal, so a label on a
    // vertical dimension sits beside the line instead of straddling it.
    const size = textSize || this.size;
    const width = 0.55 * size * Array.from(text.replaceAll("$", "").replaceAll("\\", "")).length;
    const gap = pyMax(8.0, Math.abs(nx) * (width / 2 + 3) + Math.abs(ny) * (size / 2 + 2));
    const mid: Pt = [(a2[0] + b2[0]) / 2 + nx * gap, (a2[1] + b2[1]) / 2 + ny * gap];
    this.tag(text, mid, "center", textSize);
  }

  /** A leader through a circle: `R` from the centre, or `diameter` across it. */
  radiusDim(
    center: Pt, radius: number, angle: number,
    options: { text?: string; diameter?: boolean; overshoot?: number } = {},
  ): void {
    const { text = "", diameter = false, overshoot = 26.0 } = options;
    const th = pyRadians(angle);
    const ux = pyCos(th);
    const uy = -pySin(th);
    const edge: Pt = [center[0] + ux * radius, center[1] + uy * radius];
    const start: Pt = diameter ? [center[0] - ux * radius, center[1] - uy * radius] : center;
    const far: Pt = [edge[0] + ux * overshoot, edge[1] + uy * overshoot];
    this.line(`M ${fmt(start)} L ${fmt(far)}`, 0.9);
    this.line(this.arrow(edge, far, 7), 0.9, "", this.ink);
    if (diameter) this.line(this.arrow(start, edge, 7), 0.9, "", this.ink);
    const label = text || (diameter ? "$\\emptyset$" : "$R$");
    this.tag(label, [far[0] + ux * 4, far[1] + uy * 4], ux >= 0 ? "left_center" : "right_center");
  }

  /** A cutting-plane line a-b with lettered arrows at both ends (view side by `direction`). */
  sectionArrows(a: Pt, b: Pt, label: string, options: { direction?: number; length?: number } = {}): void {
    const { direction = 1, length = 22.0 } = options;
    const [ux, uy] = unit(a, b);
    const nx = -uy * direction;
    const ny = ux * direction;
    this.line(`M ${fmt(a)} L ${fmt(b)}`, 1.6, "14,3,3,3");
    for (const p of [a, b]) {
      const tip: Pt = [p[0] + nx * length, p[1] + ny * length];
      this.line(`M ${fmt(p)} L ${fmt(tip)}`, 1.6);
      this.line(this.arrow(tip, p, 9), 1.0, "", this.ink);
      this.tag(label, [tip[0] + nx * 10, tip[1] + ny * 10], "center", this.size + 2);
    }
  }

  /** A feature-control frame with `cells` left to right; returns its right-centre point. */
  gdtFrame(
    at: Pt, cells: readonly string[], options: { height?: number; cellW?: number; widths?: readonly number[] | null } = {},
  ): Pt {
    const { height = 22.0, cellW = 34.0 } = options;
    const widths = options.widths && options.widths.length ? [...options.widths] : cells.map(() => cellW);
    let x = at[0];
    const m = Math.min(cells.length, widths.length);
    for (let i = 0; i < m; i++) {
      const text = cells[i]!;
      const w = widths[i]!;
      this.d.polygon(
        [[x, at[1]], [x + w, at[1]], [x + w, at[1] + height], [x, at[1] + height]],
        { style: new Style({ fill: "#FFFFFF", stroke: this.ink, strokeWidth: 1.1 }), z: 1 },
      );
      if (text === RUNOUT) this.runoutArrow([x + w / 2, at[1] + height / 2], height * 0.28);
      else this.tag(text, [x + w / 2, at[1] + height / 2], "center", this.size, 2);
      x += w;
    }
    return [x, at[1] + height / 2];
  }

  /** The ISO circular-runout symbol: one arrow rising to the right, drawn as a path. */
  private runoutArrow(c: Pt, r: number): void {
    const tail: Pt = [c[0] - r, c[1] + r];
    const tip: Pt = [c[0] + r, c[1] - r];
    this.d.path(`M ${fmt(tail)} L ${fmt(tip)}`, { style: new Style({ fill: "none", stroke: this.ink, strokeWidth: 1.1 }), z: 2 });
    this.d.path(this.arrow(tip, tail, 7), { style: new Style({ fill: this.ink, stroke: this.ink, strokeWidth: 0.5 }), z: 2 });
  }

  // ------------------------------------------------------------ annotation
  /** A label with a thin pointer line ending in a dot on the feature. */
  leader(tip: Pt, labelAt: Pt, text: string, options: { anchor?: string; dot?: boolean } = {}): void {
    const { anchor = "left_center", dot = true } = options;
    this.line(`M ${fmt(tip)} L ${fmt(labelAt)}`, 0.8);
    if (dot) {
      this.d.path(
        `M ${f2(tip[0] - 2.2)} ${f2(tip[1])} a 2.2 2.2 0 1 0 4.4 0 a 2.2 2.2 0 1 0 -4.4 0`,
        { style: new Style({ fill: this.ink, stroke: this.ink, strokeWidth: 0.5 }), z: 2 },
      );
    }
    const gap = anchor.startsWith("left") ? 5 : anchor.startsWith("right") ? -5 : 0;
    this.tag(text, [labelAt[0] + gap, labelAt[1]], anchor);
  }

  /**
   * A periodic trace: `beat(phase)` for phase in [0, 1) repeated `beats` times.
   *
   * Positive values rise above `origin` (the baseline). Returns the sampled pixel points.
   */
  wave(
    origin: Pt, width: number, amp: number, beat: (phase: number) => number,
    options: { beats?: number; samples?: number; stroke?: string | null; line?: number } = {},
  ): Pt[] {
    const { beats = 3, samples = 60, line = 1.5 } = options;
    const pts: Pt[] = [];
    const total = pyMax(beats * samples, 2);
    for (let i = 0; i < total + 1; i++) {
      const t = i / samples;
      const phase = t - Math.floor(t);
      const x = origin[0] + width * i / total;
      pts.push([x, origin[1] - amp * beat(phase)]);
    }
    const d = "M " + pts.map(fmt).join(" L ");
    this.d.path(d, { style: new Style({ fill: "none", stroke: options.stroke || this.ink, strokeWidth: line }), z: 0 });
    return pts;
  }
}

/** One ECG cardiac cycle on [0, 1): P wave, QRS complex, T wave (unit R peak). */
export function ecgBeat(phase: number): number {
  const g = (mu: number, sigma: number, a: number): number => {
    const dd = phase - mu;
    return a * pyExp(-(dd * dd) / (2 * sigma * sigma));
  };
  return g(0.16, 0.025, 0.12) - g(0.285, 0.008, 0.12) + g(0.31, 0.010, 1.0) - g(0.335, 0.010, 0.22) + g(0.55, 0.045, 0.28);
}
