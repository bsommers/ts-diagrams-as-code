/**
 * Choose where each edge's label badge sits along its route.
 *
 * A badge starts at the midpoint of its edge. If that spot covers a node, another
 * badge, or another edge's line, the badge slides along its own route to the
 * nearest spot that is clear. If no spot is clear it is wrapped onto two or three
 * lines, or set just beside its line, and tried again; failing that it takes the
 * spot with the fewest conflicts.
 * Edges that carry the same label along a shared trunk get one badge between
 * them. The edge geometry is never changed.
 */
import type { Edge } from "../connections.js";
import { Point, Rect, flatten, segmentEnters } from "../geometry.js";
import type { RoutedPath } from "../geometry.js";
import { BADGE_FONT_SIZE, badgeBlock, edgeBadgeRect, metaGet } from "../labels.js";
import { pyHypot } from "../py/math.js";
import { pySum } from "../py/format.js";

/** Distance between candidate positions along a route. */
export const STEP = 6.0;
/** Clear space kept between two badges, and between a badge and a node. */
export const GAP = 3.0;
export const NODE_COST = 100.0;
export const BADGE_COST = 100.0;
export const LINE_COST = 30.0;
/** Cost per pixel moved away from the midpoint; breaks ties toward the middle. */
export const DRIFT_COST = 0.02;
/** Cost of each extra line of wrapping; an unwrapped badge wins when equally clear. */
export const WRAP_COST = 1.0;
/** Cost of sitting beside the line instead of on it. */
export const BESIDE_COST = 8.0;
/** Fractions of the unwrapped text width to wrap at: about two lines, then three. */
export const WRAP_FRACTIONS = [0.6, 0.42] as const;

type Segment = [Point, Point];
type Sample = [Point, number, number];

/** (point, unit normal x, unit normal y) every `STEP` along a polyline, ends excluded. */
function samples(points: readonly Point[]): Sample[] {
  const out: Sample[] = [];
  let carry = STEP;
  for (let k = 0; k + 1 < points.length; k++) {
    const a = points[k]!;
    const b = points[k + 1]!;
    const length = pyHypot(b.x - a.x, b.y - a.y);
    if (length <= 0.0) continue;
    const nx = -(b.y - a.y) / length;
    const ny = (b.x - a.x) / length;
    let at = carry;
    while (at < length) {
      const t = at / length;
      out.push([new Point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t), nx, ny]);
      at += STEP;
    }
    carry = at - length;
  }
  return out;
}

function overlaps(a: Rect, b: Rect, gap = 0.0): boolean {
  return a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
}

function onRoute(p: Point, pts: readonly Point[], tol = 1.0): boolean {
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k]!;
    const b = pts[k + 1]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length2 = dx * dx + dy * dy;
    const t = length2 === 0.0 ? 0.0 : Math.max(0.0, Math.min(1.0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2));
    if (pyHypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t)) <= tol) return true;
  }
  return false;
}

/** Text widths to try: unwrapped, then about two and three lines. */
function wrapWidths(edge: Edge): Array<number | null> {
  const fs = metaGet(edge.metadata, "font_size");
  const block = badgeBlock(edge.label, fs === undefined ? BADGE_FONT_SIZE : Number(fs));
  if (block.lines.length > 1 || !edge.label.trim().includes(" ")) return [null];
  return [null, ...WRAP_FRACTIONS.map((fraction) => block.width * fraction)];
}

type Best = [number, Point, number | null, Rect];

/** Set the badge position, wrap width and sharing of every labelled edge. */
export function placeBadges(edges: readonly Edge[], routes: Map<Edge, RoutedPath>, nodes: readonly Rect[]): void {
  const lines = new Map<Edge, Segment[]>();
  const labelled: Array<[number, number, Edge, RoutedPath, Point[]]> = [];
  edges.forEach((edge, index) => {
    edge.labelAnchor = null;
    edge.labelWrap = null;
    edge.labelOwner = null;
    const path = routes.get(edge);
    if (path === undefined) return;
    const pts = flatten(path);
    const segs: Segment[] = [];
    for (let k = 0; k + 1 < pts.length; k++) segs.push([pts[k]!, pts[k + 1]!]);
    lines.set(edge, segs);
    if (edge.label && pts.length >= 2) {
      const length = pySum(segs.map(([a, b]) => pyHypot(b.x - a.x, b.y - a.y)));
      labelled.push([length, index, edge, path, pts]);
    }
  });

  const placed: Array<[Edge, Rect]> = [];
  // Shortest routes first: they have the fewest places to go.
  const sorted = [...labelled].sort((x, y) => (x[0] !== y[0] ? (x[0] < y[0] ? -1 : 1) : x[1] - y[1]));
  for (const [, , edge, path, pts] of sorted) {
    // One badge serves every edge that carries the same label along a trunk.
    let owner: Edge | null = null;
    for (const [o, r] of placed) {
      if (o.label === edge.label && onRoute(new Point(r.x + r.width / 2.0, r.y + r.height / 2.0), pts)) {
        owner = o;
        break;
      }
    }
    if (owner !== null) {
      edge.labelOwner = owner;
      continue;
    }

    // Lines that carry the same label may run under the badge: they share it.
    const others: Segment[][] = [];
    for (const [other, segs] of lines) if (other !== edge && other.label !== edge.label) others.push(segs);
    const candidates = samples(pts);
    let best: Best | null = null;
    const widths = wrapWidths(edge);
    for (let penalty = 0; penalty < widths.length; penalty++) {
      const wrap = widths[penalty]!;
      edge.labelAnchor = null;
      edge.labelWrap = wrap;
      const home = edgeBadgeRect(edge, path);
      if (home === null) throw new Error("badge rect missing");
      const w = home.width;
      const h = home.height;
      const hx = home.x + w / 2.0;
      const hy = home.y + h / 2.0;

      const cost = (x: number, y: number): number => {
        const rect = new Rect(x - w / 2.0, y - h / 2.0, w, h);
        const clear = new Rect(rect.x - GAP, rect.y - GAP, w + 2.0 * GAP, h + 2.0 * GAP);
        let total = NODE_COST * nodes.filter((n) => overlaps(rect, n)).length;
        total += BADGE_COST * placed.filter(([, b]) => overlaps(rect, b, GAP)).length;
        total +=
          LINE_COST * others.filter((segs) => segs.some(([a, b]) => segmentEnters(a, b, clear, 0.0))).length;
        return total + WRAP_COST * penalty + DRIFT_COST * pyHypot(x - hx, y - hy);
      };

      const consider = (cand: Point, extra = 0.0): void => {
        const c = cost(cand.x, cand.y) + extra;
        if (best === null || c < best[0] - 1e-9) {
          best = [c, cand, wrap, new Rect(cand.x - w / 2.0, cand.y - h / 2.0, w, h)];
        }
      };

      consider(new Point(hx, hy));
      for (const [cand] of candidates) consider(cand);
      if (best !== null && (best as Best)[0] < LINE_COST) break;
      // Nothing on the line is clear: try just beside it.
      for (const [cand, nx, ny] of candidates) {
        const reach = (Math.abs(nx) * w) / 2.0 + (Math.abs(ny) * h) / 2.0 + GAP + 1.0;
        for (const side of [-1.0, 1.0]) {
          consider(new Point(cand.x + side * nx * reach, cand.y + side * ny * reach), BESIDE_COST);
        }
      }
      if (best !== null && (best as Best)[0] < LINE_COST) break;
    }
    const fin = best as Best | null;
    if (fin === null) throw new Error("no badge position");
    edge.labelAnchor = fin[1];
    edge.labelWrap = fin[2];
    placed.push([edge, fin[3]]);
  }
}
