/**
 * Data-space plotting on a Diagram: axes, curves, regions, fields and bars.
 *
 * `Plot` owns a mapping from data coordinates to canvas pixels and draws with the
 * diagram's own primitives (paths, polylines, polygons, text), so a plot is an
 * ordinary part of a figure and takes part in lint, SVG and PDF output like any
 * other element. No dependencies.
 *
 *     const d = new Diagram("Area under a curve", { theme: "paper" });
 *     const p = new Plot(d, { x: [0, 4], y: [0, 3], origin: [80, 300], size: [400, 240] });
 *     p.grid();
 *     p.axes({ xlabel: "$x$", ylabel: "$y$" });
 *     p.area((x) => x ** 0.5, 1, 3, { fill: "#DCE6F2" });
 *     p.function((x) => x ** 0.5, { stroke: "#1F2F57" });
 *
 * Python keyword arguments become one trailing options object. The positional
 * arguments that carry the data stay positional (`area(f, a, b, opts)`,
 * `dot(x, y, opts)`, `label(x, y, text, opts)`). `function(f, lo, hi, opts)` also
 * takes `lo` and `hi` as positional numbers, as the Python examples do.
 *
 * Beyond the basics: `axes` accepts `xtickLabels` / `ytickLabels` (value ->
 * text, math markup allowed) and `xlabels` / `ylabels` to hide one axis' labels;
 * log axes get decade ticks (`logTicks`) labelled `$10^{k}$`; `dot` takes
 * `fill` / `stroke` for open markers; `legend` draws line swatches with
 * labels; `stackedBars` stacks several series; `orbit` integrates a planar
 * system backward and forward in time and marks the direction of flow.
 */
import type { Diagram } from "./diagram.js";
import { ValueError } from "./errors.js";
import { ZeroDivisionError } from "./geometry.js";
import { pyFormatFixed, pyMax, pyMin, pyRepr, pyRound } from "./py/format.js";
import { pyCos, pyHypot, pyIsClose, pyLog, pyLog10, pyPow, pySin } from "./py/math.js";
import { Style } from "./style.js";

export type Pt = [number, number];

export const INK = "#1F2F57";
export const GRID = "#D9DDE6";

const f2 = (v: number): string => pyFormatFixed(v, 2);

/** Python `format(v, ".6g")`. */
function formatG6(v: number): string {
  const prec = 6;
  if (Number.isNaN(v)) return "nan";
  if (v === Infinity) return "inf";
  if (v === -Infinity) return "-inf";
  if (v === 0) return Object.is(v, -0) ? "-0" : "0";
  const neg = v < 0;
  const m = /^(\d)\.(\d+)e([+-]\d+)$/.exec(Math.abs(v).toExponential(60));
  if (!m) throw new Error("unexpected exponential form");
  let digits = m[1]! + m[2]!;
  let exp = Number(m[3]);
  const rest = digits.slice(prec);
  digits = digits.slice(0, prec);
  const lastOdd = (digits.charCodeAt(prec - 1) - 48) % 2 === 1;
  const up = rest[0]! > "5" || (rest[0] === "5" && (/[1-9]/.test(rest.slice(1)) || lastOdd));
  if (up) {
    digits = (BigInt(digits) + 1n).toString();
    if (digits.length > prec) {
      digits = digits.slice(0, prec);
      exp += 1;
    }
  }
  let body: string;
  if (exp < -4 || exp >= prec) {
    const frac = digits.slice(1).replace(/0+$/, "");
    const ae = Math.abs(exp);
    body = digits[0]! + (frac ? "." + frac : "") + "e" + (exp < 0 ? "-" : "+") + (ae < 10 ? "0" : "") + ae;
  } else if (exp >= 0) {
    const ip = digits.slice(0, exp + 1);
    const frac = digits.slice(exp + 1).replace(/0+$/, "");
    body = ip + (frac ? "." + frac : "");
  } else {
    const frac = ("0".repeat(-exp - 1) + digits).replace(/0+$/, "");
    body = "0." + frac;
  }
  return (neg ? "-" : "") + body;
}

/** A 1/2/5 x 10^n tick step giving roughly `target` ticks over `span`. */
export function niceStep(span: number, target = 6): number {
  if (span <= 0) return 1.0;
  const raw = span / pyMax(target, 1);
  const k = Math.floor(pyLog10(raw));
  const mag = k >= 0 ? 10 ** k : pyPow(10, k);
  for (const m of [1, 2, 5, 10]) {
    if (raw <= m * mag) return m * mag;
  }
  return 10 * mag;
}

/** Decade ticks (powers of ten) inside the positive range [lo, hi]. */
export function logTicks(lo: number, hi: number): number[] {
  if (lo <= 0 || hi <= 0) return [];
  const first = Math.ceil(pyLog10(lo) - 1e-9) || 0; // `|| 0`: Python's int has no -0
  const last = Math.floor(pyLog10(hi) + 1e-9) || 0;
  const out: number[] = [];
  for (let k = first; k < last + 1; k++) out.push(pyPow(10.0, k));
  return out;
}

function logLabel(v: number): string {
  return `$10^{${pyRound(pyLog10(v))}}$`;
}

/**
 * Tick positions inside [lo, hi] on multiples of `step`.
 *
 * With `scale = "log"` and no `step` the ticks are the decades in the range.
 */
export function ticks(lo: number, hi: number, step: number | null = null, scale = "linear"): number[] {
  if (scale === "log" && (step === null || step === undefined)) return logTicks(lo, hi);
  const s = step || niceStep(hi - lo);
  const first = Math.ceil(lo / s - 1e-9) || 0; // `|| 0`: Python's int has no -0
  const last = Math.floor(hi / s + 1e-9) || 0;
  const out: number[] = [];
  for (let i = first; i < last + 1; i++) out.push(pyRound(i * s, 10));
  return out;
}

function fmt(v: number): string {
  if (Math.abs(v) < 1e-12) return "0";
  return formatG6(v).replaceAll("-", "\u2212");
}

type Fn = (x: number) => number;
type Fn2 = (x: number, y: number) => number;
type FnPt = (x: number, y: number) => Pt;
type Pts = ReadonlyArray<Pt | null>;
type LabelMap = Map<number, string> | Record<number, string> | null | undefined;

const toMap = (m: LabelMap): Map<number, string> =>
  m instanceof Map ? m : new Map(Object.entries(m ?? {}).map(([k, v]) => [Number(k), v as string]));

/** Python's `except (ZeroDivisionError, ValueError, OverflowError)`. */
function isMathError(e: unknown): boolean {
  return e instanceof ZeroDivisionError || e instanceof ValueError || e instanceof RangeError;
}

export interface PlotOptions {
  x: [number, number];
  y: [number, number];
  origin?: Pt;
  size?: Pt;
  xscale?: string;
  yscale?: string;
}

export interface AxesOptions {
  xlabel?: string;
  ylabel?: string;
  xstep?: number | null;
  ystep?: number | null;
  throughZero?: boolean;
  labels?: boolean;
  arrows?: boolean;
  size?: number;
  xtickLabels?: LabelMap;
  ytickLabels?: LabelMap;
  xlabels?: boolean | null;
  ylabels?: boolean | null;
}

export interface LineOptions {
  stroke?: string;
  width?: number;
  dash?: string;
}

export interface FunctionOptions extends LineOptions {
  lo?: number | null;
  hi?: number | null;
  n?: number;
  jump?: number | null;
}

export interface DotOptions {
  radius?: number;
  label?: string;
  size?: number;
  dx?: number;
  dy?: number;
  anchor?: string;
  fill?: string | null;
  stroke?: string | null;
}

export interface LabelOptions {
  size?: number;
  anchor?: string;
  dx?: number;
  dy?: number;
  color?: string | null;
}

export interface OrbitOptions {
  tBack?: number;
  tFwd?: number;
  arrows?: readonly number[];
  steps?: number;
  stroke?: string;
  width?: number;
  head?: number;
}

/**
 * A rectangular data window drawn onto `diagram`.
 *
 * `x` and `y` are the data ranges, `origin` the pixel of the window's
 * bottom-left corner and `size` its pixel width and height. `xscale` and
 * `yscale` may be `"log"` for positive ranges.
 */
export class Plot {
  d: Diagram;
  x: [number, number];
  y: [number, number];
  ox: number;
  oy: number;
  w: number;
  h: number;
  xscale: string;
  yscale: string;

  constructor(diagram: Diagram, options: PlotOptions) {
    const { x, y, origin = [80.0, 320.0], size = [400.0, 260.0], xscale = "linear", yscale = "linear" } = options;
    for (const [name, [lo, hi], scale] of [["x", x, xscale], ["y", y, yscale]] as const) {
      if (!(lo < hi)) throw new ValueError(`${name} range must have lo < hi, got (${pyNum(lo)}, ${pyNum(hi)})`);
      if (scale !== "linear" && scale !== "log") throw new ValueError(`${name}scale must be 'linear' or 'log'`);
      if (scale === "log" && lo <= 0) throw new ValueError(`a log ${name} axis needs a positive range`);
    }
    this.d = diagram;
    this.x = x;
    this.y = y;
    [this.ox, this.oy] = origin;
    [this.w, this.h] = size;
    this.xscale = xscale;
    this.yscale = yscale;
  }

  // ------------------------------------------------------------------ mapping
  private static unit(v: number, lo: number, hi: number, scale: string): number {
    if (scale === "log") return (pyLog(v) - pyLog(lo)) / (pyLog(hi) - pyLog(lo));
    return (v - lo) / (hi - lo);
  }

  /** Pixel position of data point (x, y). */
  px(x: number, y: number): Pt {
    return [
      this.ox + Plot.unit(x, this.x[0], this.x[1], this.xscale) * this.w,
      this.oy - Plot.unit(y, this.y[0], this.y[1], this.yscale) * this.h,
    ];
  }

  /** True if data point `p` lies in the plot window (with a 1e-9 tolerance). */
  inside(p: Pt): boolean {
    return this.x[0] - 1e-9 <= p[0] && p[0] <= this.x[1] + 1e-9 && this.y[0] - 1e-9 <= p[1] && p[1] <= this.y[1] + 1e-9;
  }

  /** Liang-Barsky clip of segment ab to the data window. */
  private clipSegment(a: Pt, b: Pt): [Pt, Pt] | null {
    let t0 = 0.0;
    let t1 = 1.0;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const tests: Array<[number, number]> = [
      [-dx, a[0] - this.x[0]],
      [dx, this.x[1] - a[0]],
      [-dy, a[1] - this.y[0]],
      [dy, this.y[1] - a[1]],
    ];
    for (const [p, q] of tests) {
      if (Math.abs(p) < 1e-15) {
        if (q < 0) return null;
        continue;
      }
      const t = q / p;
      if (p < 0) {
        if (t > t1) return null;
        t0 = pyMax(t0, t);
      } else {
        if (t < t0) return null;
        t1 = pyMin(t1, t);
      }
    }
    return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
  }

  /**
   * Split a sample list into connected runs clipped to the window.
   *
   * `null` (or a non-finite point) breaks the curve, as at an asymptote.
   */
  private runs(pts: Pts): Pt[][] {
    const runs: Pt[][] = [];
    let cur: Pt[] = [];
    let prev: Pt | null = null;
    const same = (a: Pt, b: Pt): boolean => a[0] === b[0] && a[1] === b[1];
    for (const p of pts) {
      if (p === null || p === undefined || !(Number.isFinite(p[0]) && Number.isFinite(p[1]))) {
        if (cur.length > 1) runs.push(cur);
        cur = [];
        prev = null;
        continue;
      }
      if (prev !== null) {
        const seg = this.clipSegment(prev, p);
        if (seg === null) {
          if (cur.length > 1) runs.push(cur);
          cur = [];
        } else {
          const [a, b] = seg;
          if (cur.length === 0 || !same(cur[cur.length - 1]!, a)) {
            if (cur.length > 1) runs.push(cur);
            cur = [a];
          }
          cur.push(b);
          if (!same(b, p)) {
            // left the window: end the run here
            runs.push(cur);
            cur = [];
          }
        }
      }
      prev = p;
    }
    if (cur.length > 1) runs.push(cur);
    return runs;
  }

  // ------------------------------------------------------------------ frame
  /** Light grid lines at the tick positions. */
  grid(options: { xstep?: number | null; ystep?: number | null; color?: string } = {}): void {
    const { xstep = null, ystep = null, color = GRID } = options;
    const style = new Style({ fill: "none", stroke: color, strokeWidth: 0.6 });
    const parts: string[] = [];
    for (const tx of ticks(this.x[0], this.x[1], xstep, this.xscale)) {
      const a = this.px(tx, this.y[0]);
      const b = this.px(tx, this.y[1]);
      parts.push(`M ${f2(a[0])} ${f2(a[1])} L ${f2(b[0])} ${f2(b[1])}`);
    }
    for (const ty of ticks(this.y[0], this.y[1], ystep, this.yscale)) {
      const a = this.px(this.x[0], ty);
      const b = this.px(this.x[1], ty);
      parts.push(`M ${f2(a[0])} ${f2(a[1])} L ${f2(b[0])} ${f2(b[1])}`);
    }
    if (parts.length) this.d.path(parts.join(" "), { style, z: -3 });
  }

  /**
   * Axes with tick marks and numeric labels.
   *
   * With `throughZero` the axes cross at the data origin when it lies in
   * the window; otherwise they run along the bottom and left edges.
   * `xtickLabels` / `ytickLabels` map a tick value to its label text
   * (math markup allowed; keys inside the window become ticks too).
   * `xlabels` / `ylabels` default to `labels` and switch one axis'
   * labels on or off. Log axes are labelled `$10^{k}$` at each decade.
   */
  axes(options: AxesOptions = {}): void {
    const {
      xlabel = "", ylabel = "", xstep = null, ystep = null, throughZero = true, labels = true, arrows = true, size = 11,
    } = options;
    const xl = options.xlabels === null || options.xlabels === undefined ? labels : options.xlabels;
    const yl = options.ylabels === null || options.ylabels === undefined ? labels : options.ylabels;
    const xcustom = toMap(options.xtickLabels);
    const ycustom = toMap(options.ytickLabels);

    const tickSet = (lo: number, hi: number, step: number | null, scale: string, custom: Map<number, string>): number[] => {
      const vals = ticks(lo, hi, step, scale);
      for (const k of custom.keys()) {
        if (lo - 1e-9 <= k && k <= hi + 1e-9 && !vals.some((v) => pyIsClose(k, v, 1e-9, 1e-9))) vals.push(k);
      }
      return vals.sort((a, b) => a - b);
    };

    const textFor = (v: number, custom: Map<number, string>, scale: string): string => {
      for (const [k, t] of custom) {
        if (pyIsClose(k, v, 1e-9, 1e-9)) return t;
      }
      return scale === "log" ? logLabel(v) : fmt(v);
    };
    const anyZero = (m: Map<number, string>): boolean => [...m.keys()].some((k) => Math.abs(k) < 1e-12);

    const zx = throughZero && this.x[0] <= 0 && 0 <= this.x[1] && this.xscale === "linear" ? 0.0 : this.x[0];
    const zy = throughZero && this.y[0] <= 0 && 0 <= this.y[1] && this.yscale === "linear" ? 0.0 : this.y[0];
    const ax0 = this.px(this.x[0], zy);
    const ax1 = this.px(this.x[1], zy);
    const ay0 = this.px(zx, this.y[0]);
    const ay1 = this.px(zx, this.y[1]);
    const head = arrows ? "stealth" : "none";
    const opts = { routing: "direct", width: 1.2, head };
    this.d.connect(ax0, [ax1[0] + 12, ax1[1]], opts);
    this.d.connect(ay0, [ay1[0], ay1[1] - 12], opts);
    const tickParts: string[] = [];
    const crosses = zx === 0 && zy === 0;
    const xts = tickSet(this.x[0], this.x[1], xstep, this.xscale, xcustom);
    for (const tx of xts) {
      const p = this.px(tx, zy);
      tickParts.push(`M ${f2(p[0])} ${f2(p[1] - 3)} v 6`);
      const shared = Math.abs(tx) < 1e-12 && crosses && !anyZero(xcustom);
      if (xl && !shared) {
        // shared origin label drawn once, below
        this.d.text(textFor(tx, xcustom, this.xscale), { size }).at(p[0], p[1] + 6, "top_center");
      }
    }
    const cornerXLabelled = xl && xts.some((tx) => pyIsClose(tx, this.x[0], 1e-9, 1e-9));
    for (const ty of tickSet(this.y[0], this.y[1], ystep, this.yscale, ycustom)) {
      const p = this.px(zx, ty);
      tickParts.push(`M ${f2(p[0] - 3)} ${f2(p[1])} h 6`);
      if (yl) {
        if (Math.abs(ty) < 1e-12 && crosses && !anyZero(ycustom)) continue;
        // Off-zero axes meet at the window corner; when both ranges start at the same
        // value the two corner labels would read alike and collide, so keep the x one.
        if (
          !crosses && zx === this.x[0] && zy === this.y[0] && cornerXLabelled && pyIsClose(this.x[0], this.y[0], 1e-9, 1e-9) &&
          pyIsClose(ty, this.y[0], 1e-9, 1e-9)
        ) {
          continue;
        }
        this.d.text(textFor(ty, ycustom, this.yscale), { size }).at(p[0] - 7, p[1], "right_center");
      }
    }
    if ((xl || yl) && crosses && this.xscale === "linear" && this.yscale === "linear" && !anyZero(xcustom) && !anyZero(ycustom)) {
      const o = this.px(0, 0);
      this.d.text("0", { size }).at(o[0] - 6, o[1] + 4, "top_right");
    }
    if (tickParts.length) this.d.path(tickParts.join(" "), { style: new Style({ fill: "none", stroke: INK, strokeWidth: 0.9 }) });
    if (xlabel) this.d.text(xlabel, { size: size + 3 }).at(ax1[0] + 18, ax1[1], "left_center");
    if (ylabel) this.d.text(ylabel, { size: size + 3 }).at(ay1[0], ay1[1] - 18, "bottom_center");
  }

  // ------------------------------------------------------------------ curves
  private drawRuns(runs: Pt[][], style: Style, z = 0): void {
    if (!runs.length) return;
    const parts: string[] = [];
    for (const run of runs) {
      const pts = run.map((p) => this.px(p[0], p[1]));
      parts.push("M " + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join(" L "));
    }
    this.d.path(parts.join(" "), { style, z });
  }

  /** Evaluate `f` at `n + 1` points; failures and non-finite values become breaks. */
  sample(f: Fn, options: { lo?: number | null; hi?: number | null; n?: number } = {}): Array<Pt | null> {
    const { n = 400 } = options;
    const lo = options.lo ?? this.x[0];
    const hi = options.hi ?? this.x[1];
    const out: Array<Pt | null> = [];
    for (let i = 0; i < n + 1; i++) {
      const t = i / n;
      const x = this.xscale === "log" ? lo * pyPow(hi / lo, t) : lo + (hi - lo) * t;
      let y: number;
      try {
        y = Number(f(x));
      } catch (e) {
        if (isMathError(e)) {
          out.push(null);
          continue;
        }
        throw e;
      }
      out.push(Number.isFinite(y) ? [x, y] : null);
    }
    return out;
  }

  /**
   * Plot y = f(x), clipped to the window.
   *
   * Where consecutive samples differ by more than `jump` (data units of y)
   * the curve is broken, so a tangent's asymptote is not joined across.
   */
  function(f: Fn, options?: FunctionOptions): void;
  function(f: Fn, lo: number | null, hi?: number | null, options?: FunctionOptions): void;
  function(f: Fn, a?: number | null | FunctionOptions, b?: number | null, c?: FunctionOptions): void {
    const o: FunctionOptions = typeof a === "object" && a !== null ? a : { ...(c ?? {}), lo: a ?? c?.lo, hi: b ?? c?.hi };
    const { stroke = INK, width = 1.8, dash = "", n = 400, jump = null } = o;
    let pts: Array<Pt | null> = this.sample(f, { lo: o.lo, hi: o.hi, n });
    if (jump !== null) {
      const broken: Array<Pt | null> = [];
      let prev: Pt | null = null;
      for (const p of pts) {
        if (p !== null && prev !== null && Math.abs(p[1] - prev[1]) > jump) broken.push(null);
        broken.push(p);
        prev = p;
      }
      pts = broken;
    }
    this.drawRuns(this.runs(pts), new Style({ fill: "none", stroke, strokeWidth: width, dash }), 1);
  }

  /** Plot (fx(t), fy(t)) for t in [t0, t1]; returns the sampled points. */
  parametric(fx: Fn, fy: Fn, t0: number, t1: number, options: LineOptions & { n?: number } = {}): Pt[] {
    const { stroke = INK, width = 1.8, dash = "", n = 400 } = options;
    const pts: Array<Pt | null> = [];
    for (let i = 0; i < n + 1; i++) {
      const t = t0 + (t1 - t0) * i / n;
      try {
        pts.push([Number(fx(t)), Number(fy(t))]);
      } catch (e) {
        if (!isMathError(e)) throw e;
        pts.push(null);
      }
    }
    this.drawRuns(this.runs(pts), new Style({ fill: "none", stroke, strokeWidth: width, dash }), 1);
    return pts.filter((p): p is Pt => p !== null);
  }

  /** A line through data points, clipped to the window. */
  polyline(pts: Iterable<Pt | null>, options: LineOptions = {}): void {
    const { stroke = INK, width = 1.8, dash = "" } = options;
    this.drawRuns(this.runs(Array.from(pts)), new Style({ fill: "none", stroke, strokeWidth: width, dash }), 1);
  }

  /** Draw a straight line between two data points; `width` in px, `dash` an SVG dasharray. */
  line(a: Pt, b: Pt, options: LineOptions = {}): void {
    const { stroke = INK, width = 1.2, dash = "" } = options;
    this.polyline([a, b], { stroke, width, dash });
  }

  /** Draw a horizontal line at data y across the full x range. */
  hline(y: number, options: LineOptions = {}): void {
    const { stroke = "#8A5A00", dash = "5,4", width = 1.0 } = options;
    this.line([this.x[0], y], [this.x[1], y], { stroke, width, dash });
  }

  /** Draw a vertical line at data x across the full y range. */
  vline(x: number, options: LineOptions = {}): void {
    const { stroke = "#8A5A00", dash = "5,4", width = 1.0 } = options;
    this.line([x, this.y[0]], [x, this.y[1]], { stroke, width, dash });
  }

  /** Draw the tangent to f at x0 over x0 +- half; returns its slope. */
  tangent(f: Fn, x0: number, options: LineOptions & { half?: number; h?: number } = {}): number {
    const { half = 1.0, h = 1e-5, stroke = "#8A5A00", width = 1.3, dash = "" } = options;
    const slope = (f(x0 + h) - f(x0 - h)) / (2 * h);
    const y0 = f(x0);
    this.line([x0 - half, y0 - slope * half], [x0 + half, y0 + slope * half], { stroke, width, dash });
    return slope;
  }

  // ------------------------------------------------------------------ regions
  /** Shade between f and g (default the x-axis) from a to b, clipped to the window. */
  area(f: Fn, a: number, b: number, options: { g?: Fn | null; fill?: string; opacity?: number; n?: number } = {}): void {
    const { g = null, fill = "#DCE6F2", opacity = 0.9, n = 200 } = options;
    const clamp = (v: number): number => pyMin(pyMax(v, this.y[0]), this.y[1]);
    const xs: number[] = [];
    for (let i = 0; i < n + 1; i++) xs.push(a + (b - a) * i / n);
    const top = xs.map((x) => this.px(x, clamp(f(x))));
    const base = [...xs].reverse().map((x) => this.px(x, clamp(g ? g(x) : 0.0)));
    this.d.polygon([...top, ...base], { style: new Style({ fill, stroke: "none", opacity }), z: -2 });
  }

  /**
   * Riemann rectangles of f over [x0, x1]; `rule` is left, right, mid, lower or upper.
   *
   * Returns the sum of the rectangle areas.
   */
  bars(
    x0: number, x1: number, f: Fn, n: number,
    options: { rule?: string; fill?: string; stroke?: string; width?: number } = {},
  ): number {
    const { rule = "left", fill = "#DCE6F2", stroke = INK, width = 0.9 } = options;
    const dx = (x1 - x0) / n;
    let total = 0.0;
    for (let i = 0; i < n; i++) {
      const lo = x0 + i * dx;
      const hi = x0 + (i + 1) * dx;
      let v: number;
      if (rule === "left") v = f(lo);
      else if (rule === "right") v = f(hi);
      else if (rule === "mid") v = f((lo + hi) / 2);
      else {
        const samples: number[] = [];
        for (let k = 0; k < 9; k++) samples.push(f(lo + dx * k / 8));
        v = rule === "lower" ? pyMin(...samples) : pyMax(...samples);
      }
      total += v * dx;
      const pts = [this.px(lo, 0), this.px(lo, v), this.px(hi, v), this.px(hi, 0)];
      this.d.polygon(pts, { style: new Style({ fill, stroke, strokeWidth: width }), z: -1 });
    }
    return total;
  }

  /** A shaded band between two curves, e.g. a confidence interval. */
  band(lo: Fn, hi: Fn, options: { a?: number | null; b?: number | null; fill?: string; n?: number } = {}): void {
    const { fill = "#E8E1F3", n = 200 } = options;
    const a = options.a ?? this.x[0];
    const b = options.b ?? this.x[1];
    this.area(hi, a, b, { g: lo, fill, n });
  }

  // ------------------------------------------------------------------ fields
  /** Short line segments of slope f(x, y) on an nx by ny grid (a direction field). */
  slopeField(f: Fn2, options: { nx?: number; ny?: number; length?: number; stroke?: string; width?: number } = {}): void {
    const { nx = 14, ny = 10, length = 18.0, stroke = "#7C8AA8", width = 1.0 } = options;
    const parts: string[] = [];
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        const x = this.x[0] + (this.x[1] - this.x[0]) * (i + 0.5) / nx;
        const y = this.y[0] + (this.y[1] - this.y[0]) * (j + 0.5) / ny;
        let m: number;
        try {
          m = Number(f(x, y));
        } catch (e) {
          if (!isMathError(e)) throw e;
          continue;
        }
        if (!Number.isFinite(m)) continue;
        // Slope is in data units; convert to the pixel direction.
        const sx = this.w / (this.x[1] - this.x[0]);
        const sy = this.h / (this.y[1] - this.y[0]);
        const vx = 1.0 * sx;
        const vy = m * sy;
        const norm = pyHypot(vx, vy);
        const ux = vx / norm * length / 2;
        const uy = vy / norm * length / 2;
        const [cx, cy] = this.px(x, y);
        parts.push(`M ${f2(cx - ux)} ${f2(cy + uy)} L ${f2(cx + ux)} ${f2(cy - uy)}`);
      }
    }
    if (parts.length) this.d.path(parts.join(" "), { style: new Style({ fill: "none", stroke, strokeWidth: width }), z: -1 });
  }

  /** Arrows of direction f(x, y) on a grid; all have the same pixel length. */
  vectorField(
    f: FnPt, options: { nx?: number; ny?: number; length?: number; stroke?: string; width?: number; head?: number } = {},
  ): void {
    const { nx = 12, ny = 9, length = 20.0, stroke = "#7C8AA8", width = 1.0, head = 4.0 } = options;
    const parts: string[] = [];
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < ny; j++) {
        const x = this.x[0] + (this.x[1] - this.x[0]) * (i + 0.5) / nx;
        const y = this.y[0] + (this.y[1] - this.y[0]) * (j + 0.5) / ny;
        let u: number;
        let v: number;
        try {
          [u, v] = f(x, y);
        } catch (e) {
          if (!isMathError(e)) throw e;
          continue;
        }
        const n = pyHypot(u, v);
        if (!Number.isFinite(n) || n < 1e-12) continue;
        const ux = u / n;
        const uy = -v / n; // y grows downward on the canvas
        const [cx, cy] = this.px(x, y);
        const tx = cx - ux * length / 2;
        const ty = cy - uy * length / 2;
        const hx = cx + ux * length / 2;
        const hy = cy + uy * length / 2;
        parts.push(`M ${f2(tx)} ${f2(ty)} L ${f2(hx)} ${f2(hy)}`);
        const px_ = -uy;
        const py_ = ux;
        parts.push(
          `M ${f2(hx - ux * head + px_ * head * 0.6)} ${f2(hy - uy * head + py_ * head * 0.6)} ` +
            `L ${f2(hx)} ${f2(hy)} ` +
            `L ${f2(hx - ux * head - px_ * head * 0.6)} ${f2(hy - uy * head - py_ * head * 0.6)}`,
        );
      }
    }
    if (parts.length) this.d.path(parts.join(" "), { style: new Style({ fill: "none", stroke, strokeWidth: width }), z: -1 });
  }

  /** Integrate x' = f(x, y) from `start` with fourth-order Runge-Kutta and draw it. */
  trajectory(f: FnPt, start: Pt, options: { tEnd?: number; steps?: number; stroke?: string; width?: number } = {}): Pt[] {
    const { tEnd = 10.0, steps = 600, stroke = INK, width = 1.6 } = options;
    const h = tEnd / steps;
    let [x, y] = start;
    const pts: Pt[] = [[x, y]];
    for (let s = 0; s < steps; s++) {
      const k1 = f(x, y);
      const k2 = f(x + h / 2 * k1[0], y + h / 2 * k1[1]);
      const k3 = f(x + h / 2 * k2[0], y + h / 2 * k2[1]);
      const k4 = f(x + h * k3[0], y + h * k3[1]);
      x += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
      y += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      if (!(Number.isFinite(x) && Number.isFinite(y))) break;
      pts.push([x, y]);
    }
    this.polyline(pts, { stroke, width });
    return pts;
  }

  /** Integrate y' = f(x, y) from (x0, y0) to x1 (RK4) and draw the solution curve. */
  solveOde(
    f: Fn2, x0: number, y0: number,
    options: { x1?: number | null; steps?: number; stroke?: string; width?: number; dash?: string } = {},
  ): Pt[] {
    const { steps = 400, stroke = INK, width = 1.8, dash = "" } = options;
    const x1 = options.x1 ?? this.x[1];
    const h = (x1 - x0) / steps;
    let x = x0;
    let y = y0;
    const pts: Pt[] = [[x, y]];
    for (let s = 0; s < steps; s++) {
      const k1 = f(x, y);
      const k2 = f(x + h / 2, y + h / 2 * k1);
      const k3 = f(x + h / 2, y + h / 2 * k2);
      const k4 = f(x + h, y + h * k3);
      y += h / 6 * (k1 + 2 * k2 + 2 * k3 + k4);
      x += h;
      if (!Number.isFinite(y)) break;
      pts.push([x, y]);
    }
    this.polyline(pts, { stroke, width, dash });
    return pts;
  }

  // ------------------------------------------------------------------ marks
  /**
   * A marked data point with an optional label.
   *
   * `fill` / `stroke` give a custom marker; `fill: "none"` (or white)
   * with a `stroke` makes an open marker, as for an excluded endpoint.
   */
  dot(x: number, y: number, options: DotOptions = {}): unknown {
    const { radius = 3.5, label = "", size = 12, dx = 8, dy = -8, anchor = "bottom_left" } = options;
    const fill = options.fill ?? null;
    const stroke = options.stroke ?? null;
    const p = this.px(x, y);
    let mark: unknown;
    if (fill === null && stroke === null) {
      mark = this.d.point(p[0], p[1], { dot: true, radius });
    } else {
      const ring: Pt[] = [];
      for (let k = 0; k < 24; k++) ring.push([p[0] + radius * pyCos(2 * Math.PI * k / 24), p[1] + radius * pySin(2 * Math.PI * k / 24)]);
      mark = this.d.polygon(ring, {
        style: new Style({ fill: fill !== null ? fill : INK, stroke: stroke || INK, strokeWidth: 1.3 }), z: 2,
      });
    }
    if (label) this.d.text(label, { size }).at(p[0] + dx, p[1] + dy, anchor);
    return mark;
  }

  /** Text at data position (x, y), nudged by (dx, dy) pixels. */
  label(x: number, y: number, text: string, options: LabelOptions = {}): void {
    const { size = 12, anchor = "left_center", dx = 0, dy = 0, color = null } = options;
    const p = this.px(x, y);
    const kw: { size: number; color?: string } = { size };
    if (color) kw.color = color;
    this.d.text(text, kw).at(p[0] + dx, p[1] + dy, anchor);
  }

  /** A rectangle around the data window. */
  frame(options: { stroke?: string; width?: number } = {}): void {
    const { stroke = INK, width = 1.0 } = options;
    const pts = [
      this.px(this.x[0], this.y[0]), this.px(this.x[1], this.y[0]),
      this.px(this.x[1], this.y[1]), this.px(this.x[0], this.y[1]),
    ];
    this.d.polygon(pts, { style: new Style({ fill: "none", stroke, strokeWidth: width }), z: -1 });
  }

  /** Candlesticks from (x, open, high, low, close); rising candles are filled `up`. */
  candles(
    data: ReadonlyArray<readonly [number, number, number, number, number]>,
    options: { width?: number; up?: string; down?: string } = {},
  ): void {
    const { width = 0.6, up = "#2E8B57", down = "#C0392B" } = options;
    for (const [x, o, h, lo, c] of data) {
      const colour = c >= o ? up : down;
      this.polyline([[x, lo], [x, h]], { stroke: colour, width: 1.2 });
      const half = width / 2;
      const pts = [this.px(x - half, o), this.px(x + half, o), this.px(x + half, c), this.px(x - half, c)];
      this.d.polygon(pts, { style: new Style({ fill: colour, stroke: colour, strokeWidth: 1.0 }), z: 1 });
    }
  }

  /** Vertical bars from (x, value) pairs, rising from the x-axis. */
  barChart(
    data: ReadonlyArray<readonly [number, number]>, options: { width?: number; fill?: string; stroke?: string } = {},
  ): void {
    const { width = 0.7, fill = "#8FB3DE", stroke = INK } = options;
    const base = pyMax(this.y[0], 0.0);
    for (const [x, v] of data) {
      const pts = [
        this.px(x - width / 2, base), this.px(x - width / 2, v), this.px(x + width / 2, v), this.px(x + width / 2, base),
      ];
      this.d.polygon(pts, { style: new Style({ fill, stroke, strokeWidth: 0.9 }), z: 0 });
    }
  }

  /** Stacked bars from (x, [v1, v2, ...]); series stack upward from the baseline. */
  stackedBars(
    data: ReadonlyArray<readonly [number, readonly number[]]>, fills: readonly string[],
    options: { width?: number; stroke?: string } = {},
  ): void {
    const { width = 0.7, stroke = INK } = options;
    const base = pyMax(this.y[0], 0.0);
    for (const [x, vals] of data) {
      let lo = base;
      vals.forEach((v, i) => {
        const hi = lo + v;
        const pts = [
          this.px(x - width / 2, lo), this.px(x - width / 2, hi), this.px(x + width / 2, hi), this.px(x + width / 2, lo),
        ];
        this.d.polygon(pts, { style: new Style({ fill: fills[i % fills.length]!, stroke, strokeWidth: 0.9 }), z: 0 });
        lo = hi;
      });
    }
  }

  /**
   * A stacked key at pixel `at` (top-left): a swatch and a label per row.
   *
   * Each entry is `[label, stroke, kind]`. `kind` is `""` for a solid
   * line, a dash pattern such as `"5,4"` for a dashed one, `"fill"` for a
   * filled box in `stroke` colour, or `"dot"` for a round marker.
   */
  legend(entries: ReadonlyArray<readonly [string, string, string]>, at: Pt, options: { size?: number; row?: number | null } = {}): void {
    const { size = 11 } = options;
    const row = options.row || size * 1.7;
    const [x0, y0] = at;
    entries.forEach(([label, colour, kind], i) => {
      const cy = y0 + i * row + row / 2;
      if (kind === "fill") {
        const pts: Pt[] = [[x0, cy - 5], [x0 + 22, cy - 5], [x0 + 22, cy + 5], [x0, cy + 5]];
        this.d.polygon(pts, { style: new Style({ fill: colour, stroke: INK, strokeWidth: 0.8 }), z: 2 });
      } else if (kind === "dot") {
        const ring: Pt[] = [];
        for (let k = 0; k < 16; k++) ring.push([x0 + 11 + 3.5 * pyCos(2 * Math.PI * k / 16), cy + 3.5 * pySin(2 * Math.PI * k / 16)]);
        this.d.polygon(ring, { style: new Style({ fill: colour, stroke: colour, strokeWidth: 1.0 }), z: 2 });
      } else {
        this.d.path(`M ${f2(x0)} ${f2(cy)} h 22`, { style: new Style({ fill: "none", stroke: colour, strokeWidth: 1.8, dash: kind }), z: 2 });
      }
      this.d.text(label, { size }).at(x0 + 30, cy, "left_center");
    });
  }

  /**
   * Integrate a planar system backward and forward from `start` and draw the orbit.
   *
   * Arrowheads sit at the given fractions of the path length and point along
   * increasing time. Returns the points in time order.
   */
  orbit(f: FnPt, start: Pt, options: OrbitOptions = {}): Pt[] {
    const { tBack = 0.0, tFwd = 10.0, arrows = [0.5], steps = 600, stroke = INK, width = 1.6, head = 6.0 } = options;
    const run = (tEnd: number): Pt[] => {
      if (tEnd === 0) return [];
      const h = tEnd / steps;
      let [x, y] = start;
      const out: Pt[] = [];
      for (let s = 0; s < steps; s++) {
        const k1 = f(x, y);
        const k2 = f(x + h / 2 * k1[0], y + h / 2 * k1[1]);
        const k3 = f(x + h / 2 * k2[0], y + h / 2 * k2[1]);
        const k4 = f(x + h * k3[0], y + h * k3[1]);
        x += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
        y += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
        if (!(Number.isFinite(x) && Number.isFinite(y))) break;
        out.push([x, y]);
      }
      return out;
    };

    const back = run(-Math.abs(tBack));
    const pts: Pt[] = [...back.reverse(), start, ...run(Math.abs(tFwd))];
    this.polyline(pts, { stroke, width });
    // Cumulative pixel arc length for placing the arrowheads.
    const px = pts.map((p) => this.px(p[0], p[1]));
    const cum = [0.0];
    for (let i = 1; i < px.length; i++) {
      const a = px[i - 1]!;
      const b = px[i]!;
      cum.push(cum[cum.length - 1]! + pyHypot(b[0] - a[0], b[1] - a[1]));
    }
    const total = cum[cum.length - 1]!;
    const parts: string[] = [];
    for (const frac of arrows) {
      if (total <= 0 || !(0 < frac && frac < 1)) continue;
      const target = frac * total;
      let i = cum.length - 1;
      for (let k = 1; k < cum.length; k++) {
        if (cum[k]! >= target) {
          i = k;
          break;
        }
      }
      if (!this.inside(pts[i]!)) continue;
      const a = px[Math.max(i - 1, 0)]!;
      const b = px[i]!;
      const n = pyHypot(b[0] - a[0], b[1] - a[1]);
      if (n < 1e-12) continue;
      const ux = (b[0] - a[0]) / n;
      const uy = (b[1] - a[1]) / n;
      const nx = -uy;
      const ny = ux;
      const [hx, hy] = b;
      parts.push(
        `M ${f2(hx)} ${f2(hy)} ` +
          `L ${f2(hx - ux * head + nx * head * 0.45)} ${f2(hy - uy * head + ny * head * 0.45)} ` +
          `L ${f2(hx - ux * head * 0.6)} ${f2(hy - uy * head * 0.6)} ` +
          `L ${f2(hx - ux * head - nx * head * 0.45)} ${f2(hy - uy * head - ny * head * 0.45)} Z`,
      );
    }
    if (parts.length) {
      this.d.path(parts.join(" "), { style: new Style({ fill: stroke, stroke, strokeWidth: 0.6 }), z: 2 });
    }
    return pts;
  }
}

/** Python `str` of a range endpoint in an error message (floats print with `.0`). */
function pyNum(v: number): string {
  return Number.isInteger(v) ? String(v) : pyRepr(v);
}
