/**
 * Visual defect checks on a solved diagram.
 *
 * Tests prove the code runs; these checks look at the picture. Each one counts a
 * kind of defect a reader would see: a label spilling out of its box, a line
 * drawn through a node, two labels on top of each other. {@link auditDiagram} is
 * the entry point.
 */
import { linkKey, mayShareALine } from "./connections.js";
import { PathKind, Point, Rect, RoutedPath, flatten, segmentEnters } from "./geometry.js";
import { edgeBadgeRect, groupTitleRect, nodeLabel } from "./labels.js";
import { pyFormatFixed } from "./py/format.js";

export const AUDIT_EPS = 0.5;

/** Every count `auditDiagram` can report, in display order. */
export const DEFECTS: readonly string[] = [
  "edge_through_node",
  "edge_through_own_endpoint",
  "tangent_arrival",
  "edge_on_edge",
  "edge_through_badge",
  "badge_over_node",
  "badge_over_badge",
  "badge_over_title",
  "edge_through_title",
  "title_overflow",
  "label_overflow",
  "node_overlap",
  "group_overlap",
  "content_clipped",
  "canvas_mostly_empty",
];

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

type Box = [number, number, number, number];

/** Which side of `r` the point `p` lies on (`"W"`, `"E"`, `"N"`, `"S"`), or `null`. */
export function side(p: Point, r: Rect): string | null {
  if (Math.abs(p.x - r.left) <= AUDIT_EPS && r.top - AUDIT_EPS <= p.y && p.y <= r.bottom + AUDIT_EPS) return "W";
  if (Math.abs(p.x - r.right) <= AUDIT_EPS && r.top - AUDIT_EPS <= p.y && p.y <= r.bottom + AUDIT_EPS) return "E";
  if (Math.abs(p.y - r.top) <= AUDIT_EPS && r.left - AUDIT_EPS <= p.x && p.x <= r.right + AUDIT_EPS) return "N";
  if (Math.abs(p.y - r.bottom) <= AUDIT_EPS && r.left - AUDIT_EPS <= p.x && p.x <= r.right + AUDIT_EPS) return "S";
  return null;
}

/**
 * The routing defects of one edge, in the order found.
 *
 * `others` are the boxes of unrelated nodes the path must stay out of.
 */
export function edgeProblems(edge: Any, path: RoutedPath, others: readonly Rect[]): string[] {
  const out: string[] = [];
  const pts = flatten(path);
  if (pts.length < 2) {
    out.push("degenerate");
    return out;
  }
  if (pts.some((p) => [p.x, p.y].some((v) => Number.isNaN(v) || Math.abs(v) === Infinity))) {
    out.push("non_finite");
    return out;
  }
  const segs: [Point, Point][] = [];
  for (let i = 0; i + 1 < pts.length; i++) segs.push([pts[i]!, pts[i + 1]!]);
  const sb: Rect = edge.source.bounds;
  const tb: Rect = edge.target.bounds;
  const nested = sb.intersects(tb) && edge.source !== edge.target;
  if (!nested) {
    if (segs.some(([a, b]) => segmentEnters(a, b, sb) || segmentEnters(a, b, tb))) {
      out.push("edge_through_own_endpoint");
    }
    const fixed = edge.fixedRoute !== undefined ? edge.fixedRoute : edge.manualWaypoints;
    if (path.kind === PathKind.POLYLINE && !(fixed && (!Array.isArray(fixed) || fixed.length > 0))) {
      const last = pts.length - 1;
      for (const [endPt, nxt, box] of [
        [pts[last]!, pts[last - 1]!, tb],
        [pts[0]!, pts[1]!, sb],
      ] as [Point, Point, Rect][]) {
        if (box.width <= 0.0 || box.height <= 0.0) continue; // a point has no side to arrive along
        const s = side(endPt, box);
        const alongEW = Math.abs(nxt.x - endPt.x) <= AUDIT_EPS && Math.abs(nxt.y - endPt.y) > AUDIT_EPS;
        const alongNS = Math.abs(nxt.y - endPt.y) <= AUDIT_EPS && Math.abs(nxt.x - endPt.x) > AUDIT_EPS;
        if (((s === "E" || s === "W") && alongEW) || ((s === "N" || s === "S") && alongNS)) {
          out.push("tangent_arrival");
          break;
        }
      }
    }
  }
  if (segs.some(([a, b]) => others.some((r) => segmentEnters(a, b, r)))) out.push("edge_through_node");
  return out;
}

export function overlap(a: Box, b: Box): boolean {
  return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
}

export function box(r: Rect): Box {
  return [r.left, r.top, r.right, r.bottom];
}

/** Length two axis-aligned segments run on top of each other. */
export function sharedRun(s1: readonly [Point, Point], s2: readonly [Point, Point]): number {
  const [a, b] = s1;
  const [c, d] = s2;
  if (Math.abs(a.y - b.y) <= AUDIT_EPS && Math.abs(c.y - d.y) <= AUDIT_EPS && Math.abs(a.y - c.y) <= AUDIT_EPS) {
    const lo = Math.max(Math.min(a.x, b.x), Math.min(c.x, d.x));
    const hi = Math.min(Math.max(a.x, b.x), Math.max(c.x, d.x));
    return hi - lo;
  }
  if (Math.abs(a.x - b.x) <= AUDIT_EPS && Math.abs(c.x - d.x) <= AUDIT_EPS && Math.abs(a.x - c.x) <= AUDIT_EPS) {
    const lo = Math.max(Math.min(a.y, b.y), Math.min(c.y, d.y));
    const hi = Math.min(Math.max(a.y, b.y), Math.max(c.y, d.y));
    return hi - lo;
  }
  return 0.0;
}

/** True if a label drawn inside `shape` does not fit it at any size. */
export function labelOverflows(shape: Any): boolean {
  if (!shape.label) return false;
  return !nodeLabel(shape).fits;
}

/** One visual defect: its kind (a name in `DEFECTS`) and what it is about. */
export class Finding {
  readonly kind: string;
  readonly detail: string;
  /** Ids of the elements involved, where they have one. */
  readonly ids: readonly string[];

  constructor(kind: string, detail: string, ids: readonly string[] = []) {
    this.kind = kind;
    this.detail = detail;
    this.ids = ids;
    Object.freeze(this);
  }

  toString(): string {
    return `${this.kind}: ${this.detail}`;
  }
}

/** `findings_json` of the agent API: findings (and layout warnings) as `{kind, detail, ids}` records. */
export function findingsJson(
  findings: Iterable<{ kind: string; detail: string; ids?: readonly string[] }>,
  warnings: Iterable<unknown> = [],
): { kind: string; detail: string; ids: string[] }[] {
  const out = [...findings].map((f) => ({ kind: f.kind, detail: f.detail, ids: [...(f.ids ?? [])] }));
  for (const w of warnings) out.push({ kind: "layout_warning", detail: String(w), ids: [] });
  return out;
}

const SPACE = "\\t\\n\\v\\f\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const SPACES = new RegExp(`[${SPACE}]+`, "u");

/** Python `" ".join(s.split())`. */
function squeeze(s: string): string {
  return s.split(SPACES).filter((w) => w !== "").join(" ");
}

function name(el: Any): string {
  let label = squeeze(el.label || "");
  const cps = Array.from(label);
  if (cps.length > 40) label = cps.slice(0, 37).join("") + "...";
  return label ? `'${label}'` : String(el.id ?? "?");
}

function edgeName(edge: Any): string {
  return `${name(edge.source)} -> ${name(edge.target)}`;
}

/** Count the visual defects in `diagram` (solving it first if needed), in first-found order. */
export function auditDiagram(diagram: Any): Map<string, number> {
  const counts = new Map<string, number>();
  for (const f of auditFindings(diagram)) counts.set(f.kind, (counts.get(f.kind) ?? 0) + 1);
  return counts;
}

/** Every visual defect in `diagram`, each named so it can be found and fixed. */
export function auditFindings(diagram: Any): Finding[] {
  diagram.ensureSolved();
  const found: Finding[] = [];

  const add = (kind: string, detail: string, ...elements: Any[]): void => {
    const ids: string[] = [];
    for (const e of elements) {
      const i = e?.id;
      if (i && !ids.includes(String(i))) ids.push(String(i));
    }
    found.push(new Finding(kind, detail, ids));
  };

  // Annotations edges may cross (a caption, a junction point) are not nodes. Nor are free
  // outlines (a path, a polygon, a polyline): they are drawing, laid over one another and
  // written on by design, and only their bounding boxes are known here.
  const shapes: Any[] = (diagram.shapes as Any[]).filter((s) => (s.obstacle ?? true) && !(s.selfPlaced ?? false));
  // A shape holding others is a frame: badges and lines inside it are in place.
  const solid: Any[] = shapes.filter((s) => !(s.children && s.children.length > 0));

  const within = (inner: Any, outer: Any): boolean => {
    let parent = inner.parent ?? null;
    while (parent !== null) {
      if (parent === outer) return true;
      parent = parent.parent ?? null;
    }
    return false;
  };

  const spansInside = (el: Any, outer: Any): boolean => {
    const spans: Any[] = (el.constraints ?? []).filter((c: Any) => (c.type ?? "") === "span");
    return (
      spans.length > 0 &&
      spans.every((c) => [c.target, c.other].every((t) => t === null || t === undefined || within(t, outer)))
    );
  };

  const pinnedIn = (end: Any, shape: Any): boolean => {
    const b: Rect = end.bounds;
    const r: Rect = shape.bounds;
    const c = b.center;
    return b.width <= 0.0 && b.height <= 0.0 && r.left <= c.x && c.x <= r.right && r.top <= c.y && c.y <= r.bottom;
  };

  const flat: [Any, [Point, Point][]][] = [];
  const badges: [Any, Box][] = [];
  for (const edge of diagram.edges as Any[]) {
    const path: RoutedPath | undefined = diagram.routes.get(edge);
    if (path === undefined) {
      add("edge_through_node", `${edgeName(edge)} has no route`, edge.source, edge.target);
      continue;
    }
    const ends = [edge.source, edge.target];
    const others = shapes.filter(
      (s) => !ends.includes(s) && !ends.some((e) => within(e, s) || within(s, e) || pinnedIn(e, s)),
    );
    for (const problem of edgeProblems(edge, path, others.map((s) => s.bounds as Rect))) {
      let detail = edgeName(edge);
      let hit: Any[] = [];
      if (problem === "edge_through_node") {
        const pp = flatten(path);
        const segs: [Point, Point][] = [];
        for (let i = 0; i + 1 < pp.length; i++) segs.push([pp[i]!, pp[i + 1]!]);
        hit = others.filter((s) => segs.some(([a, b]) => segmentEnters(a, b, s.bounds)));
        detail += " crosses " + hit.map(name).join(", ");
      }
      add(problem, detail, edge.source, edge.target, ...(problem === "edge_through_node" ? hit : []));
    }
    const pts = flatten(path);
    const segs: [Point, Point][] = [];
    for (let i = 0; i + 1 < pts.length; i++) segs.push([pts[i]!, pts[i + 1]!]);
    flat.push([edge, segs]);
    const rect = edgeBadgeRect(edge, path as never);
    if (rect !== null) badges.push([edge, box(rect)]);
  }

  const links = new Set<string>(
    (diagram.edges as Any[]).map((e) => linkKey(e.source as object, e.target as object)),
  );
  for (let i = 0; i < flat.length; i++) {
    const [e1, segs1] = flat[i]!;
    for (const [e2, segs2] of flat.slice(i + 1)) {
      if (mayShareALine(e1, e2, links)) continue;
      if (segs1.some((a) => segs2.some((b) => sharedRun(a, b) > 6.0))) {
        add("edge_on_edge", `${edgeName(e1)} runs along ${edgeName(e2)}`, e1.source, e1.target, e2.source, e2.target);
      }
    }
  }

  for (const [edge, bb] of badges) {
    for (const s of solid) {
      if (overlap(bb, box(s.bounds))) {
        add("badge_over_node", `label '${edge.label}' covers ${name(s)}`, edge.source, edge.target, s);
      }
    }
    const inner = new Rect(bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]);
    for (const [other, segs] of flat) {
      // A line under a badge that carries that line's own label is labelled correctly:
      // edges with one label on a shared trunk share the badge.
      if (other === edge || other.label === edge.label) continue;
      if (segs.some(([a, b]) => segmentEnters(a, b, inner, 2.0))) {
        add("edge_through_badge", `${edgeName(other)} crosses label '${edge.label}'`, other.source, other.target, edge.source, edge.target);
      }
    }
  }
  const titles: [Any, Rect][] = [];
  for (const g of diagram.groups as Any[]) {
    const t = groupTitleRect(g);
    if (t !== null) titles.push([g, t]);
  }
  for (const [edge, bb] of badges) {
    for (const [g, t] of titles) {
      if (overlap(bb, box(t))) {
        add("badge_over_title", `label '${edge.label}' covers the title of ${name(g)}`, edge.source, edge.target, g);
      }
    }
  }
  for (const [edge, segs] of flat) {
    for (const [g, t] of titles) {
      if (segs.some(([p, q]) => segmentEnters(p, q, t, 1.0))) {
        add("edge_through_title", `${edgeName(edge)} crosses the title of ${name(g)}`, edge.source, edge.target, g);
      }
    }
  }
  // A title wider than its group runs out over the frame.
  for (const [g, t] of titles) {
    if (t.right > g.bounds.right - 4.0) add("title_overflow", `the title of ${name(g)} is wider than its frame`, g);
  }
  for (let i = 0; i < badges.length; i++) {
    for (let j = i + 1; j < badges.length; j++) {
      if (overlap(badges[i]![1], badges[j]![1])) {
        add(
          "badge_over_badge",
          `labels '${badges[i]![0].label}' and '${badges[j]![0].label}' overlap`,
          badges[i]![0].source, badges[i]![0].target, badges[j]![0].source, badges[j]![0].target,
        );
      }
    }
  }

  for (let i = 0; i < shapes.length; i++) {
    const s1 = shapes[i];
    for (const s2 of shapes.slice(i + 1)) {
      if (within(s1, s2) || within(s2, s1)) continue; // nested on purpose
      if (spansInside(s1, s2) || spansInside(s2, s1)) continue; // a bracket beside shapes nested in the other
      if (overlap(box(s1.bounds), box(s2.bounds))) add("node_overlap", `${name(s1)} overlaps ${name(s2)}`, s1, s2);
    }
  }

  // Two groups, or a group and a node outside it, that cover each other.
  const groups: Any[] = [...diagram.groups];
  for (let i = 0; i < groups.length; i++) {
    const g1 = groups[i];
    for (const g2 of groups.slice(i + 1)) {
      if (!within(g1, g2) && !within(g2, g1) && overlap(box(g1.bounds), box(g2.bounds))) {
        add("group_overlap", `groups ${name(g1)} and ${name(g2)} overlap`, g1, g2);
      }
    }
    for (const s of shapes) {
      if (!within(s, g1) && !spansInside(s, g1) && overlap(box(g1.bounds), box(s.bounds))) {
        add("group_overlap", `${name(s)} overlaps group ${name(g1)} without being in it`, s, g1);
      }
    }
  }

  for (const s of shapes) {
    if (!(s.annotation ?? false) && labelOverflows(s)) {
      add("label_overflow", `the label of ${name(s)} does not fit its shape`, s);
    }
  }

  const extents: Rect[] = [...(diagram.shapes as Any[]).map((s) => s.bounds as Rect), ...(diagram.groups as Any[]).map((g) => g.bounds as Rect)];
  if (extents.length > 0) {
    const right = Math.max(...extents.map((r) => r.right));
    const bottom = Math.max(...extents.map((r) => r.bottom));
    const f0 = (x: number): string => pyFormatFixed(x, 0);
    if (right > diagram.width + AUDIT_EPS || bottom > diagram.height + AUDIT_EPS) {
      add("content_clipped", `content reaches (${f0(right)}, ${f0(bottom)}) on a ${f0(diagram.width)} x ${f0(diagram.height)} canvas`);
    }
    if (right < diagram.width * 0.6 || bottom < diagram.height * 0.6) {
      add("canvas_mostly_empty", `content ends at (${f0(right)}, ${f0(bottom)}) on a ${f0(diagram.width)} x ${f0(diagram.height)} canvas`);
    }
  }
  return found;
}
