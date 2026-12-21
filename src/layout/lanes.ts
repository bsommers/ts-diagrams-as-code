/**
 * Move apart orthogonal edges that were routed along the same lane.
 *
 * Each edge is routed on its own, so two detours around the same obstacle pick
 * the same corridor and are drawn on top of each other. This pass finds interior
 * segments of different edges that run along one line and shifts all but one of
 * them sideways onto a parallel lane, whenever that shortens the overlap. An end
 * segment is moved only when no interior one can be, by sliding its port along
 * the node side; arrival directions are untouched. Edges that may share a line
 * (one source, one target, or an exact bus) are left alone.
 */
import { linkKey, mayShareALine } from "../connections.js";
import type { Edge } from "../connections.js";
import { PathKind, Point, RoutedPath, segmentEnters } from "../geometry.js";
import type { Rect } from "../geometry.js";
import { pySum } from "../py/format.js";

/** Distance between neighbouring lanes; clears a badge sitting on the next lane. */
export const PITCH = 14.0;
/** Lanes tried on each side of the original one. */
export const MAX_LANES = 4;
/** Overlap shorter than this is a crossing or a touch, not a shared run. */
export const MIN_RUN = 6.0;
/** A port moved along a node side stays this far from the corners. */
export const PORT_MARGIN = 8.0;
const EPS = 0.5;
const PASSES = 3;

type Segment = [Point, Point];

/** Length two axis-aligned segments run on top of each other. */
function shared(s1: Segment, s2: Segment): number {
  const [a, b] = s1;
  const [c, d] = s2;
  if (Math.abs(a.y - b.y) <= EPS && Math.abs(c.y - d.y) <= EPS && Math.abs(a.y - c.y) <= EPS) {
    return Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x)) - Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x));
  }
  if (Math.abs(a.x - b.x) <= EPS && Math.abs(c.x - d.x) <= EPS && Math.abs(a.x - c.x) <= EPS) {
    return Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y)) - Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y));
  }
  return 0.0;
}

function pairs(pts: readonly Point[]): Segment[] {
  const out: Segment[] = [];
  for (let i = 0; i + 1 < pts.length; i++) out.push([pts[i]!, pts[i + 1]!]);
  return out;
}

function orthogonal(pts: readonly Point[]): boolean {
  return pairs(pts).every(([a, b]) => Math.abs(a.x - b.x) <= EPS || Math.abs(a.y - b.y) <= EPS);
}

/** `pts` with segment `i` moved sideways, or null if that would fold the path. */
function shifted(pts: Point[], i: number, offset: number): Point[] | null {
  const a = pts[i]!;
  const b = pts[i + 1]!;
  const horizontal = Math.abs(a.y - b.y) <= EPS;
  const [dx, dy] = horizontal ? [0.0, offset] : [offset, 0.0];
  const out = [...pts];
  out[i] = new Point(a.x + dx, a.y + dy);
  out[i + 1] = new Point(b.x + dx, b.y + dy);
  // The neighbours must stay perpendicular stubs that still point the same way.
  for (const j of [i - 1, i + 1]) {
    if (j < 0 || j + 1 >= pts.length) continue;
    const before = [pts[j + 1]!.x - pts[j]!.x, pts[j + 1]!.y - pts[j]!.y] as const;
    const after = [out[j + 1]!.x - out[j]!.x, out[j + 1]!.y - out[j]!.y] as const;
    if (before[0] * after[0] + before[1] * after[1] <= 0.0) return null;
    if (Math.abs(after[0]) > EPS && Math.abs(after[1]) > EPS) return null;
  }
  return out;
}

/** True if `p` is on the border of `box`, clear of its corners. */
function onSide(p: Point, box: Rect): boolean {
  const onX = Math.abs(p.x - box.left) <= EPS || Math.abs(p.x - box.right) <= EPS;
  const onY = Math.abs(p.y - box.top) <= EPS || Math.abs(p.y - box.bottom) <= EPS;
  if (onX && box.top + PORT_MARGIN <= p.y && p.y <= box.bottom - PORT_MARGIN) return true;
  return onY && box.left + PORT_MARGIN <= p.x && p.x <= box.right - PORT_MARGIN;
}

/** Shift overlapping interior segments of unrelated edges onto separate lanes. */
export function separateLanes(edges: readonly Edge[], routes: Map<Edge, RoutedPath>, nodes: readonly Rect[]): void {
  const links = new Set<string>(edges.map((e) => linkKey(e.source, e.target)));

  const related = (e1: Edge, e2: Edge): boolean => mayShareALine(e1, e2, links);

  const movable: Edge[] = [];
  const points = new Map<Edge, Point[]>();
  for (const edge of edges) {
    const path = routes.get(edge);
    if (path === undefined) continue;
    const pts = [...path.points];
    if (path.kind !== PathKind.POLYLINE || !orthogonal(pts)) continue;
    points.set(edge, pts);
    if (!edge.fixedRoute && pts.length >= 3) movable.push(edge);
  }

  const segments = (edge: Edge): Segment[] => pairs(points.get(edge)!);

  /** Total length `pts` runs on top of edges it may not share a line with. */
  const overlap = (edge: Edge, pts: Point[]): number => {
    let total = 0.0;
    for (const seg of pairs(pts)) {
      for (const other of edges) {
        if (other === edge || !points.has(other) || related(edge, other)) continue;
        total += pySum(segments(other).map((s) => shared(seg, s)).filter((run) => run > MIN_RUN));
      }
    }
    return total;
  };

  const hitsNode = (pts: Point[], i: number): boolean => {
    for (const j of [i - 1, i, i + 1]) {
      if (0 <= j && j < pts.length - 1) {
        for (const n of nodes) if (segmentEnters(pts[j]!, pts[j + 1]!, n)) return true;
      }
    }
    return false;
  };

  const changed = new Set<Edge>();
  // Repeat: a segment may only be able to move once a neighbour has.
  for (let pass = 0; pass < PASSES; pass++) {
    for (const edge of movable) {
      let pts = points.get(edge)!;
      const last = pts.length - 2;
      // Interior segments first; an end segment moves its port, so only if needed.
      const idxs: number[] = [];
      for (let k = 1; k < last; k++) idxs.push(k);
      idxs.push(0, last);
      for (const i of idxs) {
        const current = overlap(edge, pts);
        if (current <= 0.0) break;
        let best: Point[] | null = null;
        let bestOverlap = current - 1.0;
        for (let lane = 1; lane <= MAX_LANES; lane++) {
          for (const offset of [lane * PITCH, -lane * PITCH]) {
            const cand = shifted(pts, i, offset);
            if (cand === null || hitsNode(cand, i)) continue;
            // An end the author anchored stays where it was put.
            if (i === 0 && (edge.sourceAnchor !== null || !onSide(cand[0]!, edge.source.bounds))) continue;
            if (i === last && (edge.targetAnchor !== null || !onSide(cand[cand.length - 1]!, edge.target.bounds))) continue;
            const score = overlap(edge, cand);
            if (score < bestOverlap - 1e-9) {
              best = cand;
              bestOverlap = score;
            }
          }
        }
        if (best !== null) {
          pts = best;
          points.set(edge, best);
          changed.add(edge);
        }
      }
    }
  }

  for (const edge of movable) {
    if (changed.has(edge)) {
      const old = routes.get(edge)!;
      const path = new RoutedPath(old.kind, points.get(edge)!, old.cornerRadius);
      routes.set(edge, path);
      edge.resolvedPath = path;
    }
  }
}
