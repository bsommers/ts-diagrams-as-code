/**
 * Geometry primitives: points, sizes, rectangles, Bezier curves, routed paths,
 * and CSS length units. Port of `diagrams_as_code/geometry.py`.
 *
 * All coordinates are canvas px (y grows downward). Numbers are JavaScript
 * doubles, so the Python `int`/`float` distinction is lost: every coordinate
 * is treated as a float (see the hazards noted on {@link UnitBasis} and
 * {@link RoutedPath.svgD}).
 */
import { TypeError_, ValueError } from "./errors.js";
import { pyHypot, pyPow } from "./py/math.js";
import { pyInt, pyRepr, pySum } from "./py/format.js";

/** Python `ZeroDivisionError`. */
export class ZeroDivisionError extends Error {
  override name = "ZeroDivisionError";
}

/** Python `IndexError`. */
export class IndexError extends Error {
  override name = "IndexError";
}

// ---------------------------------------------------------------------------
// Python helpers (private unless noted)
// ---------------------------------------------------------------------------

/** Python `min(a, b, ...)`: keeps the first of equal values (so `min(0.0, -0.0)` is `0.0`). */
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

/** Python `bisect.bisect_right(a, x)` for a sorted list of numbers. */
function bisectRight(a: readonly number[], x: number): number {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (x < a[mid]!) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** Python `repr(str)`. */
export function pyStrRepr(s: string): string {
  const quote = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = quote;
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (ch === "\\") out += "\\\\";
    else if (ch === quote) out += "\\" + quote;
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (c < 0x20 || c === 0x7f) out += "\\x" + c.toString(16).padStart(2, "0");
    else out += ch;
  }
  return out + quote;
}

const DIGITS = "\\d+(?:_\\d+)*";
const FLOAT_RE = new RegExp(
  `^[+-]?(?:(?:${DIGITS}(?:\\.(?:${DIGITS})?)?|\\.${DIGITS})(?:[eE][+-]?${DIGITS})?)$`,
);

/**
 * Python `float(text)` for a string: surrounding whitespace is ignored,
 * underscores between digits are allowed, `inf`/`infinity`/`nan` are accepted.
 * Raises `ValueError` with CPython's message otherwise.
 */
export function pyFloat(text: string): number {
  const t = text.trim();
  const lower = t.toLowerCase();
  const m = /^([+-]?)(inf|infinity|nan)$/.exec(lower);
  if (m) {
    if (m[2] === "nan") return NaN;
    return m[1] === "-" ? -Infinity : Infinity;
  }
  if (!FLOAT_RE.test(t)) {
    throw new ValueError(`could not convert string to float: ${pyStrRepr(text)}`);
  }
  return Number(t.replace(/_/g, ""));
}

/** Python `type(x).__name__` for the values geometry can meet. */
function pyTypeName(x: unknown): string {
  if (x === null || x === undefined) return "NoneType";
  if (typeof x === "string") return "str";
  if (typeof x === "boolean") return "bool";
  if (typeof x === "number") return "float";
  if (Array.isArray(x)) return "list";
  return "dict";
}

// ---------------------------------------------------------------------------
// Point, Size, Anchor, Rect
// ---------------------------------------------------------------------------

/** An (x, y) position in canvas px; supports add/sub with other points. */
export class Point {
  constructor(
    readonly x: number,
    readonly y: number,
  ) {
    Object.freeze(this);
  }

  /** `self + other`. */
  add(other: Point): Point {
    if (!(other instanceof Point)) throw new TypeError_("unsupported operand type(s) for +");
    return new Point(this.x + other.x, this.y + other.y);
  }

  /** `self - other`. */
  sub(other: Point): Point {
    if (!(other instanceof Point)) throw new TypeError_("unsupported operand type(s) for -");
    return new Point(this.x - other.x, this.y - other.y);
  }

  /** `self * scalar`. */
  mul(scalar: number): Point {
    if (typeof scalar !== "number") throw new TypeError_("unsupported operand type(s) for *");
    return new Point(this.x * scalar, this.y * scalar);
  }

  /** `scalar * self`. */
  rmul(scalar: number): Point {
    return this.mul(scalar);
  }

  /** `self / scalar`; raises `ZeroDivisionError` for 0 like Python. */
  div(scalar: number): Point {
    if (typeof scalar !== "number") throw new TypeError_("unsupported operand type(s) for /");
    if (scalar === 0) throw new ZeroDivisionError("float division by zero");
    return new Point(this.x / scalar, this.y / scalar);
  }

  /** Euclidean distance to `other` in px. */
  distanceTo(other: Point): number {
    return pyHypot(this.x - other.x, this.y - other.y);
  }

  /** Dataclass equality. */
  equals(other: unknown): boolean {
    return other instanceof Point && this.x === other.x && this.y === other.y;
  }
}

/** A width and height in px. */
export class Size {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    Object.freeze(this);
  }

  /** Dataclass equality. */
  equals(other: unknown): boolean {
    return other instanceof Size && this.width === other.width && this.height === other.height;
  }
}

/** Named anchor positions on a rectangle (corners, edge midpoints and centre). */
export const Anchor = {
  TOP_LEFT: "top_left",
  TOP_CENTER: "top_center",
  TOP_RIGHT: "top_right",
  LEFT_CENTER: "left_center",
  CENTER: "center",
  RIGHT_CENTER: "right_center",
  BOTTOM_LEFT: "bottom_left",
  BOTTOM_CENTER: "bottom_center",
  BOTTOM_RIGHT: "bottom_right",
} as const;
export type Anchor = (typeof Anchor)[keyof typeof Anchor];

/** An axis-aligned rectangle in px: top-left (x, y), width and height (y grows downward). Mutable, like the Python dataclass. */
export class Rect {
  constructor(
    public x: number,
    public y: number,
    public width: number,
    public height: number,
  ) {}

  /** Left edge x. */
  get left(): number {
    return this.x;
  }

  /** Right edge x (x + width). */
  get right(): number {
    return this.x + this.width;
  }

  /** Top edge y. */
  get top(): number {
    return this.y;
  }

  /** Bottom edge y (y + height). */
  get bottom(): number {
    return this.y + this.height;
  }

  /** Centre point of the rectangle. */
  get center(): Point {
    return new Point(this.x + this.width / 2.0, this.y + this.height / 2.0);
  }

  /** Top-left corner point. */
  get topLeft(): Point {
    return new Point(this.left, this.top);
  }

  /** Top-right corner point. */
  get topRight(): Point {
    return new Point(this.right, this.top);
  }

  /** Bottom-left corner point. */
  get bottomLeft(): Point {
    return new Point(this.left, this.bottom);
  }

  /** Bottom-right corner point. */
  get bottomRight(): Point {
    return new Point(this.right, this.bottom);
  }

  /** Return the point on this rectangle named by `anchor`. */
  getAnchor(anchor: Anchor): Point {
    if (anchor === Anchor.TOP_LEFT) return this.topLeft;
    else if (anchor === Anchor.TOP_CENTER) return new Point(this.x + this.width / 2.0, this.top);
    else if (anchor === Anchor.TOP_RIGHT) return this.topRight;
    else if (anchor === Anchor.LEFT_CENTER) return new Point(this.left, this.y + this.height / 2.0);
    else if (anchor === Anchor.CENTER) return this.center;
    else if (anchor === Anchor.RIGHT_CENTER) return new Point(this.right, this.y + this.height / 2.0);
    else if (anchor === Anchor.BOTTOM_LEFT) return this.bottomLeft;
    else if (anchor === Anchor.BOTTOM_CENTER) return new Point(this.x + this.width / 2.0, this.bottom);
    else if (anchor === Anchor.BOTTOM_RIGHT) return this.bottomRight;
    throw new ValueError(`Unknown anchor: ${String(anchor)}`);
  }

  /** Smallest rectangle containing both this one and `other`. */
  union(other: Rect): Rect {
    const minX = pyMin(this.left, other.left);
    const minY = pyMin(this.top, other.top);
    const maxX = pyMax(this.right, other.right);
    const maxY = pyMax(this.bottom, other.bottom);
    return new Rect(minX, minY, maxX - minX, maxY - minY);
  }

  /** Return true when the two rectangles' interiors overlap. */
  intersects(other: Rect): boolean {
    return (
      this.left < other.right && other.left < this.right && this.top < other.bottom && other.top < this.bottom
    );
  }

  /** Grow the rectangle outward by `padding` px: one number, (vertical, horizontal) or four sides (top, right, bottom, left). */
  expand(padding: number | readonly number[]): Rect {
    let top: number;
    let right: number;
    let bottom: number;
    let left: number;
    if (typeof padding === "number" || typeof padding === "boolean") {
      top = right = bottom = left = Number(padding);
    } else if (Array.isArray(padding)) {
      if (padding.length === 2) {
        top = bottom = Number(padding[0]);
        left = right = Number(padding[1]);
      } else if (padding.length === 4) {
        [top, right, bottom, left] = padding.map((v) => Number(v)) as [number, number, number, number];
      } else {
        throw new ValueError("Padding must be 1, 2, or 4 values.");
      }
    } else {
      throw new TypeError_(`Unsupported padding type: ${pyTypeName(padding)}`);
    }
    return new Rect(this.x - left, this.y - top, this.width + left + right, this.height + top + bottom);
  }

  /** Dataclass equality. */
  equals(other: unknown): boolean {
    return (
      other instanceof Rect &&
      this.x === other.x &&
      this.y === other.y &&
      this.width === other.width &&
      this.height === other.height
    );
  }
}

/**
 * Resolves relative coordinates against a reference canvas size.
 *
 * Hazard: Python scales a bare `float` in [0, 1] but not an `int`; JavaScript
 * cannot tell `1` from `1.0`, so every bare number is treated as a float
 * (`toAbsolute(1, 1)` scales). Strings never scale unless they end in `%`.
 */
export class UnitBasis {
  readonly referenceSize: Size;

  constructor(referenceSize?: Size | null, options: { canvasSize?: Size | null } = {}) {
    const canvasSize = options.canvasSize;
    const size = canvasSize !== undefined && canvasSize !== null ? canvasSize : referenceSize;
    if (size === undefined || size === null) {
      throw new ValueError("A Size reference or canvas_size must be provided.");
    }
    this.referenceSize = size;
  }

  /** The reference canvas `Size`. */
  get canvasSize(): Size {
    return this.referenceSize;
  }

  private parseVal(val: number | string, base: number): number {
    if (typeof val === "string" && val.endsWith("%")) {
      return (pyFloat(val.slice(0, -1)) / 100.0) * base;
    }
    const valFloat = typeof val === "string" ? pyFloat(val) : val;
    if (0.0 <= valFloat && valFloat <= 1.0 && typeof val === "number") {
      return valFloat * base;
    }
    return valFloat;
  }

  /** Resolve (u, v) to a px `Point`; '%' strings and floats in [0, 1] scale by the canvas, other numbers are px. */
  toAbsolute(u: number | string, v: number | string): Point {
    const x = this.parseVal(u, this.referenceSize.width);
    const y = this.parseVal(v, this.referenceSize.height);
    return new Point(x, y);
  }
}

// ---------------------------------------------------------------------------
// Bezier curves
// ---------------------------------------------------------------------------

function solveQuadratic(a: number, b: number, c: number): number[] {
  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) < 1e-9) return [];
    return [-c / b];
  }
  const disc = b * b - 4.0 * a * c;
  if (disc < 0.0) return [];
  if (Math.abs(disc) < 1e-9) return [-b / (2.0 * a)];
  const s = Math.sqrt(disc);
  return [(-b - s) / (2.0 * a), (-b + s) / (2.0 * a)];
}

function bboxOfPoints(pts: readonly Point[]): Rect {
  const minX = pyMin(...pts.map((p) => p.x));
  const maxX = pyMax(...pts.map((p) => p.x));
  const minY = pyMin(...pts.map((p) => p.y));
  const maxY = pyMax(...pts.map((p) => p.y));
  return new Rect(minX, minY, maxX - minX, maxY - minY);
}

/** A cubic Bezier curve: end points p0 and p3, control points c1 and c2. */
export class CubicBezier {
  constructor(
    readonly p0: Point,
    readonly c1: Point,
    readonly c2: Point,
    readonly p3: Point,
  ) {
    Object.freeze(this);
  }

  /** Evaluate point on cubic Bezier curve at parameter t in [0.0, 1.0]. */
  pointAt(t: number): Point {
    const it = 1.0 - t;
    const it2 = it * it;
    const t2 = t * t;
    const x =
      it2 * it * this.p0.x + 3.0 * it2 * t * this.c1.x + 3.0 * it * t2 * this.c2.x + t2 * t * this.p3.x;
    const y =
      it2 * it * this.p0.y + 3.0 * it2 * t * this.c1.y + 3.0 * it * t2 * this.c2.y + t2 * t * this.p3.y;
    return new Point(x, y);
  }

  /** Evaluate first derivative velocity vector B'(t). */
  tangentAt(t: number): Point {
    const it = 1.0 - t;
    const cP0 = 3.0 * it * it;
    const cC1 = 6.0 * it * t;
    const cC2 = 3.0 * t * t;
    const vx =
      cP0 * (this.c1.x - this.p0.x) + cC1 * (this.c2.x - this.c1.x) + cC2 * (this.p3.x - this.c2.x);
    const vy =
      cP0 * (this.c1.y - this.p0.y) + cC1 * (this.c2.y - this.c1.y) + cC2 * (this.p3.y - this.c2.y);
    return new Point(vx, vy);
  }

  /** Uniform parameter sampling at t = i / (n - 1) for i in [0, n-1]. */
  sample(n = 16): Point[] {
    if (n < 2) return [this.p0, this.p3];
    const out: Point[] = [];
    for (let i = 0; i < n; i++) out.push(this.pointAt(i / (n - 1)));
    return out;
  }

  /** Compute exact tight axis-aligned bounding box using derivative roots. */
  bbox(): Rect {
    const ax = 3.0 * (-this.p0.x + 3.0 * this.c1.x - 3.0 * this.c2.x + this.p3.x);
    const bx = 6.0 * (this.p0.x - 2.0 * this.c1.x + this.c2.x);
    const cx = 3.0 * (this.c1.x - this.p0.x);

    const ay = 3.0 * (-this.p0.y + 3.0 * this.c1.y - 3.0 * this.c2.y + this.p3.y);
    const by = 6.0 * (this.p0.y - 2.0 * this.c1.y + this.c2.y);
    const cy = 3.0 * (this.c1.y - this.p0.y);

    const candidates = [0.0, 1.0];
    for (const t of solveQuadratic(ax, bx, cx)) if (0.0 < t && t < 1.0) candidates.push(t);
    for (const t of solveQuadratic(ay, by, cy)) if (0.0 < t && t < 1.0) candidates.push(t);

    return bboxOfPoints(candidates.map((t) => this.pointAt(t)));
  }

  /** Compute approximate curve arc length via piecewise chord lengths. */
  arcLength(numSamples = 32): number {
    numSamples = pyMax(1, numSamples);
    const pts = this.sample(numSamples + 1);
    const terms: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) terms.push(pts[i]!.distanceTo(pts[i + 1]!));
    return pySum(terms);
  }

  /** Find the physical midpoint s = L / 2 using chord parameterization. */
  arcLengthMidpoint(numSamples = 32): Point {
    numSamples = pyMax(1, numSamples);
    const pts = this.sample(numSamples + 1);
    const dists = [0.0];
    for (let i = 0; i < pts.length - 1; i++) {
      dists.push(dists[dists.length - 1]! + pts[i]!.distanceTo(pts[i + 1]!));
    }

    const totalLen = dists[dists.length - 1]!;
    if (totalLen < 1e-6) return this.p0;

    const halfLen = totalLen / 2.0;
    let idx = bisectRight(dists, halfLen) - 1;
    idx = pyMax(0, pyMin(idx, numSamples - 1));

    const segmentLen = dists[idx + 1]! - dists[idx]!;
    const alpha = segmentLen > 1e-9 ? (halfLen - dists[idx]!) / segmentLen : 0.0;
    const tMid = (idx + alpha) / numSamples;
    return this.pointAt(tMid);
  }

  /** Bisect cubic Bezier curve into two sub-curves using De Casteljau algorithm. */
  subdivide(t = 0.5): [CubicBezier, CubicBezier] {
    if (!(0.0 <= t && t <= 1.0)) {
      throw new ValueError(`Parameter t must be in [0.0, 1.0], got ${pyRepr(t)}`);
    }
    const it = 1.0 - t;
    // Level 1
    const q0 = new Point(it * this.p0.x + t * this.c1.x, it * this.p0.y + t * this.c1.y);
    const q1 = new Point(it * this.c1.x + t * this.c2.x, it * this.c1.y + t * this.c2.y);
    const q2 = new Point(it * this.c2.x + t * this.p3.x, it * this.c2.y + t * this.p3.y);
    // Level 2
    const r0 = new Point(it * q0.x + t * q1.x, it * q0.y + t * q1.y);
    const r1 = new Point(it * q1.x + t * q2.x, it * q1.y + t * q2.y);
    // Level 3
    const s0 = new Point(it * r0.x + t * r1.x, it * r0.y + t * r1.y);
    return [new CubicBezier(this.p0, q0, r0, s0), new CubicBezier(s0, r1, q2, this.p3)];
  }

  /** Alias for subdivide. */
  split(t = 0.5): [CubicBezier, CubicBezier] {
    return this.subdivide(t);
  }

  /** Two-tier collision test: AABB broadphase filter followed by recursive De Casteljau narrowphase. */
  intersectsRect(rect: Rect, maxDepth = 4): boolean {
    // Tier 1: broadphase filter using tight analytical bounding box
    if (!this.bbox().intersects(rect)) return false;

    // Guard recursion depth to prevent stack exhaustion
    const clampedDepth = pyMax(1, pyMin(pyInt(maxDepth), 8));

    // Tier 2: narrowphase recursive subdivision
    const checkSubcurve = (curve: CubicBezier, depth: number): boolean => {
      const minX = pyMin(curve.p0.x, curve.c1.x, curve.c2.x, curve.p3.x);
      const maxX = pyMax(curve.p0.x, curve.c1.x, curve.c2.x, curve.p3.x);
      const minY = pyMin(curve.p0.y, curve.c1.y, curve.c2.y, curve.p3.y);
      const maxY = pyMax(curve.p0.y, curve.c1.y, curve.c2.y, curve.p3.y);
      if (!(minX < rect.right && maxX > rect.left && minY < rect.bottom && maxY > rect.top)) return false;
      if (depth >= clampedDepth) return true;
      const [left, right] = curve.subdivide(0.5);
      return checkSubcurve(left, depth + 1) || checkSubcurve(right, depth + 1);
    };

    return checkSubcurve(this, 0);
  }

  /** Dataclass equality. */
  equals(other: unknown): boolean {
    return (
      other instanceof CubicBezier &&
      this.p0.equals(other.p0) &&
      this.c1.equals(other.c1) &&
      this.c2.equals(other.c2) &&
      this.p3.equals(other.p3)
    );
  }
}

/** A quadratic Bezier curve: end points p0 and p2, control point p1. */
export class QuadraticBezier {
  constructor(
    readonly p0: Point,
    readonly p1: Point,
    readonly p2: Point,
  ) {
    Object.freeze(this);
  }

  /** Evaluate point on quadratic Bezier curve at parameter t in [0.0, 1.0]. */
  pointAt(t: number): Point {
    const it = 1.0 - t;
    const it2 = it * it;
    const t2 = t * t;
    const twoItT = 2.0 * it * t;
    const x = it2 * this.p0.x + twoItT * this.p1.x + t2 * this.p2.x;
    const y = it2 * this.p0.y + twoItT * this.p1.y + t2 * this.p2.y;
    return new Point(x, y);
  }

  /** Evaluate first derivative velocity vector B'(t). */
  tangentAt(t: number): Point {
    const it = 1.0 - t;
    const vx = 2.0 * it * (this.p1.x - this.p0.x) + 2.0 * t * (this.p2.x - this.p1.x);
    const vy = 2.0 * it * (this.p1.y - this.p0.y) + 2.0 * t * (this.p2.y - this.p1.y);
    return new Point(vx, vy);
  }

  /** Uniform parameter sampling at t = i / (n - 1) for i in [0, n - 1]. */
  sample(n = 16): Point[] {
    if (n < 2) return [this.p0, this.p2];
    const out: Point[] = [];
    for (let i = 0; i < n; i++) out.push(this.pointAt(i / (n - 1)));
    return out;
  }

  /** Compute exact tight axis-aligned bounding box from analytical linear roots of first derivative. */
  bbox(): Rect {
    const candidates = [0.0, 1.0];

    const denomX = this.p0.x - 2.0 * this.p1.x + this.p2.x;
    if (Math.abs(denomX) > 1e-9) {
      const tx = (this.p0.x - this.p1.x) / denomX;
      if (0.0 < tx && tx < 1.0) candidates.push(tx);
    }

    const denomY = this.p0.y - 2.0 * this.p1.y + this.p2.y;
    if (Math.abs(denomY) > 1e-9) {
      const ty = (this.p0.y - this.p1.y) / denomY;
      if (0.0 < ty && ty < 1.0) candidates.push(ty);
    }

    return bboxOfPoints(candidates.map((t) => this.pointAt(t)));
  }

  /** Compute approximate curve arc length via piecewise chord lengths. */
  arcLength(numSamples = 16): number {
    numSamples = pyMax(1, numSamples);
    const pts = this.sample(numSamples + 1);
    const terms: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) terms.push(pts[i]!.distanceTo(pts[i + 1]!));
    return pySum(terms);
  }

  /** Dataclass equality. */
  equals(other: unknown): boolean {
    return (
      other instanceof QuadraticBezier &&
      this.p0.equals(other.p0) &&
      this.p1.equals(other.p1) &&
      this.p2.equals(other.p2)
    );
  }
}

// ---------------------------------------------------------------------------
// Routed paths
// ---------------------------------------------------------------------------

/** How a `RoutedPath`'s points are read: a polyline or a chain of cubic Beziers. */
export const PathKind = {
  POLYLINE: "polyline",
  BEZIER_CHAIN: "bezier_chain",
} as const;
export type PathKind = (typeof PathKind)[keyof typeof PathKind];

/** A routed edge path: points, their kind, and a corner radius (px) for rounding polyline corners. */
export class RoutedPath {
  readonly points: readonly Point[];

  constructor(
    readonly kind: PathKind,
    points: Iterable<Point>,
    readonly cornerRadius: number = 0.0,
  ) {
    this.points = Object.freeze([...points]);
    Object.freeze(this);
  }

  /** Number of points (`len(path)`). */
  get length(): number {
    return this.points.length;
  }

  [Symbol.iterator](): Iterator<Point> {
    return this.points[Symbol.iterator]();
  }

  /** `path[index]`; negative indices count from the end. */
  at(index: number): Point {
    const i = index < 0 ? this.points.length + index : index;
    const p = this.points[i];
    if (p === undefined) throw new IndexError("tuple index out of range");
    return p;
  }

  /** Python `__eq__`: another path (same kind, points and radius) or an array of points. */
  equals(other: unknown): boolean {
    if (other instanceof RoutedPath) {
      return (
        this.kind === other.kind &&
        pointsEqual(this.points, other.points) &&
        this.cornerRadius === other.cornerRadius
      );
    }
    if (Array.isArray(other)) return pointsEqual(this.points, other as Point[]);
    return false;
  }

  /** Segments of the path: point pairs for a polyline, `CubicBezier` curves for a chain (empty if malformed). */
  segments(): Array<[Point, Point] | CubicBezier> {
    const pts = this.points;
    if (this.kind === PathKind.POLYLINE) {
      const out: Array<[Point, Point]> = [];
      for (let i = 0; i < pts.length - 1; i++) out.push([pts[i]!, pts[i + 1]!]);
      return out;
    } else if (this.kind === PathKind.BEZIER_CHAIN) {
      if (pts.length < 4 || (pts.length - 1) % 3 !== 0) return [];
      const curves: CubicBezier[] = [];
      for (let i = 0; i < pts.length - 1; i += 3) {
        curves.push(new CubicBezier(pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!));
      }
      return curves;
    }
    return [];
  }

  /** Bounding box of the path; a zero rectangle if it has no points. */
  bbox(): Rect {
    if (this.points.length === 0) return new Rect(0.0, 0.0, 0.0, 0.0);
    if (this.kind === PathKind.BEZIER_CHAIN) {
      const segs = this.segments().filter((s): s is CubicBezier => s instanceof CubicBezier);
      if (segs.length > 0) {
        const bboxes = segs.map((s) => s.bbox());
        const minX = pyMin(...bboxes.map((b) => b.x));
        const minY = pyMin(...bboxes.map((b) => b.y));
        const maxX = pyMax(...bboxes.map((b) => b.right));
        const maxY = pyMax(...bboxes.map((b) => b.bottom));
        return new Rect(minX, minY, maxX - minX, maxY - minY);
      }
    }
    return bboxOfPoints(this.points);
  }

  /** Return a copy shifted by (dx, dy) px. */
  translate(dx: number, dy: number): RoutedPath {
    const shifted = this.points.map((p) => new Point(p.x + dx, p.y + dy));
    return new RoutedPath(this.kind, shifted, this.cornerRadius);
  }

  /** (x, y) where an edge label should sit; (0, 0) for an empty path. */
  labelAnchor(): [number, number] {
    const pts = this.points;
    if (pts.length === 0) return [0.0, 0.0];
    if (pts.length === 1) return [pts[0]!.x, pts[0]!.y];
    if (this.kind === PathKind.BEZIER_CHAIN) {
      const segs = this.segments().filter((s): s is CubicBezier => s instanceof CubicBezier);
      if (segs.length === 0) return [pts[0]!.x, pts[0]!.y];
      if (segs.length === 1) {
        const mid = segs[0]!.arcLengthMidpoint(32);
        return [mid.x, mid.y];
      }
      let longestCurve: CubicBezier | null = null;
      let maxSegLen = -1.0;
      for (const segCurve of segs) {
        const segLen = segCurve.arcLength(16);
        if (segLen > maxSegLen) {
          maxSegLen = segLen;
          longestCurve = segCurve;
        }
      }
      const mid = longestCurve!.arcLengthMidpoint(32);
      return [mid.x, mid.y];
    }
    if (this.cornerRadius > 0.0 && pts.length > 2) {
      let longestIdx = 0;
      let longestLen = -1.0;
      for (let j = 0; j < pts.length - 1; j++) {
        const segL = pyHypot(pts[j + 1]!.x - pts[j]!.x, pts[j + 1]!.y - pts[j]!.y);
        if (segL > longestLen) {
          longestLen = segL;
          longestIdx = j;
        }
      }
      const lx = (pts[longestIdx]!.x + pts[longestIdx + 1]!.x) / 2.0;
      const ly = (pts[longestIdx]!.y + pts[longestIdx + 1]!.y) / 2.0;
      return [lx, ly];
    }
    const midIdx = Math.floor(pts.length / 2);
    const lx = (pts[midIdx - 1]!.x + pts[midIdx]!.x) / 2.0;
    const ly = (pts[midIdx - 1]!.y + pts[midIdx]!.y) / 2.0;
    return [lx, ly];
  }

  /**
   * The path as an SVG `d` string, with rounded corners when `cornerRadius` > 0; empty if no points.
   *
   * Coordinates are printed with `repr` (the Python code interpolates them raw),
   * so this assumes float coordinates: a Python `int` coordinate would print without `.0`.
   */
  svgD(): string {
    const pts = this.points;
    if (pts.length === 0) return "";
    const r = pyRepr;
    if (this.kind === PathKind.BEZIER_CHAIN) {
      if (pts.length === 4) {
        const [p0, c1, c2, p3] = pts as [Point, Point, Point, Point];
        return `M ${r(p0.x)} ${r(p0.y)} C ${r(c1.x)} ${r(c1.y)}, ${r(c2.x)} ${r(c2.y)}, ${r(p3.x)} ${r(p3.y)}`;
      }
      if (pts.length >= 4 && (pts.length - 1) % 3 === 0) {
        const parts = [`M ${r(pts[0]!.x)} ${r(pts[0]!.y)}`];
        for (let i = 1; i < pts.length; i += 3) {
          parts.push(
            `C ${r(pts[i]!.x)} ${r(pts[i]!.y)}, ` +
              `${r(pts[i + 1]!.x)} ${r(pts[i + 1]!.y)}, ` +
              `${r(pts[i + 2]!.x)} ${r(pts[i + 2]!.y)}`,
          );
        }
        return parts.join(" ");
      }
    }
    if (this.kind === PathKind.POLYLINE && this.cornerRadius > 0.0 && pts.length >= 3) {
      return this.filletedSvgD();
    }
    return (
      `M ${r(pts[0]!.x)} ${r(pts[0]!.y)} ` +
      pts
        .slice(1)
        .map((p) => `L ${r(p.x)} ${r(p.y)}`)
        .join(" ")
    );
  }

  private filletedSvgD(): string {
    const pts = this.points;
    const n = pts.length;
    const cr = this.cornerRadius;
    const r = pyRepr;
    const segLens: number[] = [];
    const segUnits: Point[] = [];
    for (let j = 0; j < n - 1; j++) {
      const vx = pts[j + 1]!.x - pts[j]!.x;
      const vy = pts[j + 1]!.y - pts[j]!.y;
      const l = pyHypot(vx, vy);
      segLens.push(l);
      segUnits.push(l > 1e-6 ? new Point(vx / l, vy / l) : new Point(0.0, 0.0));
    }

    const effectiveRadii: number[] = new Array<number>(n).fill(0.0);
    for (let i = 1; i < n - 1; i++) {
      const lIn = segLens[i - 1]!;
      const lOut = segLens[i]!;
      if (lIn < 1e-6 || lOut < 1e-6) continue;
      const uIn = segUnits[i - 1]!;
      const uOut = segUnits[i]!;
      const dot = uIn.x * uOut.x + uIn.y * uOut.y;
      if (Math.abs(dot) > 1e-6) continue;
      let maxRIn = lIn / 2.0;
      let maxROut = lOut / 2.0;
      if (i === 1) {
        const leadIn = pyMin(10.0, lIn / 2.0);
        maxRIn = pyMin(maxRIn, pyMax(0.0, lIn - leadIn));
      }
      if (i === n - 2) {
        const leadIn = pyMin(10.0, lOut / 2.0);
        maxROut = pyMin(maxROut, pyMax(0.0, lOut - leadIn));
      }
      let rCorner = pyMin(cr, maxRIn, maxROut);
      if (rCorner < 2.0) rCorner = 0.0;
      effectiveRadii[i] = rCorner;
    }

    const parts = [`M ${r(pts[0]!.x)} ${r(pts[0]!.y)}`];
    for (let i = 1; i < n - 1; i++) {
      const pC = pts[i]!;
      const rad = effectiveRadii[i]!;
      if (rad >= 2.0) {
        const uIn = segUnits[i - 1]!;
        const uOut = segUnits[i]!;
        const t1 = new Point(pC.x - uIn.x * rad, pC.y - uIn.y * rad);
        const t2 = new Point(pC.x + uOut.x * rad, pC.y + uOut.y * rad);
        parts.push(`L ${r(t1.x)} ${r(t1.y)} Q ${r(pC.x)} ${r(pC.y)}, ${r(t2.x)} ${r(t2.y)}`);
      } else {
        parts.push(`L ${r(pC.x)} ${r(pC.y)}`);
      }
    }
    const last = pts[n - 1]!;
    parts.push(`L ${r(last.x)} ${r(last.y)}`);
    return parts.join(" ");
  }
}

function pointsEqual(a: readonly Point[], b: readonly Point[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!a[i]!.equals(b[i])) return false;
  return true;
}

/** True if segment a-b passes through the interior of `r` shrunk by `inset`. */
export function segmentEnters(a: Point, b: Point, r: Rect, inset = 1.0): boolean {
  const x0 = r.left + inset;
  const y0 = r.top + inset;
  const x1 = r.right - inset;
  const y1 = r.bottom - inset;
  if (x0 >= x1 || y0 >= y1) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0.0;
  let t1 = 1.0;
  const checks: Array<[number, number]> = [
    [-dx, a.x - x0],
    [dx, x1 - a.x],
    [-dy, a.y - y0],
    [dy, y1 - a.y],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q <= 0) return false;
    } else {
      const t = q / p;
      if (p < 0) t0 = pyMax(t0, t);
      else t1 = pyMin(t1, t);
      if (t0 >= t1) return false;
    }
  }
  return true;
}

/** Polyline approximation of a routed path. */
export function flatten(path: RoutedPath, steps = 16): Point[] {
  const pts = [...path.points];
  if (path.kind !== PathKind.BEZIER_CHAIN || pts.length < 4) return pts;
  const out = [pts[0]!];
  for (let i = 0; i < pts.length - 3; i += 3) {
    const p0 = pts[i]!;
    const p1 = pts[i + 1]!;
    const p2 = pts[i + 2]!;
    const p3 = pts[i + 3]!;
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      out.push(
        new Point(
          pyPow(u, 3) * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + pyPow(t, 3) * p3.x,
          pyPow(u, 3) * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + pyPow(t, 3) * p3.y,
        ),
      );
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------

/** CSS reference pixel: 96 px to the inch. */
export const PX_PER_INCH = 96.0;

/** px per unit, in Python's dict order (suffix matching tries them in this order). */
export const UNIT_PX: ReadonlyMap<string, number> = new Map([
  ["px", 1.0],
  ["pt", PX_PER_INCH / 72.0],
  ["pc", PX_PER_INCH / 6.0],
  ["mm", PX_PER_INCH / 25.4],
  ["cm", PX_PER_INCH / 2.54],
  ["in", PX_PER_INCH],
]);

/**
 * A length in pixels. Numbers are pixels; strings may carry a unit.
 *
 * `toPx(12)` is 12.0, `toPx("12pt")` is 16.0, `toPx("10mm")` is about
 * 37.8. Units: px, pt, pc, mm, cm, in.
 */
export function toPx(value: number | string): number {
  const v: unknown = value;
  if (typeof v === "boolean") {
    throw new TypeError_(`a length must be a number or a string, got ${v ? "True" : "False"}`);
  }
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const text = v.trim().toLowerCase();
    for (const [unit, factor] of UNIT_PX) {
      if (text.endsWith(unit)) {
        return pyFloat(text.slice(0, text.length - unit.length)) * factor;
      }
    }
    return pyFloat(text);
  }
  throw new TypeError_(`a length must be a number or a string, got ${pyTypeName(v)}`);
}

/** Millimetres as pixels. */
export function mm(value: number): number {
  return value * UNIT_PX.get("mm")!;
}

/** Points as pixels. */
export function pt(value: number): number {
  return value * UNIT_PX.get("pt")!;
}
