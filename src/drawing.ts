/**
 * Backend-neutral drawing items.
 *
 * A primitive describes itself as a list of `PathItem` and `TextItem`; a
 * renderer turns those into its own format. Paths are absolute `M`/`L`/`C`/`Z`
 * commands only, so every backend needs just lines and cubic curves.
 */
import { KeyError, ValueError } from "./errors.js";
import { CubicBezier, Point, Rect, ZeroDivisionError, pyFloat, pyStrRepr } from "./geometry.js";
import { pyRepr } from "./py/format.js";
import { pyAtan2, pyCos, pyHypot, pyRadians, pySin, pyTan } from "./py/math.js";
import { SANS_STACK, TextBlock } from "./text/index.js";
import { codePoints, isSpace } from "./text/pystr.js";

/** Python `min(a, b, ...)`: keeps the first of equal values. */
function pyMin(...xs: number[]): number {
  let r = xs[0]!;
  for (let i = 1; i < xs.length; i++) if (xs[i]! < r) r = xs[i]!;
  return r;
}

/** Python `max(a, b, ...)`: keeps the first of equal values. */
function pyMax(...xs: number[]): number {
  let r = xs[0]!;
  for (let i = 1; i < xs.length; i++) if (xs[i]! > r) r = xs[i]!;
  return r;
}

/** `("M", x, y) | ("L", x, y) | ("C", x1, y1, x2, y2, x, y) | ("Z",)`. */
export type Command = readonly [string, ...number[]];

/** Control-point distance that makes a cubic follow a quarter circle. */
export const KAPPA = 0.5522847498;

type XY = readonly [number, number];

export interface PathItemInit {
  fill?: string | null;
  stroke?: string | null;
  strokeWidth?: number;
  dash?: string;
  opacity?: number | null;
  fillOpacity?: number | null;
  linejoin?: string;
  linecap?: string;
  /** Python printed `stroke_width` as an int (`2`, not `2.0`). Default false. */
  strokeWidthIsInt?: boolean;
}

/** A filled and/or stroked path. */
export class PathItem {
  readonly fill: string | null;
  readonly stroke: string | null;
  readonly strokeWidth: number;
  readonly dash: string;
  readonly opacity: number | null;
  readonly fillOpacity: number | null;
  readonly linejoin: string;
  readonly linecap: string;
  readonly strokeWidthIsInt: boolean;

  constructor(
    readonly commands: readonly Command[],
    init: PathItemInit = {},
  ) {
    this.fill = init.fill ?? null;
    this.stroke = init.stroke ?? null;
    this.strokeWidth = init.strokeWidth ?? 1.0;
    this.dash = init.dash ?? "";
    this.opacity = init.opacity ?? null;
    this.fillOpacity = init.fillOpacity ?? null;
    this.linejoin = init.linejoin ?? "";
    this.linecap = init.linecap ?? "";
    this.strokeWidthIsInt = init.strokeWidthIsInt ?? false;
  }

  /** Bounding box of the path's commands, in canvas px. */
  bbox(): Rect {
    return commandsBbox(this.commands);
  }

  /** Return this path as an SVG `<path>` element string; `indent` prefixes the line. */
  toSvg(indent = ""): string {
    const attrs = [`d="${svgD(this.commands)}"`, `fill="${this.fill || "none"}"`];
    if (this.fill && this.fillOpacity !== null && this.fillOpacity < 1.0) {
      attrs.push(`fill-opacity="${pyRepr(this.fillOpacity)}"`);
    }
    if (this.stroke && this.strokeWidth > 0.0) {
      const sw = this.strokeWidthIsInt ? String(this.strokeWidth) : pyRepr(this.strokeWidth);
      attrs.push(`stroke="${this.stroke}" stroke-width="${sw}"`);
      if (this.dash) attrs.push(`stroke-dasharray="${this.dash}"`);
      if (this.linejoin) attrs.push(`stroke-linejoin="${this.linejoin}"`);
      if (this.linecap) attrs.push(`stroke-linecap="${this.linecap}"`);
    }
    if (this.opacity !== null && this.opacity < 1.0) attrs.push(`opacity="${pyRepr(this.opacity)}"`);
    return `${indent}<path ${attrs.join(" ")} />`;
  }
}

export interface TextItemInit {
  /** start | middle | end */
  anchor?: string;
  /** top | middle | bottom */
  valign?: string;
  fill?: string;
  fontFamily?: string;
  /** Pin every run's width to the layout, for fonts the metrics do not describe. */
  precise?: boolean;
}

/** A laid-out block of text at a position. */
export class TextItem {
  readonly anchor: string;
  readonly valign: string;
  readonly fill: string;
  readonly fontFamily: string;
  readonly precise: boolean;

  constructor(
    readonly block: TextBlock,
    readonly x: number,
    readonly y: number,
    init: TextItemInit = {},
  ) {
    this.anchor = init.anchor ?? "middle";
    this.valign = init.valign ?? "middle";
    this.fill = init.fill ?? "#000000";
    this.fontFamily = init.fontFamily ?? SANS_STACK;
    this.precise = init.precise ?? false;
  }

  /** Bounding box of the text block, given its anchor (start/middle/end) and valign (top/middle/bottom). */
  bbox(): Rect {
    const ax: Record<string, number> = { start: 0.0, middle: 0.5, end: 1.0 };
    const vy: Record<string, number> = { top: 0.0, middle: 0.5, bottom: 1.0 };
    if (!(this.anchor in ax)) throw new KeyError(this.anchor);
    if (!(this.valign in vy)) throw new KeyError(this.valign);
    const left = this.x - ax[this.anchor]! * this.block.width;
    const top = this.y - vy[this.valign]! * this.block.height;
    return new Rect(left, top, this.block.width, this.block.height);
  }

  /** Return the text block as SVG text/outline elements positioned at (x, y). */
  toSvg(indent = ""): string {
    return this.block.toSvg(this.x, this.y, {
      anchor: this.anchor,
      valign: this.valign,
      fill: this.fill,
      fontFamily: this.fontFamily,
      precise: this.precise,
      indent,
    });
  }
}

export type DrawItem = PathItem | TextItem;

/** Render each draw item to an SVG string, in order. */
export function itemsSvg(items: readonly DrawItem[], indent = ""): string[] {
  return items.map((item) => item.toSvg(indent));
}

/** Union of the items' bounding boxes, or null if `items` is empty. */
export function itemsBbox(items: readonly DrawItem[]): Rect | null {
  const boxes = items.map((item) => item.bbox());
  if (boxes.length === 0) return null;
  let out = boxes[0]!;
  for (const b of boxes.slice(1)) out = out.union(b);
  return out;
}

// --------------------------------------------------------------------------- paths

/** Join path commands into an SVG `d` attribute string. */
export function svgD(commands: readonly Command[]): string {
  return commands
    .map((c) => (c.length === 1 ? (c[0] as string) : `${c[0] as string} ` + c.slice(1).map((v) => pyRepr(v as number)).join(" ")))
    .join(" ");
}

function xy(p: Point | readonly number[]): XY {
  if (p instanceof Point) return [p.x, p.y];
  return [p[0]!, p[1]!];
}

/** Path commands for a polyline through `points` (M then L); `closed` appends Z. Empty input gives (). */
export function polyline(points: ReadonlyArray<Point | readonly number[]>, closed = false): Command[] {
  const pts = points.map(xy);
  if (pts.length === 0) return [];
  const out: Command[] = [["M", pts[0]![0], pts[0]![1]]];
  for (const p of pts.slice(1)) out.push(["L", p[0], p[1]]);
  if (closed) out.push(["Z"]);
  return out;
}

/** Closed path commands for the rectangle with top-left (x, y), width w and height h. */
export function rect(x: number, y: number, w: number, h: number): Command[] {
  return polyline(
    [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    true,
  );
}

/** Closed Bezier path commands for an ellipse at (cx, cy) with radii rx and ry (ry defaults to rx). */
export function ellipse(cx: number, cy: number, rx: number, ry: number | null = null): Command[] {
  ry = ry === null ? rx : ry;
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  return [
    ["M", cx + rx, cy],
    ["C", cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry],
    ["C", cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy],
    ["C", cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry],
    ["C", cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy],
    ["Z"],
  ];
}

/** Shift every coordinate of `commands` by (dx, dy). */
export function translate(commands: readonly Command[], dx: number, dy: number): Command[] {
  return transform(commands, 1.0, 1.0, dx, dy);
}

/** Scale then translate every coordinate. */
export function transform(commands: readonly Command[], sx: number, sy: number, dx: number, dy: number): Command[] {
  const out: Command[] = [];
  for (const c of commands) {
    const vals = c.slice(1) as number[];
    out.push([c[0], ...vals.map((v, i) => v * (i % 2 === 0 ? sx : sy) + (i % 2 === 0 ? dx : dy))] as Command);
  }
  return out;
}

/** Parallel chords of `polygon` at `angle` degrees, `gap` pixels apart (even-odd). */
export function hatchSegments(
  polygon: ReadonlyArray<readonly [number, number]>,
  angle = 45.0,
  gap = 6.0,
): Array<[[number, number], [number, number]]> {
  const pts = polygon.map(([x, y]) => [x, y] as [number, number]);
  if (pts.length < 3 || gap <= 0) return [];
  const th = pyRadians(angle);
  const ux = pyCos(th);
  const uy = -pySin(th); // along the lines (screen y points down)
  const nx = -uy;
  const ny = ux; // across the lines
  const along = pts.map(([x, y]) => [x * ux + y * uy, x * nx + y * ny] as [number, number]);
  const lo = pyMin(...along.map((a) => a[1]));
  const hi = pyMax(...along.map((a) => a[1]));
  const out: Array<[[number, number], [number, number]]> = [];
  let k = Math.floor(lo / gap) + 1;
  while (k * gap < hi) {
    const c = k * gap;
    const xs: number[] = [];
    for (let i = 0; i < along.length; i++) {
      const [s0, t0] = along[i]!;
      const [s1, t1] = along[(i + 1) % along.length]!;
      if ((t0 <= c && c < t1) || (t1 <= c && c < t0)) {
        if (t1 - t0 === 0) throw new ZeroDivisionError("float division by zero");
        xs.push(s0 + ((c - t0) * (s1 - s0)) / (t1 - t0));
      }
    }
    xs.sort((p, q) => p - q);
    for (let j = 0; j + 1 < xs.length; j += 2) {
      const a = xs[j]!;
      const b = xs[j + 1]!;
      if (b - a > 0.5) {
        out.push([
          [a * ux + c * nx, a * uy + c * ny],
          [b * ux + c * nx, b * uy + c * ny],
        ]);
      }
    }
    k += 1;
  }
  return out;
}

/** Bounding box of path commands, including Bezier extents, as a `Rect`. */
export function commandsBbox(commands: readonly Command[]): Rect {
  const xs: number[] = [];
  const ys: number[] = [];
  let cur: XY = [0.0, 0.0];
  let start: XY = [0.0, 0.0];
  for (const c of commands) {
    if (c[0] === "M") {
      cur = start = [c[1]!, c[2]!];
    } else if (c[0] === "L") {
      cur = [c[1]!, c[2]!];
    } else if (c[0] === "C") {
      const b = new CubicBezier(
        new Point(cur[0], cur[1]),
        new Point(c[1]!, c[2]!),
        new Point(c[3]!, c[4]!),
        new Point(c[5]!, c[6]!),
      ).bbox();
      xs.push(b.left, b.right);
      ys.push(b.top, b.bottom);
      cur = [c[5]!, c[6]!];
    } else if (c[0] === "Z") {
      cur = start;
    }
    xs.push(cur[0]);
    ys.push(cur[1]);
  }
  if (xs.length === 0) return new Rect(0.0, 0.0, 0.0, 0.0);
  const x0 = pyMin(...xs);
  const y0 = pyMin(...ys);
  return new Rect(x0, y0, pyMax(...xs) - x0, pyMax(...ys) - y0);
}

const TOKEN_SRC = "[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?";
const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** Python `str.isalpha` for a token produced by the path tokenizer (a command letter or a number). */
function tokenIsAlpha(t: string): boolean {
  return /^[A-Za-z]+$/.test(t);
}

/** Python `str.strip()` with no argument. */
function pyStripWs(s: string): string {
  const cps = codePoints(s);
  let lo = 0;
  let hi = cps.length;
  while (lo < hi && isSpace(cps[lo]!)) lo++;
  while (hi > lo && isSpace(cps[hi - 1]!)) hi--;
  return cps.slice(lo, hi).join("");
}

/**
 * SVG path data as absolute `M`/`L`/`C`/`Z` commands.
 *
 * Every SVG path command is accepted. Relative forms are made absolute;
 * `H`/`V` become lines; quadratic curves and elliptical arcs become cubics.
 */
export function parsePath(d: string): Command[] {
  const tokens = d.match(new RegExp(TOKEN_SRC, "g")) ?? [];
  const leftover = pyStripWs(d.replace(new RegExp(TOKEN_SRC, "g"), "").split(",").join(""));
  if (leftover) throw new ValueError(`unexpected text in path data: ${pyStrRepr(leftover.slice(0, 20))}`);
  const out: Command[] = [];
  let cur: XY = [0.0, 0.0];
  let start: XY = [0.0, 0.0];
  let lastCtrl: XY | null = null;
  let lastCmd = "";
  let i = 0;
  let cmd = "";
  while (i < tokens.length) {
    if (tokenIsAlpha(tokens[i]!)) {
      cmd = tokens[i]!;
      i += 1;
    } else if (!cmd) {
      throw new ValueError("path data must start with a command");
    } else if (cmd === "M" || cmd === "m") {
      // Coordinates after the first pair of a moveto are linetos.
      cmd = cmd === "M" ? "L" : "l";
    }
    const upper = cmd.toUpperCase();
    const n = ARGS[upper]!;
    if (i + n > tokens.length || tokens.slice(i, i + n).some(tokenIsAlpha)) {
      throw new ValueError(`path command ${pyStrRepr(cmd)} needs ${n} numbers`);
    }
    let a = tokens.slice(i, i + n).map(pyFloat);
    i += n;
    const rel = cmd !== cmd.toUpperCase();
    const ox = rel ? cur[0] : 0.0;
    const oy = rel ? cur[1] : 0.0;
    let ctrl: XY | null = null;
    if (upper === "M") {
      cur = start = [a[0]! + ox, a[1]! + oy];
      out.push(["M", cur[0], cur[1]]);
    } else if (upper === "L") {
      cur = [a[0]! + ox, a[1]! + oy];
      out.push(["L", cur[0], cur[1]]);
    } else if (upper === "H") {
      cur = [a[0]! + ox, cur[1]];
      out.push(["L", cur[0], cur[1]]);
    } else if (upper === "V") {
      cur = [cur[0], a[0]! + oy];
      out.push(["L", cur[0], cur[1]]);
    } else if (upper === "C" || upper === "S") {
      let c1: XY;
      if (upper === "C") {
        c1 = [a[0]! + ox, a[1]! + oy];
        a = a.slice(2);
      } else {
        c1 = lastCmd === "" || lastCmd === "C" || lastCmd === "S" ? reflect(lastCtrl, cur) : cur;
      }
      const c2: XY = [a[0]! + ox, a[1]! + oy];
      const end: XY = [a[2]! + ox, a[3]! + oy];
      out.push(["C", c1[0], c1[1], c2[0], c2[1], end[0], end[1]]);
      ctrl = c2;
      cur = end;
    } else if (upper === "Q" || upper === "T") {
      let q: XY;
      if (upper === "Q") {
        q = [a[0]! + ox, a[1]! + oy];
        a = a.slice(2);
      } else {
        q = lastCmd === "" || lastCmd === "Q" || lastCmd === "T" ? reflect(lastCtrl, cur) : cur;
      }
      const end: XY = [a[0]! + ox, a[1]! + oy];
      const c1: XY = [cur[0] + (2.0 / 3.0) * (q[0] - cur[0]), cur[1] + (2.0 / 3.0) * (q[1] - cur[1])];
      const c2: XY = [end[0] + (2.0 / 3.0) * (q[0] - end[0]), end[1] + (2.0 / 3.0) * (q[1] - end[1])];
      out.push(["C", c1[0], c1[1], c2[0], c2[1], end[0], end[1]]);
      ctrl = q;
      cur = end;
    } else if (upper === "A") {
      const end: XY = [a[5]! + ox, a[6]! + oy];
      out.push(...arcToCubics(cur, a[0]!, a[1]!, a[2]!, a[3]! !== 0, a[4]! !== 0, end));
      cur = end;
    } else {
      // Z
      out.push(["Z"]);
      cur = start;
    }
    lastCtrl = ctrl;
    lastCmd = upper;
  }
  return out;
}

function reflect(ctrl: XY | null, about: XY): XY {
  if (ctrl === null) return about;
  return [2.0 * about[0] - ctrl[0], 2.0 * about[1] - ctrl[1]];
}

/** An SVG elliptical arc from `p0` to `p1` as cubic curves (SVG 1.1, F.6.5). */
export function arcToCubics(
  p0: XY,
  rx: number,
  ry: number,
  rotation: number,
  large: boolean,
  sweep: boolean,
  p1: XY,
): Command[] {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (p0[0] === p1[0] && p0[1] === p1[1]) return [];
  if (rx === 0.0 || ry === 0.0) return [["L", p1[0], p1[1]]];
  const phi = pyRadians(rotation);
  const cosP = pyCos(phi);
  const sinP = pySin(phi);
  const dx = (p0[0] - p1[0]) / 2.0;
  const dy = (p0[1] - p1[1]) / 2.0;
  const x1 = cosP * dx + sinP * dy;
  const y1 = -sinP * dx + cosP * dy;
  const lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lam > 1.0) {
    rx = rx * Math.sqrt(lam);
    ry = ry * Math.sqrt(lam);
  }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  if (den === 0) throw new ZeroDivisionError("float division by zero");
  const coef = Math.sqrt(pyMax(0.0, num / den)) * (large === sweep ? -1.0 : 1.0);
  const cxp = (coef * rx * y1) / ry;
  const cyp = (-coef * ry * x1) / rx;
  const cx = cosP * cxp - sinP * cyp + (p0[0] + p1[0]) / 2.0;
  const cy = sinP * cxp + cosP * cyp + (p0[1] + p1[1]) / 2.0;
  const theta = pyAtan2((y1 - cyp) / ry, (x1 - cxp) / rx);
  let delta = pyAtan2((-y1 - cyp) / ry, (-x1 - cxp) / rx) - theta;
  if (sweep && delta < 0.0) delta += 2.0 * Math.PI;
  else if (!sweep && delta > 0.0) delta -= 2.0 * Math.PI;
  const pieces = pyMax(1, Math.ceil(Math.abs(delta) / (Math.PI / 2.0) - 1e-9));
  const step = delta / pieces;
  const k = (4.0 / 3.0) * pyTan(step / 4.0);

  const at = (angle: number): [number, number, number, number] => {
    const ca = pyCos(angle);
    const sa = pySin(angle);
    const x = rx * ca;
    const y = ry * sa;
    const tx = -rx * sa;
    const ty = ry * ca;
    return [cosP * x - sinP * y + cx, sinP * x + cosP * y + cy, cosP * tx - sinP * ty, sinP * tx + cosP * ty];
  };

  const out: Command[] = [];
  for (let n = 0; n < pieces; n++) {
    const [ax, ay, atx, aty] = at(theta + n * step);
    const [bx, by, btx, bty] = at(theta + (n + 1) * step);
    const end: XY = n === pieces - 1 ? p1 : [bx, by];
    out.push(["C", ax + k * atx, ay + k * aty, bx - k * btx, by - k * bty, end[0], end[1]]);
  }
  return out;
}

// --------------------------------------------------------------------------- arrowheads

export const ARROW_STYLES = ["triangle", "stealth", "open", "diamond", "circle", "bar", "none"] as const;

/** Length of an arrowhead on a line of `strokeWidth`. */
export function arrowLength(strokeWidth: number, size = 1.0): number {
  return 6.0 * pyMax(strokeWidth, 1.5) * size;
}

/** How far the line stops short of the tip so it does not show through the head. */
export function arrowTrim(style: string, length: number): number {
  const m: Record<string, number> = { triangle: 0.8, stealth: 0.55, diamond: 1.0, circle: 0.7 };
  return (Object.prototype.hasOwnProperty.call(m, style) ? m[style]! : 0.0) * length;
}

/** An arrowhead whose point is at `tip`, pointing along `direction`. */
export function arrowhead(
  tip: Point,
  direction: Point,
  style: string,
  length: number,
  color: string,
  strokeWidth: number,
): PathItem[] {
  if (style === "none") return [];
  if (!(ARROW_STYLES as readonly string[]).includes(style)) {
    const tup = "(" + ARROW_STYLES.map((s) => pyStrRepr(s)).join(", ") + ")";
    throw new ValueError(`arrowhead must be one of ${tup}, got ${pyStrRepr(style)}`);
  }
  const norm = pyHypot(direction.x, direction.y) || 1.0;
  const ux = direction.x / norm;
  const uy = direction.y / norm;
  const half = 0.4 * length;

  const at = (back: number, side: number): [number, number] => [tip.x - ux * back - uy * side, tip.y - uy * back + ux * side];

  if (style === "triangle") {
    return [new PathItem(polyline([at(0, 0), at(length, half), at(length, -half)], true), { fill: color })];
  }
  if (style === "stealth") {
    const pts = [at(0, 0), at(length, half), at(0.65 * length, 0), at(length, -half)];
    return [new PathItem(polyline(pts, true), { fill: color })];
  }
  if (style === "diamond") {
    const pts = [at(0, 0), at(length / 2.0, half * 0.75), at(length, 0), at(length / 2.0, -half * 0.75)];
    return [new PathItem(polyline(pts, true), { fill: color })];
  }
  if (style === "circle") {
    const r = 0.35 * length;
    const [cx, cy] = at(r, 0);
    return [new PathItem(ellipse(cx, cy, r), { fill: color })];
  }
  if (style === "bar") {
    return [new PathItem(polyline([at(0, half), at(0, -half)]), { stroke: color, strokeWidth })];
  }
  return [
    // open
    new PathItem(polyline([at(length, half), at(0, 0), at(length, -half)]), {
      stroke: color,
      strokeWidth,
      linejoin: "miter",
      linecap: "round",
    }),
  ];
}
