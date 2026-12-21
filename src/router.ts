/**
 * Edge routing: orthogonal (Manhattan) routes with obstacle detours, cubic Bezier
 * routes with collision-aware deflection, corner fillets and clearance.
 *
 * Port of `router.py`. Every loop order, tie-break and arithmetic expression is
 * kept as in Python so the output is bit-identical. `route(edge, scene, style,
 * obstacles, clearance)` keeps Python's positional signature; the legacy call
 * shapes (scene and style in either order, a bare numeric clearance, an
 * iterable of obstacles in place of the scene) are sorted out by
 * {@link normalizeRouteArgs}. An obstacle iterable is read into an array once
 * (Python would exhaust a generator on its first pass).
 *
 * The layout pipeline calls `RoutingScene.build`, `EdgeRouter.resolvePorts`,
 * `EdgeRouter.route` and {@link pathCollides}.
 */
import { Edge, EdgeStyle, Port, Routing } from "./connections.js";
import { Element } from "./elements.js";
import { TypeError_, ValueError } from "./errors.js";
import { CubicBezier, PathKind, Point, Rect, RoutedPath, pyStrRepr } from "./geometry.js";
import type { Group } from "./groups.js";
import { pySum } from "./py/format.js";
import { pyHypot } from "./py/math.js";

/** Python `min(a, b, ...)`: the first of equal values wins. */
function pyMin(...xs: number[]): number {
  let r = xs[0]!;
  for (let i = 1; i < xs.length; i++) if (xs[i]! < r) r = xs[i]!;
  return r;
}

/** Python `max(a, b, ...)`: the first of equal values wins. */
function pyMax(...xs: number[]): number {
  let r = xs[0]!;
  for (let i = 1; i < xs.length; i++) if (xs[i]! > r) r = xs[i]!;
  return r;
}

/** Python truthiness of an optional obstacle iterable (an empty list is falsy). */
function truthyIterable(x: unknown): boolean {
  if (x === null || x === undefined) return false;
  if (Array.isArray(x)) return x.length > 0;
  return true;
}

/** Immutable snapshot of diagram geometry and element hierarchies for routing. */
export class RoutingScene {
  /**
   * @param rects Obstacle rectangle of each element, in insertion order.
   * @param ancestors Groups enclosing each element (used for membership only).
   * @param canvas The drawing area.
   * @param anchorOffsets Per-edge `[source, target]` shifts of the port anchor along its side, in
   *   pixels from the side's midpoint. Lets edges that share a side not overlap.
   */
  constructor(
    readonly rects: ReadonlyMap<Element, Rect>,
    readonly ancestors: ReadonlyMap<Element, ReadonlySet<Group>>,
    readonly canvas: Rect,
    readonly anchorOffsets: ReadonlyMap<unknown, readonly [number, number]> = new Map(),
  ) {
    Object.freeze(this);
  }

  /** Return a copy of this scene carrying per-edge anchor offsets. */
  withAnchorOffsets(offsets: ReadonlyMap<unknown, readonly [number, number]>): RoutingScene {
    return new RoutingScene(this.rects, this.ancestors, this.canvas, new Map(offsets));
  }

  /** Construct a RoutingScene by inspecting element bounds and group hierarchies. */
  static build(elements: Iterable<Element>, canvas: Rect | null = null): RoutingScene {
    const rects = new Map<Element, Rect>();
    const ancestors = new Map<Element, ReadonlySet<Group>>();
    for (const el of elements) {
      if (el.obstacle ?? true) rects.set(el, el.bounds);
      let curr: Element | null = el.parent ?? null;
      const anc = new Set<Group>();
      while (curr !== null && curr !== undefined) {
        anc.add(curr as Group);
        curr = curr.parent ?? null;
      }
      ancestors.set(el, anc);
    }
    return new RoutingScene(rects, ancestors, canvas ?? new Rect(0.0, 0.0, 1200.0, 800.0));
  }

  /** Return obstacle bounding boxes relevant to an edge, excluding endpoints and ancestors. */
  obstaclesFor(edge: Edge, clearance = 0.0): Rect[] {
    const excluded = new Set<unknown>([edge.source, edge.target]);
    const empty: ReadonlySet<Group> = new Set();
    for (const a of this.ancestors.get(edge.source) ?? empty) excluded.add(a);
    for (const a of this.ancestors.get(edge.target) ?? empty) excluded.add(a);

    const result: Rect[] = [];
    const ends = [edge.source, edge.target];
    for (const [el, r] of this.rects) {
      // Shapes nested in an endpoint sit inside it; they cannot be gone around.
      const anc = this.ancestors.get(el) ?? empty;
      if (!excluded.has(el) && !ends.some((e) => anc.has(e as Group))) {
        result.push(clearance > 0.0 ? r.expand(clearance) : r);
      }
    }
    return result;
  }
}

/** Return true if the open line segment between p1 and p2 enters rect's interior. */
export function segmentIntersectsRect(p1: Point, p2: Point, rect: Rect): boolean {
  if (p1.y === p2.y) {
    const y = p1.y;
    if (rect.top < y && y < rect.bottom) {
      const x1 = pyMin(p1.x, p2.x);
      const x2 = pyMax(p1.x, p2.x);
      return x1 < rect.right && x2 > rect.left;
    }
    return false;
  }
  if (p1.x === p2.x) {
    const x = p1.x;
    if (rect.left < x && x < rect.right) {
      const y1 = pyMin(p1.y, p2.y);
      const y2 = pyMax(p1.y, p2.y);
      return y1 < rect.bottom && y2 > rect.top;
    }
    return false;
  }

  // General line segment test (slab method)
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  let tMin = 0.0;
  let tMax = 1.0;
  const slabs: Array<[number, number]> = [
    [-dx, p1.x - rect.left],
    [dx, rect.right - p1.x],
    [-dy, p1.y - rect.top],
    [dy, rect.bottom - p1.y],
  ];
  for (const [p, q] of slabs) {
    if (p === 0) {
      if (q <= 0) return false;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > tMin) tMin = t;
      } else {
        if (t < tMax) tMax = t;
      }
      if (tMin >= tMax) return false;
    }
  }
  return tMin < tMax && tMax > 0.0 && tMin < 1.0;
}

/** Outward unit normal of each port side. */
export const PORT_NORMALS: Readonly<Record<Port, Point>> = {
  east: new Point(1.0, 0.0),
  west: new Point(-1.0, 0.0),
  south: new Point(0.0, 1.0),
  north: new Point(0.0, -1.0),
};

const PORT_ANCHOR: Record<Port, Parameters<Rect["getAnchor"]>[0]> = {
  north: "top_center",
  south: "bottom_center",
  east: "right_center",
  west: "left_center",
};

/** Anchor point of `port` on `bounds`, shifted `offset` px along that side. */
export function portPoint(bounds: Rect, port: Port, offset = 0.0): Point {
  const p = bounds.getAnchor(PORT_ANCHOR[port]);
  if (offset === 0) return p;
  if (port === Port.EAST || port === Port.WEST) {
    const half = pyMax(0.0, bounds.height / 2.0 - 2.0);
    return new Point(p.x, p.y + pyMax(-half, pyMin(half, offset)));
  }
  const half = pyMax(0.0, bounds.width / 2.0 - 2.0);
  return new Point(p.x + pyMax(-half, pyMin(half, offset)), p.y);
}

/** Start and end anchor points of `edge`, honouring the scene's anchor offsets. */
export function edgeEndpoints(
  edge: Edge,
  srcPort: Port,
  tgtPort: Port,
  scene: RoutingScene | null | undefined,
): [Point, Point] {
  let so = 0.0;
  let to = 0.0;
  if (scene !== null && scene !== undefined && scene.anchorOffsets.size > 0) {
    [so, to] = scene.anchorOffsets.get(edge) ?? [0.0, 0.0];
  }
  return [portPoint(edge.source.bounds, srcPort, so), portPoint(edge.target.bounds, tgtPort, to)];
}

/** The side of `bounds` that faces `toward`. */
export function portFacing(bounds: Rect, toward: Point): Port {
  const c = bounds.center;
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (Math.abs(dx) * pyMax(bounds.height, 1e-6) >= Math.abs(dy) * pyMax(bounds.width, 1e-6)) {
    return dx >= 0.0 ? Port.EAST : Port.WEST;
  }
  return dy >= 0.0 ? Port.SOUTH : Port.NORTH;
}

/** Control points of a cubic chain passing smoothly through `points` (Catmull-Rom). */
export function smoothChain(points: Iterable<Point>): Point[] {
  const pts = [...points];
  if (pts.length < 2) return pts;
  const out: Point[] = [pts[0]!];
  for (let i = 0; i < pts.length - 1; i++) {
    // Python indexes pts[i - 1] with i > 0 only; pts[i + 2] when it exists.
    const before = i > 0 ? pts[i - 1]! : pts[i]!;
    const after = i + 2 < pts.length ? pts[i + 2]! : pts[i + 1]!;
    const a = pts[i]!;
    const b = pts[i + 1]!;
    out.push(new Point(a.x + (b.x - before.x) / 6.0, a.y + (b.y - before.y) / 6.0));
    out.push(new Point(b.x - (after.x - a.x) / 6.0, b.y - (after.y - a.y) / 6.0));
    out.push(b);
  }
  return out;
}

function coerceRouting(r: unknown): Routing {
  if (r === Routing.DIRECT || r === Routing.ORTHOGONAL || r === Routing.CURVE || r === Routing.SPLINE) return r;
  throw new ValueError(`${pyStrRepr(String(r))} is not a valid Routing`);
}

/** The line through `edge.via`: a smooth curve for SPLINE routing, else straight runs. */
export function viaPath(edge: Edge, scene: RoutingScene | null | undefined, style: EdgeStyle): RoutedPath {
  const via = [...(edge.via ?? [])];
  const sp = edge.sourcePort || portFacing(edge.source.bounds, via[0]!);
  const tp = edge.targetPort || portFacing(edge.target.bounds, via[via.length - 1]!);
  const [start, end] = edgeEndpoints(edge, sp, tp, scene);
  const pts = [start, ...via, end];
  if (style.routing === Routing.SPLINE) {
    return new RoutedPath(PathKind.BEZIER_CHAIN, smoothChain(pts));
  }
  return new RoutedPath(PathKind.POLYLINE, pts, style.cornerRadius);
}

/**
 * A three-segment line that turns `edge.trunk` px out from the source port.
 *
 * Edges leaving one port with the same `trunk` run along the same first
 * segment and split at the same place: a fan-out bus. A negative `trunk`
 * measures from the target port instead, for a fan-in.
 */
export function trunkPath(
  edge: Edge,
  srcPort: Port,
  tgtPort: Port,
  scene: RoutingScene | null | undefined,
  style: EdgeStyle,
): RoutedPath {
  const [start, end] = edgeEndpoints(edge, srcPort, tgtPort, scene);
  const distance = Number(edge.trunk || 0.0);
  const [base, normal] = distance >= 0.0 ? [start, PORT_NORMALS[srcPort]] : [end, PORT_NORMALS[tgtPort]];
  const turn = new Point(base.x + normal.x * Math.abs(distance), base.y + normal.y * Math.abs(distance));
  const axisPort = distance >= 0.0 ? srcPort : tgtPort;
  let pts: Point[];
  if (axisPort === Port.NORTH || axisPort === Port.SOUTH) {
    pts = [start, new Point(start.x, turn.y), new Point(end.x, turn.y), end];
  } else {
    pts = [start, new Point(turn.x, start.y), new Point(turn.x, end.y), end];
  }
  const deduped = [pts[0]!];
  for (const p of pts.slice(1)) {
    if (!p.equals(deduped[deduped.length - 1])) deduped.push(p);
  }
  return new RoutedPath(PathKind.POLYLINE, deduped, style.cornerRadius);
}

/** Polyline approximation of `path` for collision checks. */
function flattenPath(path: RoutedPath, steps = 12): Point[] {
  const pts = [...path.points];
  if (path.kind !== PathKind.BEZIER_CHAIN || pts.length < 4) return pts;
  const out: Point[] = [pts[0]!];
  for (let i = 0; i < pts.length - 3; i += 3) {
    const curve = new CubicBezier(pts[i]!, pts[i + 1]!, pts[i + 2]!, pts[i + 3]!);
    for (let k = 1; k <= steps; k++) out.push(curve.pointAt(k / steps));
  }
  return out;
}

/** True if `path` passes through an unrelated element or through the interior of the elements it connects. */
export function pathCollides(edge: Edge, path: RoutedPath, scene: RoutingScene): boolean {
  const pts = flattenPath(path);
  const sb = edge.source.bounds;
  const tb = edge.target.bounds;
  // Elements that overlap an endpoint's box cannot be routed around.
  let rects = scene
    .obstaclesFor(edge, 0.0)
    .filter((r) => !(r.intersects(sb) || r.intersects(tb)))
    .map((r) => r.expand(-1.0));
  if (edge.source === edge.target || !sb.intersects(tb)) {
    rects = [...rects, sb.expand(-1.0), tb.expand(-1.0)];
  }
  rects = rects.filter((r) => r.width > 0.0 && r.height > 0.0);
  // An obstacle that contains an endpoint (an enclosing box) cannot be avoided.
  const ends = [pts[0]!, pts[pts.length - 1]!];
  rects = rects.filter((r) => !ends.some((q) => r.left < q.x && q.x < r.right && r.top < q.y && q.y < r.bottom));
  for (let i = 0; i < pts.length - 1; i++) {
    for (const r of rects) {
      if (segmentIntersectsRect(pts[i]!, pts[i + 1]!, r)) return true;
    }
  }
  return false;
}

/** An external loop leaving the east side and re-entering the top of the same node. */
export function selfLoopPath(edge: Edge, clearance: number, rounded: boolean): RoutedPath {
  const b = edge.source.bounds;
  const reach = pyMax(Number(clearance), 18.0);
  const yOut = b.top + b.height * 0.3;
  const xIn = b.left + b.width * 0.75;
  const pts = [
    new Point(b.right, yOut),
    new Point(b.right + reach, yOut),
    new Point(b.right + reach, b.top - reach),
    new Point(xIn, b.top - reach),
    new Point(xIn, b.top),
  ];
  return new RoutedPath(PathKind.POLYLINE, pts, rounded ? reach * 0.6 : 0.0);
}

type NormalizedArgs = [RoutingScene | null, EdgeStyle | null, unknown[] | null, number | null];

/**
 * Sort the loosely typed `route()` arguments into their proper roles.
 *
 * `scene` and `style` may be passed in either order, `style` may be a bare
 * numeric clearance, and either may be an iterable of obstacle elements (the
 * legacy call shapes). Each role may be supplied only once: giving the same
 * role both positionally and by keyword, or twice positionally, is a
 * `TypeError` rather than a silent overwrite.
 */
export function normalizeRouteArgs(scene: unknown, style: unknown, obstacles: unknown, clearance: unknown): NormalizedArgs {
  let outScene: RoutingScene | null = null;
  let outStyle: EdgeStyle | null = null;
  let outObstacles: unknown[] | null =
    obstacles === null || obstacles === undefined ? null : Array.isArray(obstacles) ? obstacles : [...(obstacles as Iterable<unknown>)];
  let outClearance: number | null = clearance === null || clearance === undefined ? null : Number(clearance);

  for (const arg of [scene, style]) {
    if (arg === null || arg === undefined) continue;
    if (arg instanceof RoutingScene) {
      if (outScene !== null) throw new TypeError_("route() got more than one RoutingScene");
      outScene = arg;
    } else if (arg instanceof EdgeStyle) {
      if (outStyle !== null) throw new TypeError_("route() got more than one EdgeStyle");
      outStyle = arg;
    } else if (typeof arg === "boolean") {
      throw new TypeError_("route() clearance must be a number, not bool");
    } else if (typeof arg === "number") {
      if (outClearance !== null) throw new TypeError_("route() got clearance both positionally and by keyword");
      outClearance = arg;
    } else {
      if (outObstacles !== null) throw new TypeError_("route() got obstacles both positionally and by keyword");
      outObstacles = Array.isArray(arg) ? arg : [...(arg as Iterable<unknown>)];
    }
  }
  return [outScene, outStyle, outObstacles, outClearance];
}

/** `item.bounds` when the item has a `Rect` there. */
function boundsOf(item: unknown): Rect | null {
  if (typeof item === "object" && item !== null && "bounds" in item) {
    const b = (item as { bounds: unknown }).bounds;
    if (b instanceof Rect) return b;
  }
  return null;
}

function hasId(item: unknown): item is { id: unknown } {
  return typeof item === "object" && item !== null && "id" in item;
}

/** Computes cubic Bezier control handles from port normal vectors. */
export class CurveRouter {
  /** Normalize obstacles, filtering out endpoints, matching IDs, and enclosing container groups. */
  normalizeObstacles(edge: Edge, obstacles: Iterable<unknown> | null | undefined, pStart: Point, pEnd: Point): Rect[] {
    if (obstacles === null || obstacles === undefined) return [];
    const norm: Rect[] = [];
    const srcId = edge.source.id;
    const tgtId = edge.target.id;
    const filterIds = new Set<unknown>([srcId, tgtId].filter((i) => i !== null && i !== undefined));
    for (const item of obstacles) {
      if (item === edge.source || item === edge.target) continue;
      if (hasId(item) && filterIds.has(item.id)) continue;
      let r: Rect;
      const b = boundsOf(item);
      if (b !== null) r = b;
      else if (item instanceof Rect) r = item;
      else continue;

      // Skip if start or end point is inside the obstacle (e.g. enclosing group)
      if (
        (r.left <= pStart.x && pStart.x <= r.right && r.top <= pStart.y && pStart.y <= r.bottom) ||
        (r.left <= pEnd.x && pEnd.x <= r.right && r.top <= pEnd.y && pEnd.y <= r.bottom)
      ) {
        continue;
      }
      norm.push(r);
    }
    return norm;
  }

  /** Collect and return obstacles that intersect candidate curve inflated by clearance. */
  detectCollisions(curve: CubicBezier, obstacles: readonly Rect[], clearance: number): Rect[] {
    return obstacles.filter((obs) => curve.intersectsRect(obs.expand(clearance)));
  }

  /** Determine connection ports for source and target elements, auto-resolving reverse flows. */
  resolvePorts(edge: Edge, obstacles: Iterable<unknown> | null | undefined = null): [Port, Port] {
    if (edge.sourcePort && edge.targetPort) return [edge.sourcePort, edge.targetPort];

    const sb = edge.source.bounds;
    const tb = edge.target.bounds;
    const dx = tb.center.x - sb.center.x;
    const dy = tb.center.y - sb.center.y;

    let srcP: Port;
    let tgtP: Port;
    const obs = truthyIterable(obstacles) ? [...(obstacles as Iterable<unknown>)] : null;
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx < 0 && edge.sourcePort === null && edge.targetPort === null) {
        // Reverse-flow horizontal detected! Resolve to outward lateral cardinal ports (D-14).
        const minTop = pyMin(sb.top, tb.top);
        let northConstrained = minTop <= 30.0;
        if (!northConstrained && obs) {
          const xSpanMin = pyMin(sb.left, tb.left);
          const xSpanMax = pyMax(sb.right, tb.right);
          for (const item of obs) {
            const r = item instanceof Rect ? item : boundsOf(item);
            if (!(r instanceof Rect)) continue;
            if (item === edge.source || item === edge.target) continue;
            const filterIds = new Set<unknown>([edge.source.id, edge.target.id].filter((i) => i !== null && i !== undefined));
            if (hasId(item) && filterIds.has(item.id)) continue;
            if (r.right >= xSpanMin && r.left <= xSpanMax) {
              if (r.top < minTop && r.bottom >= minTop - 30.0) {
                northConstrained = true;
                break;
              }
            }
          }
        }
        if (northConstrained) return [Port.SOUTH, Port.SOUTH];
        return [Port.NORTH, Port.NORTH];
      }
      srcP = dx > 0 ? Port.EAST : Port.WEST;
      tgtP = dx > 0 ? Port.WEST : Port.EAST;
    } else {
      if (dy < 0 && edge.sourcePort === null && edge.targetPort === null) {
        // Reverse-flow vertical detected! Resolve to outward lateral cardinal ports (D-14).
        const maxRight = pyMax(sb.right, tb.right);
        let eastConstrained = false;
        if (obs) {
          const ySpanMin = pyMin(sb.top, tb.top);
          const ySpanMax = pyMax(sb.bottom, tb.bottom);
          for (const item of obs) {
            const r = item instanceof Rect ? item : boundsOf(item);
            if (!(r instanceof Rect)) continue;
            if (item === edge.source || item === edge.target) continue;
            const filterIds = new Set<unknown>([edge.source.id, edge.target.id].filter((i) => i !== null && i !== undefined));
            if (hasId(item) && filterIds.has(item.id)) continue;
            if (r.bottom >= ySpanMin && r.top <= ySpanMax) {
              if (r.right > maxRight && r.left <= maxRight + 30.0) {
                eastConstrained = true;
                break;
              }
            }
          }
        }
        if (eastConstrained) return [Port.WEST, Port.WEST];
        return [Port.EAST, Port.EAST];
      }
      srcP = dy > 0 ? Port.SOUTH : Port.NORTH;
      tgtP = dy > 0 ? Port.NORTH : Port.SOUTH;
    }

    return [edge.sourcePort || srcP, edge.targetPort || tgtP];
  }

  /** Check if edge is reverse-flow with opposing/facing explicit ports. */
  isReverseFlowExplicit(edge: Edge, srcPort: Port, tgtPort: Port): boolean {
    if (edge.sourcePort === null && edge.targetPort === null) return false;
    const sb = edge.source.bounds;
    const tb = edge.target.bounds;
    const dx = tb.center.x - sb.center.x;
    const dy = tb.center.y - sb.center.y;
    const isReverseX = (Math.abs(dx) >= Math.abs(dy) && dx < 0) || edge.source === edge.target;
    if (isReverseX) {
      if ((srcPort === Port.EAST || srcPort === Port.WEST) && (tgtPort === Port.EAST || tgtPort === Port.WEST)) {
        return srcPort === Port.EAST || tgtPort === Port.WEST;
      }
    }
    return false;
  }

  /** Route reverse-flow connection with explicit facing ports via lateral escape corridor (D-13, D-15). */
  routeReverseFlowExplicitPorts(
    edge: Edge,
    pStart: Point,
    pEnd: Point,
    srcPort: Port,
    tgtPort: Port,
    obstacles: readonly Rect[],
    clearance: number,
  ): Point[] {
    const margin = pyMax(clearance, 30.0);
    const sb = edge.source.bounds;
    const tb = edge.target.bounds;

    // Determine escape corridor level: above both nodes and any obstacles (D-13)
    const minTop = obstacles.length > 0 ? pyMin(sb.top, tb.top, ...obstacles.map((o) => o.top)) : pyMin(sb.top, tb.top);
    const yCorridor = minTop - margin;

    // Escape waypoints projected laterally beyond shape boundaries (D-13, D-15)
    const wEsc1X = srcPort === Port.EAST ? sb.right + margin : sb.left - margin;
    const wEsc2X = tgtPort === Port.EAST ? tb.right + margin : tb.left - margin;

    const wEsc1 = new Point(wEsc1X, yCorridor);
    const wEsc2 = new Point(wEsc2X, yCorridor);

    // Direction unit vector along escape corridor from wEsc1 to wEsc2
    const dxEsc = wEsc2.x - wEsc1.x;
    const tX = dxEsc <= 0 ? -1.0 : 1.0;
    const tangent = new Point(tX, 0.0);

    const nSrc = PORT_NORMALS[srcPort];
    const nTgt = PORT_NORMALS[tgtPort];

    // Segment 1: pStart to wEsc1
    const l1 = pStart.distanceTo(wEsc1);
    const h0 = pyMax(20.0, pyMin(0.35 * l1, 0.5 * Math.abs(wEsc1.x - pStart.x)));
    const h1In = pyMax(20.0, pyMin(0.35 * l1, 0.5 * Math.abs(wEsc1.x - pStart.x)));

    const c0a = new Point(pStart.x + nSrc.x * h0, pStart.y + nSrc.y * h0);
    const c0b = new Point(wEsc1.x - tangent.x * h1In, wEsc1.y - tangent.y * h1In);

    // Segment 2: wEsc1 to wEsc2 (corridor bypass)
    const lMid = Math.abs(wEsc2.x - wEsc1.x);
    const hMid = pyMax(20.0, lMid / 3.0);

    const c1a = new Point(wEsc1.x + tangent.x * hMid, wEsc1.y);
    const c1b = new Point(wEsc2.x - tangent.x * hMid, wEsc2.y);

    // Segment 3: wEsc2 to pEnd
    const l3 = wEsc2.distanceTo(pEnd);
    const h2Out = pyMax(20.0, pyMin(0.35 * l3, 0.5 * Math.abs(pEnd.x - wEsc2.x)));
    const h3 = pyMax(20.0, pyMin(0.35 * l3, 0.5 * Math.abs(pEnd.x - wEsc2.x)));

    const c2a = new Point(wEsc2.x + tangent.x * h2Out, wEsc2.y);
    const c2b = new Point(pEnd.x + nTgt.x * h3, pEnd.y + nTgt.y * h3);

    return [pStart, c0a, c0b, wEsc1, c1a, c1b, wEsc2, c2a, c2b, pEnd];
  }

  /** Compute ordered path waypoints for cubic Bezier curve. */
  route(
    edge: Edge,
    scene: unknown = null,
    style: unknown = null,
    obstacles: unknown = null,
    clearance: unknown = null,
  ): RoutedPath {
    const [sc, st, obsArg, clr] = normalizeRouteArgs(scene, style, obstacles, clearance);

    let effClearance: number;
    if (clr !== null) effClearance = clr;
    else if (st !== null) effClearance = st.clearance;
    else effClearance = edge.clearance;

    let candObstacles: Iterable<unknown> | null;
    let resObstacles: Iterable<unknown> | null;
    if (sc !== null) {
      candObstacles = sc.obstaclesFor(edge, 0.0);
      resObstacles = candObstacles;
    } else {
      candObstacles = obsArg;
      resObstacles = obsArg;
    }

    const [srcPort, tgtPort] = this.resolvePorts(edge, resObstacles);
    const [pStart, pEnd] = edgeEndpoints(edge, srcPort, tgtPort, sc);

    const normObstacles = this.normalizeObstacles(edge, candObstacles, pStart, pEnd);
    if ((sc !== null || obsArg !== null) && this.isReverseFlowExplicit(edge, srcPort, tgtPort)) {
      const pts = this.routeReverseFlowExplicitPorts(edge, pStart, pEnd, srcPort, tgtPort, normObstacles, effClearance);
      return new RoutedPath(PathKind.BEZIER_CHAIN, pts);
    }

    const nSrc = PORT_NORMALS[srcPort];
    const nTgt = PORT_NORMALS[tgtPort];

    const dx = pEnd.x - pStart.x;
    const dy = pEnd.y - pStart.y;

    const isSrcHoriz = srcPort === Port.EAST || srcPort === Port.WEST;
    const isTgtHoriz = tgtPort === Port.EAST || tgtPort === Port.WEST;

    let d1: number;
    let d2: number;
    if (isSrcHoriz !== isTgtHoriz) {
      // Perpendicular ports (D-05)
      const dX = pyMax(0.5 * Math.abs(dx), 25.0);
      const dY = pyMax(0.5 * Math.abs(dy), 25.0);
      d1 = isSrcHoriz ? dX : dY;
      d2 = isTgtHoriz ? dX : dY;
    } else if (srcPort === tgtPort) {
      // Same-side / parallel ports (D-06)
      const sep = !isSrcHoriz ? Math.abs(dx) : Math.abs(dy);
      const d = pyMax(0.5 * sep, 30.0);
      d1 = d2 = d;
    } else {
      // Facing or opposing ports (D-01, D-02, D-03, D-07)
      let axisDelta: number;
      let latDelta: number;
      if (isSrcHoriz) {
        axisDelta = srcPort === Port.EAST ? dx : -dx;
        latDelta = Math.abs(dy);
      } else {
        axisDelta = srcPort === Port.SOUTH ? dy : -dy;
        latDelta = Math.abs(dx);
      }

      if (axisDelta > 0) {
        // Forward flow (D-01, D-02, D-03)
        const d = pyMax(0.5 * axisDelta, 0.25 * latDelta, 20.0);
        d1 = d2 = d;
      } else {
        // Backward flow (D-07)
        const d = pyMax(0.25 * latDelta, 30.0);
        d1 = d2 = d;
      }
    }

    // Minimum handle separation invariant (D-02, D-15)
    d1 = pyMax(d1, 20.0);
    d2 = pyMax(d2, 20.0);

    const c1 = new Point(pStart.x + nSrc.x * d1, pStart.y + nSrc.y * d1);
    const c2 = new Point(pEnd.x + nTgt.x * d2, pEnd.y + nTgt.y * d2);

    const cand = new CubicBezier(pStart, c1, c2, pEnd);
    if (normObstacles.length === 0) {
      return new RoutedPath(PathKind.BEZIER_CHAIN, [pStart, c1, c2, pEnd]);
    }

    const hits = this.detectCollisions(cand, normObstacles, effClearance);
    if (hits.length === 0) {
      return new RoutedPath(PathKind.BEZIER_CHAIN, [pStart, c1, c2, pEnd]);
    }

    const pts = this.selectDeflectedCorridor(pStart, pEnd, nSrc, nTgt, hits, normObstacles, effClearance);
    return new RoutedPath(PathKind.BEZIER_CHAIN, pts);
  }

  /** Synthesize C1 continuous multi-segment spline deflected along horizontal corridor (D-05, D-07, D-08). */
  buildDeflectedSplineHorizontal(
    p0: Point,
    p3: Point,
    nSrc: Point,
    nTgt: Point,
    obsBlock: Rect,
    yCorridor: number,
    clearance = 15.0,
  ): Point[] {
    const wObs = obsBlock.width;
    const dx = p3.x - p0.x;
    const tX = dx >= 0 ? 1.0 : -1.0;
    const tangent = new Point(tX, 0.0);

    if (wObs <= 2.0 * clearance) {
      // Compact obstacle: single apex waypoint (D-07)
      const w = new Point(obsBlock.center.x, yCorridor);
      const l1 = p0.distanceTo(w);
      const l2 = w.distanceTo(p3);
      const h0 = pyMax(20.0, pyMin(0.35 * l1, 80.0));
      const h1 = pyMax(20.0, pyMin(0.35 * l1, 80.0));
      const h2 = pyMax(20.0, pyMin(0.35 * l2, 80.0));
      const h3 = pyMax(20.0, pyMin(0.35 * l2, 80.0));
      const c0a = new Point(p0.x + nSrc.x * h0, p0.y + nSrc.y * h0);
      const c0b = new Point(w.x - tangent.x * h1, w.y - tangent.y * h1);
      const c1a = new Point(w.x + tangent.x * h2, w.y + tangent.y * h2);
      const c1b = new Point(p3.x + nTgt.x * h3, p3.y + nTgt.y * h3);
      return [p0, c0a, c0b, w, c1a, c1b, p3];
    }
    // Wide obstacle: 2 corner clearance waypoints (D-07, D-11)
    let w1X: number;
    let w2X: number;
    if (dx >= 0) {
      w1X = obsBlock.left - clearance;
      w2X = obsBlock.right + clearance;
    } else {
      w1X = obsBlock.right + clearance;
      w2X = obsBlock.left - clearance;
    }

    const w1 = new Point(w1X, yCorridor);
    const w2 = new Point(w2X, yCorridor);

    // Segment 1: p0 -> w1
    const l1 = p0.distanceTo(w1);
    const h0 = pyMax(20.0, pyMin(0.35 * l1, 80.0));
    const h1In = pyMax(20.0, pyMin(0.35 * l1, 80.0));
    const c0a = new Point(p0.x + nSrc.x * h0, p0.y + nSrc.y * h0);
    const c0b = new Point(w1.x - tangent.x * h1In, w1.y);

    // Segment 2: w1 -> w2
    const lMid = Math.abs(w2.x - w1.x);
    const hMid = pyMax(20.0, lMid / 3.0);
    const c1a = new Point(w1.x + tangent.x * hMid, w1.y);
    const c1b = new Point(w2.x - tangent.x * hMid, w2.y);

    // Segment 3: w2 -> p3
    const l3 = w2.distanceTo(p3);
    const h2Out = pyMax(20.0, pyMin(0.35 * l3, 80.0));
    const h3 = pyMax(20.0, pyMin(0.35 * l3, 80.0));
    const c2a = new Point(w2.x + tangent.x * h2Out, w2.y);
    const c2b = new Point(p3.x + nTgt.x * h3, p3.y + nTgt.y * h3);

    return [p0, c0a, c0b, w1, c1a, c1b, w2, c2a, c2b, p3];
  }

  /** Synthesize C1 continuous multi-segment spline deflected along vertical corridor (D-05, D-07, D-08). */
  buildDeflectedSplineVertical(
    p0: Point,
    p3: Point,
    nSrc: Point,
    nTgt: Point,
    obsBlock: Rect,
    xCorridor: number,
    clearance = 15.0,
  ): Point[] {
    const hObs = obsBlock.height;
    const dy = p3.y - p0.y;
    const tY = dy >= 0 ? 1.0 : -1.0;
    const tangent = new Point(0.0, tY);

    if (hObs <= 2.0 * clearance) {
      // Compact obstacle: single apex waypoint (D-07)
      const w = new Point(xCorridor, obsBlock.center.y);
      const l1 = p0.distanceTo(w);
      const l2 = w.distanceTo(p3);
      const h0 = pyMax(20.0, pyMin(0.35 * l1, 80.0));
      const h1 = pyMax(20.0, pyMin(0.35 * l1, 80.0));
      const h2 = pyMax(20.0, pyMin(0.35 * l2, 80.0));
      const h3 = pyMax(20.0, pyMin(0.35 * l2, 80.0));
      const c0a = new Point(p0.x + nSrc.x * h0, p0.y + nSrc.y * h0);
      const c0b = new Point(w.x - tangent.x * h1, w.y - tangent.y * h1);
      const c1a = new Point(w.x + tangent.x * h2, w.y + tangent.y * h2);
      const c1b = new Point(p3.x + nTgt.x * h3, p3.y + nTgt.y * h3);
      return [p0, c0a, c0b, w, c1a, c1b, p3];
    }
    // Tall obstacle: 2 corner clearance waypoints (D-07, D-11)
    let w1Y: number;
    let w2Y: number;
    if (dy >= 0) {
      w1Y = obsBlock.top - clearance;
      w2Y = obsBlock.bottom + clearance;
    } else {
      w1Y = obsBlock.bottom + clearance;
      w2Y = obsBlock.top - clearance;
    }

    const w1 = new Point(xCorridor, w1Y);
    const w2 = new Point(xCorridor, w2Y);

    // Segment 1: p0 -> w1
    const l1 = p0.distanceTo(w1);
    const h0 = pyMax(20.0, pyMin(0.35 * l1, 80.0));
    const h1In = pyMax(20.0, pyMin(0.35 * l1, 80.0));
    const c0a = new Point(p0.x + nSrc.x * h0, p0.y + nSrc.y * h0);
    const c0b = new Point(w1.x, w1.y - tangent.y * h1In);

    // Segment 2: w1 -> w2
    const lMid = Math.abs(w2.y - w1.y);
    const hMid = pyMax(20.0, lMid / 3.0);
    const c1a = new Point(w1.x, w1.y + tangent.y * hMid);
    const c1b = new Point(w2.x, w2.y - tangent.y * hMid);

    // Segment 3: w2 -> p3
    const l3 = w2.distanceTo(p3);
    const h2Out = pyMax(20.0, pyMin(0.35 * l3, 80.0));
    const h3 = pyMax(20.0, pyMin(0.35 * l3, 80.0));
    const c2a = new Point(w2.x, w2.y + tangent.y * h2Out);
    const c2b = new Point(p3.x + nTgt.x * h3, p3.y + nTgt.y * h3);

    return [p0, c0a, c0b, w1, c1a, c1b, w2, c2a, c2b, p3];
  }

  /** Detect any obstacles intersecting the multi-segment spline. */
  testSplineCollisions(pts: readonly Point[], obstacles: readonly Rect[], clearance: number): Rect[] {
    const numSegs = Math.floor((pts.length - 1) / 3);
    const hitObs: Rect[] = [];
    for (let k = 0; k < numSegs; k++) {
      const seg = new CubicBezier(pts[k * 3]!, pts[k * 3 + 1]!, pts[k * 3 + 2]!, pts[k * 3 + 3]!);
      for (const obs of obstacles) {
        if (!hitObs.some((h) => h.equals(obs)) && seg.intersectsRect(obs.expand(clearance))) {
          hitObs.push(obs);
        }
      }
    }
    return hitObs;
  }

  /** Total arc length (16 samples per segment) of a multi-segment spline. */
  private splineLength(cand: readonly Point[]): number {
    const segs = Math.floor((cand.length - 1) / 3);
    const terms: number[] = [];
    for (let k = 0; k < segs; k++) {
      terms.push(new CubicBezier(cand[k * 3]!, cand[k * 3 + 1]!, cand[k * 3 + 2]!, cand[k * 3 + 3]!).arcLength(16));
    }
    return pySum(terms);
  }

  /** Select minimal deviation collision-free corridor or expand past secondary obstacles (D-09, D-10). */
  selectDeflectedCorridor(
    p0: Point,
    p3: Point,
    nSrc: Point,
    nTgt: Point,
    colliding: readonly Rect[],
    allObstacles: readonly Rect[],
    clearance: number,
  ): Point[] {
    const minX = pyMin(...colliding.map((r) => r.left));
    const minY = pyMin(...colliding.map((r) => r.top));
    const maxX = pyMax(...colliding.map((r) => r.right));
    const maxY = pyMax(...colliding.map((r) => r.bottom));
    const block = new Rect(minX, minY, maxX - minX, maxY - minY);

    const dx = p3.x - p0.x;
    const dy = p3.y - p0.y;
    const isHoriz = Math.abs(dx) >= Math.abs(dy);

    if (isHoriz) {
      const yTop = block.top - clearance;
      const yBot = block.bottom + clearance;
      const candTop = this.buildDeflectedSplineHorizontal(p0, p3, nSrc, nTgt, block, yTop, clearance);
      const candBot = this.buildDeflectedSplineHorizontal(p0, p3, nSrc, nTgt, block, yBot, clearance);

      const hitsTop = this.testSplineCollisions(candTop, allObstacles, clearance);
      const hitsBot = this.testSplineCollisions(candBot, allObstacles, clearance);

      if (hitsTop.length === 0 && hitsBot.length === 0) {
        const lenTop = this.splineLength(candTop);
        const lenBot = this.splineLength(candBot);
        return lenTop <= lenBot ? candTop : candBot;
      } else if (hitsTop.length === 0) {
        return candTop;
      } else if (hitsBot.length === 0) {
        return candBot;
      }
      const yTopExp = pyMin(...hitsTop.map((o) => o.top)) - clearance;
      const candTopExp = this.buildDeflectedSplineHorizontal(p0, p3, nSrc, nTgt, block, yTopExp, clearance);
      const hitsTopExp = this.testSplineCollisions(candTopExp, allObstacles, clearance);
      if (hitsTopExp.length === 0) return candTopExp;

      const yBotExp = pyMax(...hitsBot.map((o) => o.bottom)) + clearance;
      const candBotExp = this.buildDeflectedSplineHorizontal(p0, p3, nSrc, nTgt, block, yBotExp, clearance);
      const hitsBotExp = this.testSplineCollisions(candBotExp, allObstacles, clearance);
      if (hitsBotExp.length === 0) return candBotExp;

      return hitsTopExp.length <= hitsBotExp.length ? candTopExp : candBotExp;
    }
    const xLeft = block.left - clearance;
    const xRight = block.right + clearance;
    const candLeft = this.buildDeflectedSplineVertical(p0, p3, nSrc, nTgt, block, xLeft, clearance);
    const candRight = this.buildDeflectedSplineVertical(p0, p3, nSrc, nTgt, block, xRight, clearance);

    const hitsLeft = this.testSplineCollisions(candLeft, allObstacles, clearance);
    const hitsRight = this.testSplineCollisions(candRight, allObstacles, clearance);

    if (hitsLeft.length === 0 && hitsRight.length === 0) {
      const lenLeft = this.splineLength(candLeft);
      const lenRight = this.splineLength(candRight);
      return lenLeft <= lenRight ? candLeft : candRight;
    } else if (hitsLeft.length === 0) {
      return candLeft;
    } else if (hitsRight.length === 0) {
      return candRight;
    }
    const xLeftExp = pyMin(...hitsLeft.map((o) => o.left)) - clearance;
    const candLeftExp = this.buildDeflectedSplineVertical(p0, p3, nSrc, nTgt, block, xLeftExp, clearance);
    const hitsLeftExp = this.testSplineCollisions(candLeftExp, allObstacles, clearance);
    if (hitsLeftExp.length === 0) return candLeftExp;

    const xRightExp = pyMax(...hitsRight.map((o) => o.right)) + clearance;
    const candRightExp = this.buildDeflectedSplineVertical(p0, p3, nSrc, nTgt, block, xRightExp, clearance);
    const hitsRightExp = this.testSplineCollisions(candRightExp, allObstacles, clearance);
    if (hitsRightExp.length === 0) return candRightExp;

    return hitsLeftExp.length <= hitsRightExp.length ? candLeftExp : candRightExp;
  }
}

/** Python tuple `<` on equal-length numeric tuples. */
function tupleLess(a: readonly number[], b: readonly number[]): boolean {
  for (let k = 0; k < a.length; k++) {
    if (a[k] !== b[k]) return a[k]! < b[k]!;
  }
  return false;
}

/** CPython `heapq.heappush`, on numeric tuples. */
function heappush(heap: number[][], item: number[]): void {
  heap.push(item);
  siftDown(heap, 0, heap.length - 1);
}

/** CPython `heapq.heappop`. */
function heappop(heap: number[][]): number[] {
  const last = heap.pop()!;
  if (heap.length > 0) {
    const ret = heap[0]!;
    heap[0] = last;
    siftUp(heap, 0);
    return ret;
  }
  return last;
}

function siftDown(heap: number[][], startpos: number, pos: number): void {
  const newitem = heap[pos]!;
  while (pos > startpos) {
    const parentpos = (pos - 1) >> 1;
    const parent = heap[parentpos]!;
    if (tupleLess(newitem, parent)) {
      heap[pos] = parent;
      pos = parentpos;
      continue;
    }
    break;
  }
  heap[pos] = newitem;
}

function siftUp(heap: number[][], pos: number): void {
  const endpos = heap.length;
  const startpos = pos;
  const newitem = heap[pos]!;
  let childpos = 2 * pos + 1;
  while (childpos < endpos) {
    const rightpos = childpos + 1;
    if (rightpos < endpos && !tupleLess(heap[childpos]!, heap[rightpos]!)) childpos = rightpos;
    heap[pos] = heap[childpos]!;
    pos = childpos;
    childpos = 2 * pos + 1;
  }
  heap[pos] = newitem;
  siftDown(heap, startpos, pos);
}

/** A Python `set` of floats, keeping the first-inserted of equal values (`-0.0` vs `0.0`). */
class FloatSet {
  private readonly map = new Map<number, number>();
  constructor(init: Iterable<number> = []) {
    for (const v of init) this.add(v);
  }
  add(v: number): void {
    if (!this.map.has(v)) this.map.set(v, v);
  }
  values(): number[] {
    return [...this.map.values()];
  }
}

function sortedFloats(s: FloatSet): number[] {
  return s.values().sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Computes orthogonal Manhattan waypoints and resolves port anchors. */
export class OrthogonalRouter {
  /** Determine connection ports for source and target elements. */
  resolvePorts(edge: Edge, _obstacles: Iterable<unknown> | null | undefined = null): [Port, Port] {
    if (edge.sourcePort && edge.targetPort) return [edge.sourcePort, edge.targetPort];

    const sb = edge.source.bounds;
    const tb = edge.target.bounds;
    const dx = tb.center.x - sb.center.x;
    const dy = tb.center.y - sb.center.y;

    // Free space between the facing sides on each axis (negative = the
    // boxes overlap on that axis, so ports on it would route through them).
    const gapX = pyMax(tb.left - sb.right, sb.left - tb.right);
    const gapY = pyMax(tb.top - sb.bottom, sb.top - tb.bottom);
    let horizontal: boolean;
    if (gapX >= 0.0 && gapY < 0.0) horizontal = true;
    else if (gapY >= 0.0 && gapX < 0.0) horizontal = false;
    else horizontal = Math.abs(dx) >= Math.abs(dy);

    let srcP: Port;
    let tgtP: Port;
    if (horizontal) {
      srcP = dx > 0 ? Port.EAST : Port.WEST;
      tgtP = dx > 0 ? Port.WEST : Port.EAST;
    } else {
      srcP = dy > 0 ? Port.SOUTH : Port.NORTH;
      tgtP = dy > 0 ? Port.NORTH : Port.SOUTH;
    }

    return [edge.sourcePort || srcP, edge.targetPort || tgtP];
  }

  /** Clamp a fillet radius so corner arcs stay off obstacles (D-16). */
  clampFilletObstacles(pts: readonly Point[], cornerRadius: number, obstacles: readonly Rect[]): number {
    const n = pts.length;
    if (n < 3 || cornerRadius <= 0.0 || obstacles.length === 0) return cornerRadius;

    const segLens: number[] = [];
    const segUnits: Point[] = [];
    for (let j = 0; j < n - 1; j++) {
      const vx = pts[j + 1]!.x - pts[j]!.x;
      const vy = pts[j + 1]!.y - pts[j]!.y;
      const l = pyHypot(vx, vy);
      segLens.push(l);
      segUnits.push(l > 1e-6 ? new Point(vx / l, vy / l) : new Point(0.0, 0.0));
    }

    let clamped = cornerRadius;
    for (let i = 1; i < n - 1; i++) {
      const lIn = segLens[i - 1]!;
      const lOut = segLens[i]!;
      if (lIn < 1e-6 || lOut < 1e-6) continue;

      const uIn = segUnits[i - 1]!;
      const uOut = segUnits[i]!;

      const dot = uIn.x * uOut.x + uIn.y * uOut.y;
      if (Math.abs(dot) > 1e-6) continue;

      const pC = pts[i]!;
      const dxApex = -0.25 * (uIn.x - uOut.x);
      const dyApex = -0.25 * (uIn.y - uOut.y);

      for (const obs of obstacles) {
        const exp = obs.expand(4.0);
        const apexX = pC.x + clamped * dxApex;
        const apexY = pC.y + clamped * dyApex;
        if (exp.left < apexX && apexX < exp.right && exp.top < apexY && apexY < exp.bottom) {
          let safeR = clamped;
          const cands: number[] = [];
          if (Math.abs(dxApex) > 1e-6) {
            const targetX = dxApex < 0 ? exp.right : exp.left;
            cands.push((targetX - pC.x) / dxApex);
          }
          if (Math.abs(dyApex) > 1e-6) {
            const targetY = dyApex < 0 ? exp.bottom : exp.top;
            cands.push((targetY - pC.y) / dyApex);
          }
          const validCands = cands.filter((c) => c >= 0.0);
          if (validCands.length > 0) safeR = pyMin(safeR, ...validCands);
          else safeR = 0.0;
          clamped = pyMin(clamped, safeR);
        }
      }
    }

    return clamped;
  }

  /** Compute ordered path waypoints between source and target elements. */
  route(
    edge: Edge,
    scene: unknown = null,
    style: unknown = null,
    obstacles: unknown = null,
    clearance: unknown = null,
  ): RoutedPath {
    const [sc, st, obsArg, clr] = normalizeRouteArgs(scene, style, obstacles, clearance);

    let effClearance: number;
    if (clr !== null) effClearance = clr;
    else if (st !== null) effClearance = st.clearance;
    else effClearance = edge.clearance;

    let effCr: number;
    let effRouting: Routing;
    if (st !== null) {
      effCr = st.cornerRadius;
      effRouting = st.routing;
    } else {
      effCr = edge["_cornerRadius"] !== null ? edge["_cornerRadius"] : edge.cornerRadius || 0.0;
      effRouting = edge["_routing"] !== null ? edge["_routing"] : edge.routing;
    }
    effRouting = coerceRouting(effRouting);

    const [srcPort, tgtPort] = this.resolvePorts(edge);
    const [pStart, pEnd] = edgeEndpoints(edge, srcPort, tgtPort, sc);

    if (effRouting === Routing.DIRECT) {
      return new RoutedPath(PathKind.POLYLINE, [pStart, pEnd], 0.0);
    }

    // Step default Manhattan midpoint
    const defaultPts = this.defaultManhattan(pStart, pEnd, srcPort, tgtPort);

    let normObstacles: Rect[];
    if (sc !== null) {
      const rawObs = sc.obstaclesFor(edge, 0.0);
      normObstacles = rawObs.filter(
        (r) =>
          !(
            (r.left < pStart.x && pStart.x < r.right && r.top < pStart.y && pStart.y < r.bottom) ||
            (r.left < pEnd.x && pEnd.x < r.right && r.top < pEnd.y && pEnd.y < r.bottom)
          ),
      );
    } else if (obsArg !== null) {
      normObstacles = this.normalizeObstacles(edge, obsArg, pStart, pEnd);
    } else {
      normObstacles = [];
    }

    const sb = edge.source.bounds;
    const tb = edge.target.bounds;
    // The endpoints' own boxes are obstacles too, unless they overlap or nest
    // (a group and its child), where "outside both" has no meaning.
    const own: Rect[] = sb.intersects(tb) ? [] : [sb, tb];

    const collides = (path: readonly Point[]): boolean => {
      for (let i = 0; i < path.length - 1; i++) {
        for (const obs of normObstacles) {
          if (segmentIntersectsRect(path[i]!, path[i + 1]!, obs)) return true;
        }
      }
      return false;
    };

    let pts: Point[];
    if (OrthogonalRouter.respectsEndpoints(defaultPts, own, srcPort, tgtPort) && !collides(defaultPts)) {
      pts = defaultPts;
    } else {
      pts = defaultPts;
      if (own.length > 0) {
        for (const stub of OrthogonalRouter.stubLengths(sb, tb, srcPort, tgtPort, effClearance)) {
          const cand = this.findStubbedPath(pStart, pEnd, srcPort, tgtPort, sb, tb, normObstacles, effClearance, stub);
          if (cand !== null) {
            pts = cand;
            break;
          }
        }
      } else {
        const detour = this.findDetourPath(pStart, pEnd, srcPort, tgtPort, normObstacles, effClearance);
        if (detour !== null) pts = detour;
      }
    }

    // Clamping fillet corner radius against obstacles (D-16)
    let clampedCr: number;
    if (effCr > 0.0) {
      clampedCr = effCr;
      if (pts.length >= 3 && normObstacles.length > 0) {
        clampedCr = this.clampFilletObstacles(pts, clampedCr, normObstacles);
      }
      if (clampedCr < 2.0) clampedCr = 0.0;
    } else {
      clampedCr = 0.0;
    }

    return new RoutedPath(PathKind.POLYLINE, pts, clampedCr);
  }

  /**
   * True if the path leaves and arrives along the port normals and stays
   * out of the interiors of the boxes it connects.
   */
  static respectsEndpoints(pts: readonly Point[], own: readonly Rect[], srcPort: Port, tgtPort: Port): boolean {
    if (own.length === 0) return true;
    if (pts.length < 2) return false;
    const nS = PORT_NORMALS[srcPort];
    const nT = PORT_NORMALS[tgtPort];
    const d0 = new Point(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
    const d1 = new Point(pts[pts.length - 1]!.x - pts[pts.length - 2]!.x, pts[pts.length - 1]!.y - pts[pts.length - 2]!.y);
    if (d0.x * nS.x + d0.y * nS.y <= 0.0 || d1.x * nT.x + d1.y * nT.y >= 0.0) return false;
    // Leaving or arriving must be perpendicular to the side, not along it.
    if (Math.abs(d0.x * nS.y - d0.y * nS.x) > 1e-9 || Math.abs(d1.x * nT.y - d1.y * nT.x) > 1e-9) return false;
    for (let i = 0; i < pts.length - 1; i++) {
      for (const r of own) {
        if (segmentIntersectsRect(pts[i]!, pts[i + 1]!, r)) return false;
      }
    }
    return true;
  }

  /** Candidate lengths for the perpendicular stub at each port, longest first. */
  static stubLengths(sb: Rect, tb: Rect, srcPort: Port, tgtPort: Port, clearance: number): number[] {
    let limit = pyMax(Number(clearance), 4.0);
    const nS = PORT_NORMALS[srcPort];
    const nT = PORT_NORMALS[tgtPort];
    if (nS.x === -nT.x && nS.y === -nT.y) {
      // Facing ports: the two stubs share the gap between the boxes.
      let gap: number;
      if (nS.x !== 0.0) {
        gap = nS.x > 0 ? tb.left - sb.right : sb.left - tb.right;
      } else {
        gap = nS.y > 0 ? tb.top - sb.bottom : sb.top - tb.bottom;
      }
      if (gap > 0.0) limit = pyMin(limit, gap / 2.0);
    }
    const out: number[] = [];
    for (const v of [limit, limit / 2.0, 4.0]) {
      if (v > 0.0 && v <= limit && out.every((o) => Math.abs(v - o) > 1e-9)) out.push(v);
    }
    return out;
  }

  /** Route between perpendicular stubs, treating both end boxes as obstacles. */
  findStubbedPath(
    pStart: Point,
    pEnd: Point,
    srcPort: Port,
    tgtPort: Port,
    sb: Rect,
    tb: Rect,
    obstacles: readonly Rect[],
    clearance: number,
    stub: number,
  ): Point[] | null {
    const nS = PORT_NORMALS[srcPort];
    const nT = PORT_NORMALS[tgtPort];
    const s2 = new Point(pStart.x + nS.x * stub, pStart.y + nS.y * stub);
    const e2 = new Point(pEnd.x + nT.x * stub, pEnd.y + nT.y * stub);
    const fixed = [sb.expand(stub), tb.expand(stub)];
    for (const r of fixed) {
      for (const q of [s2, e2]) {
        if (r.left < q.x && q.x < r.right && r.top < q.y && q.y < r.bottom) return null;
      }
    }
    let inner: Point[];
    if (s2.equals(e2)) {
      inner = [s2];
    } else {
      const found = this.findDetourPath(s2, e2, srcPort, tgtPort, obstacles, clearance, fixed);
      if (found === null) return null;
      inner = found;
    }
    const pts = this.simplifyCollinear(this.dedup([pStart, ...inner, pEnd]));
    if (!OrthogonalRouter.respectsEndpoints(pts, [sb, tb], srcPort, tgtPort)) return null;
    return pts;
  }

  /** The default one- or two-bend Manhattan path between the anchors. */
  defaultManhattan(pStart: Point, pEnd: Point, srcPort: Port, tgtPort: Port): Point[] {
    let rawPts: Point[];
    if ((srcPort === Port.EAST || srcPort === Port.WEST) && (tgtPort === Port.EAST || tgtPort === Port.WEST)) {
      if (pStart.y === pEnd.y) {
        rawPts = [pStart, pEnd];
      } else {
        const midX = (pStart.x + pEnd.x) / 2.0;
        rawPts = [pStart, new Point(midX, pStart.y), new Point(midX, pEnd.y), pEnd];
      }
    } else if ((srcPort === Port.NORTH || srcPort === Port.SOUTH) && (tgtPort === Port.NORTH || tgtPort === Port.SOUTH)) {
      if (pStart.x === pEnd.x) {
        rawPts = [pStart, pEnd];
      } else {
        const midY = (pStart.y + pEnd.y) / 2.0;
        rawPts = [pStart, new Point(pStart.x, midY), new Point(pEnd.x, midY), pEnd];
      }
    } else if (srcPort === Port.NORTH || srcPort === Port.SOUTH) {
      rawPts = [pStart, new Point(pStart.x, pEnd.y), pEnd];
    } else {
      rawPts = [pStart, new Point(pEnd.x, pStart.y), pEnd];
    }

    return this.dedup(rawPts);
  }

  /** Reduce obstacle items (elements or rects) to rects, dropping the edge's own ends and enclosing boxes. */
  normalizeObstacles(edge: Edge, obstacles: Iterable<unknown>, pStart: Point, pEnd: Point): Rect[] {
    const norm: Rect[] = [];
    for (const item of obstacles) {
      if (item === edge.source || item === edge.target) continue;
      if (hasId(item) && (item.id === edge.source.id || item.id === edge.target.id)) continue;
      let r: Rect;
      const b = boundsOf(item);
      if (b !== null) r = b;
      else if (item instanceof Rect) r = item;
      else continue;

      // Skip if start or end point is inside the obstacle (e.g. enclosing group)
      if (
        (r.left <= pStart.x && pStart.x <= r.right && r.top <= pStart.y && pStart.y <= r.bottom) ||
        (r.left <= pEnd.x && pEnd.x <= r.right && r.top <= pEnd.y && pEnd.y <= r.bottom)
      ) {
        continue;
      }
      norm.push(r);
    }
    return norm;
  }

  /**
   * Shortest route on the grid of obstacle edges, with a bend penalty: Dijkstra
   * over `(column, row, direction)` states, ties broken as Python's tuple heap does.
   */
  findDetourPath(
    pStart: Point,
    pEnd: Point,
    srcPort: Port,
    _tgtPort: Port,
    obstacles: readonly Rect[],
    clearance: number,
    fixed: readonly Rect[] = [],
  ): Point[] | null {
    const expanded: Rect[] = [];
    for (const obs of obstacles) {
      let exp = obs.expand(clearance);
      if (
        (exp.left < pStart.x && pStart.x < exp.right && exp.top < pStart.y && pStart.y < exp.bottom) ||
        (exp.left < pEnd.x && pEnd.x < exp.right && exp.top < pEnd.y && pEnd.y < exp.bottom)
      ) {
        exp = obs;
      }
      expanded.push(exp);
    }
    // Rects taken exactly as given (already sized by the caller).
    expanded.push(...fixed);

    const xs = new FloatSet([pStart.x, pEnd.x]);
    const ys = new FloatSet([pStart.y, pEnd.y]);
    for (const exp of expanded) {
      xs.add(exp.left);
      xs.add(exp.right);
      ys.add(exp.top);
      ys.add(exp.bottom);
    }

    const xv = xs.values();
    const yv = ys.values();
    const minX = pyMin(...xv);
    const maxX = pyMax(...xv);
    const minY = pyMin(...yv);
    const maxY = pyMax(...yv);
    xs.add(minX - clearance);
    xs.add(maxX + clearance);
    ys.add(minY - clearance);
    ys.add(maxY + clearance);

    const sortedX = sortedFloats(xs);
    const sortedY = sortedFloats(ys);
    const xToIdx = new Map<number, number>();
    sortedX.forEach((x, i) => xToIdx.set(x, i));
    const yToIdx = new Map<number, number>();
    sortedY.forEach((y, j) => yToIdx.set(y, j));

    const isHPassable = (i1: number, i2: number, j: number): boolean => {
      const xMid = (sortedX[i1]! + sortedX[i2]!) / 2.0;
      const y = sortedY[j]!;
      for (const exp of expanded) {
        if (exp.left < xMid && xMid < exp.right && exp.top < y && y < exp.bottom) return false;
      }
      return true;
    };

    const isVPassable = (i: number, j1: number, j2: number): boolean => {
      const x = sortedX[i]!;
      const yMid = (sortedY[j1]! + sortedY[j2]!) / 2.0;
      for (const exp of expanded) {
        if (exp.left < x && x < exp.right && exp.top < yMid && yMid < exp.bottom) return false;
      }
      return true;
    };

    const startI = xToIdx.get(pStart.x)!;
    const startJ = yToIdx.get(pStart.y)!;
    const targetI = xToIdx.get(pEnd.x)!;
    const targetJ = yToIdx.get(pEnd.y)!;

    const key = (i: number, j: number, d: number): number => (i * sortedY.length + j) * 3 + d;
    const dist = new Map<number, number>();
    const parent = new Map<number, [number, number, number]>();

    dist.set(key(startI, startJ, 0), 0.0);
    const hInit = Math.abs(pStart.x - pEnd.x) + Math.abs(pStart.y - pEnd.y);
    const pq: number[][] = [[0.0, 0, hInit, startI, startJ, 0]];

    let targetState: [number, number, number] | null = null;

    while (pq.length > 0) {
      const [cost, bends, , i, j, dirMode] = heappop(pq) as [number, number, number, number, number, number];
      if (i === targetI && j === targetJ) {
        targetState = [i, j, dirMode];
        break;
      }

      if (cost > (dist.get(key(i, j, dirMode)) ?? Infinity)) continue;

      // Transitions: Left, Right, Up, Down
      const transitions: Array<[number, number, number, number, boolean]> = [];
      // Left (dirMode=1)
      if (i > 0 && isHPassable(i - 1, i, j)) {
        if (!(i === startI && j === startJ && srcPort === Port.EAST)) {
          transitions.push([i - 1, j, 1, sortedX[i]! - sortedX[i - 1]!, true]);
        }
      }
      // Right (dirMode=1)
      if (i < sortedX.length - 1 && isHPassable(i, i + 1, j)) {
        if (!(i === startI && j === startJ && srcPort === Port.WEST)) {
          transitions.push([i + 1, j, 1, sortedX[i + 1]! - sortedX[i]!, true]);
        }
      }
      // Up (dirMode=2)
      if (j > 0 && isVPassable(i, j - 1, j)) {
        if (!(i === startI && j === startJ && srcPort === Port.SOUTH)) {
          transitions.push([i, j - 1, 2, sortedY[j]! - sortedY[j - 1]!, false]);
        }
      }
      // Down (dirMode=2)
      if (j < sortedY.length - 1 && isVPassable(i, j, j + 1)) {
        if (!(i === startI && j === startJ && srcPort === Port.NORTH)) {
          transitions.push([i, j + 1, 2, sortedY[j + 1]! - sortedY[j]!, false]);
        }
      }

      for (const [ni, nj, newDir, distStep, isH] of transitions) {
        let bendStep = 0;
        if (dirMode !== 0 && dirMode !== newDir) {
          bendStep = 1;
        } else if (dirMode === 0) {
          if (isH && (srcPort === Port.NORTH || srcPort === Port.SOUTH)) bendStep = 1;
          else if (!isH && (srcPort === Port.EAST || srcPort === Port.WEST)) bendStep = 1;
        }

        const stepCost = distStep + 25.0 * bendStep;
        const newCost = cost + stepCost;
        const stateKey = key(ni, nj, newDir);
        if (newCost < (dist.get(stateKey) ?? Infinity)) {
          dist.set(stateKey, newCost);
          parent.set(stateKey, [i, j, dirMode]);
          const h = Math.abs(sortedX[ni]! - pEnd.x) + Math.abs(sortedY[nj]! - pEnd.y);
          heappush(pq, [newCost, bends + bendStep, h, ni, nj, newDir]);
        }
      }
    }

    if (targetState === null) return null;

    // Reconstruct path
    const pathIndices: Array<[number, number]> = [];
    let curr: [number, number, number] | undefined = targetState;
    while (curr !== undefined) {
      pathIndices.push([curr[0], curr[1]]);
      curr = parent.get(key(curr[0], curr[1], curr[2]));
    }

    pathIndices.reverse();
    const pts = pathIndices.map(([ii, jj]) => new Point(sortedX[ii]!, sortedY[jj]!));
    return this.simplifyCollinear(pts);
  }

  /** Drop interior points that lie on a straight run. */
  simplifyCollinear(points: Point[]): Point[] {
    if (points.length <= 2) return points;
    const simplified: Point[] = [points[0]!];
    for (let i = 1; i < points.length - 1; i++) {
      const prevP = simplified[simplified.length - 1]!;
      const currP = points[i]!;
      const nextP = points[i + 1]!;
      if ((prevP.x === currP.x && currP.x === nextP.x) || (prevP.y === currP.y && currP.y === nextP.y)) continue;
      simplified.push(currP);
    }
    simplified.push(points[points.length - 1]!);
    return this.dedup(simplified);
  }

  /** Drop consecutive duplicate points. */
  dedup(points: readonly Point[]): Point[] {
    const deduped: Point[] = [];
    for (const p of points) {
      if (deduped.length === 0 || !p.equals(deduped[deduped.length - 1])) deduped.push(p);
    }
    return deduped;
  }
}

/** Unified routing facade dispatching across DIRECT, ORTHOGONAL, and CURVE strategies. */
export class EdgeRouter {
  readonly orthogonal = new OrthogonalRouter();
  readonly curve = new CurveRouter();

  /** Determine connection ports for source and target elements. */
  resolvePorts(
    edge: Edge,
    obstacles: Iterable<unknown> | null | undefined = null,
    style: EdgeStyle | null = null,
  ): [Port, Port] {
    const routing = style !== null ? style.routing : edge.routing;
    if (routing === Routing.CURVE || routing === Routing.SPLINE) {
      return this.curve.resolvePorts(edge, obstacles);
    }
    return this.orthogonal.resolvePorts(edge, obstacles);
  }

  /** Compute ordered path waypoints using the appropriate routing strategy. */
  route(
    edge: Edge,
    scene: unknown = null,
    style: unknown = null,
    obstacles: unknown = null,
    clearance: unknown = null,
  ): RoutedPath {
    const [sc, st0, obsArg, clr] = normalizeRouteArgs(scene, style, obstacles, clearance);
    let st = st0;

    if (st === null) {
      const effRouting = coerceRouting(edge["_routing"] !== null ? edge["_routing"] : edge.routing);
      const effCr = edge["_cornerRadius"] !== null ? edge["_cornerRadius"] : edge.cornerRadius || 0.0;
      const effClearance = clr !== null ? clr : edge["_clearance"] !== null ? edge["_clearance"] : edge.clearance;
      st = new EdgeStyle(effRouting, Number(effCr), Number(effClearance));
    }

    let routing = coerceRouting(st.routing);
    if (edge.via) return viaPath(edge, sc, st);
    if (routing === Routing.SPLINE) {
      // A spline with no points to pass through is an ordinary curve.
      routing = Routing.CURVE;
      st = new EdgeStyle(routing, st.cornerRadius, st.clearance);
    }

    if (edge.source === edge.target) {
      return selfLoopPath(edge, st.clearance, routing === Routing.CURVE);
    }

    if (edge.trunk !== null) {
      const obs = truthyIterable(obsArg) ? obsArg : sc ? sc.obstaclesFor(edge, 0.0) : null;
      const [srcPort, tgtPort] = this.resolvePorts(edge, obs, st);
      return trunkPath(edge, srcPort, tgtPort, sc, st);
    }

    if (routing === Routing.DIRECT) {
      const obs = truthyIterable(obsArg) ? obsArg : sc ? sc.obstaclesFor(edge, 0.0) : null;
      const [srcPort, tgtPort] = this.resolvePorts(edge, obs);
      const [pStart, pEnd] = edgeEndpoints(edge, srcPort, tgtPort, sc);
      return new RoutedPath(PathKind.POLYLINE, [pStart, pEnd], 0.0);
    }

    if (routing === Routing.CURVE) {
      const path = this.curve.route(edge, sc, st, obsArg, clr);
      if (sc !== null && pathCollides(edge, path, sc)) {
        // The spline could not be bent clear. A rounded orthogonal route
        // is always able to go around, and still reads as a curve.
        const rounded = new EdgeStyle(Routing.ORTHOGONAL, pyMax(st.cornerRadius, 14.0), st.clearance);
        const alt = this.orthogonal.route(edge, sc, rounded);
        if (!pathCollides(edge, alt, sc)) return alt;
      }
      return path;
    }

    return this.orthogonal.route(edge, sc, st, obsArg, clr);
  }
}

/** Route all edges against a scene built from elements and groups. */
export function routeAll(
  edges: Iterable<Edge>,
  elements: readonly Element[],
  groups: readonly Group[] = [],
  canvas: Rect | null = null,
): Map<Edge, RoutedPath> {
  const allElements: Element[] = [...elements, ...groups.filter((g) => !elements.includes(g))];
  const scene = RoutingScene.build(allElements, canvas);
  const er = new EdgeRouter();
  const routes = new Map<Edge, RoutedPath>();
  for (const edge of edges) {
    if (edge.manualWaypoints && edge.manualWaypoints.length > 0) {
      routes.set(edge, new RoutedPath(PathKind.POLYLINE, [...edge.manualWaypoints], Number(edge["_cornerRadius"] || 0.0)));
    } else {
      const style = new EdgeStyle(edge.routing, Number(edge["_cornerRadius"] || 0.0), Number(edge.clearance));
      routes.set(edge, er.route(edge, scene, style));
    }
  }
  return routes;
}
