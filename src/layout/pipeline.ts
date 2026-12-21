/**
 * The ordered steps `Diagram.solve()` runs.
 *
 * 1. Restore pre-layout bounds and drop constraints a previous run generated.
 * 2. Apply layout-file entries as leading absolute constraints.
 * 3. With `layout="auto"`, place unpinned elements scope by scope, deepest
 *    groups first, as absolute constraints tagged `SOURCE_KEY: "auto"`.
 * 4. Run the constraint solver (strict).
 * 5. Recompute group bounds bottom-up and frame negative coordinates.
 * 6. Grow the canvas to fit when auto-layout ran or a layout file supplied a
 *    position, and with `layout="auto"` warn about pins that overlap
 *    auto-placed siblings.
 * 7. Route every edge; the renderer draws these paths.
 *
 * With `layout="manual"` and no layout file this reproduces the original
 * `Diagram.solve()` exactly.
 */
import { EdgeStyle, Routing } from "../connections.js";
import type { Edge } from "../connections.js";
import { ConstraintSolver } from "../constraints.js";
import { itemsBbox } from "../drawing.js";
import { AbsoluteConstraint } from "../elements.js";
import type { Element } from "../elements.js";
import { Anchor, PathKind, Point, Rect, RoutedPath, pyStrRepr } from "../geometry.js";
import { Group } from "../groups.js";
import {
  GROUP_TITLE_INSET,
  badgeSize,
  edgeBadgeRect,
  groupTitleRect,
  nodeLabel,
} from "../labels.js";
import { pyRound, pySum } from "../py/format.js";
import { EdgeRouter, RoutingScene, pathCollides } from "../router.js";
import { resolveNodeStyle } from "../style.js";
import { placeBadges } from "./badges.js";
import { SOURCE_KEY, warnLayout } from "./base.js";
import type { LayoutDiagram, LayoutState } from "./base.js";
import { buildScopeGraph, lift, nodeInset, pinnedIds, scopeChildren } from "./graph.js";
import { separateLanes } from "./lanes.js";
import { LayeredLayout } from "./layered.js";
import { applyEntries, parseLayoutText } from "./sidecar.js";

export const FRAME_X = 60.0;
export const FRAME_Y = 80.0;
/** Smallest trailing margin a fitted canvas keeps, however close content starts to the origin. */
export const FIT_MARGIN_MIN = 24.0;
/** Clear space kept on each side of an edge badge between two ranks. */
export const BADGE_MARGIN = 12.0;

/** Resolve an edge's effective style: the edge's own setting, else the diagram's, else orthogonal / 0 px corner / 15 px clearance. */
export function resolveEdgeStyle(edge: Edge, diagram: LayoutDiagram): EdgeStyle {
  // Private fields hold the edge's own setting (`null` = inherit); bracket access reads them.
  // 1. Routing
  let effRouting: Routing | string;
  const ownRouting = edge["_routing"] as Routing | null;
  const ownRadius = edge["_cornerRadius"] as number | null;
  const ownClearance = edge["_clearance"] as number | null;
  if (ownRouting !== null) effRouting = ownRouting;
  else if (diagram.routing !== undefined && diagram.routing !== null) effRouting = diagram.routing;
  else effRouting = Routing.ORTHOGONAL;

  // 2. Corner radius (null = inherit, 0.0 = explicit sharp)
  let effCr: number;
  if (ownRadius !== null) effCr = ownRadius;
  else if (diagram.cornerRadius !== undefined && diagram.cornerRadius !== null) effCr = diagram.cornerRadius;
  else effCr = 0.0;

  // 3. Clearance (null = inherit)
  let effClearance: number;
  if (ownClearance !== null) effClearance = ownClearance;
  else if (diagram.clearance !== undefined && diagram.clearance !== null) effClearance = diagram.clearance;
  else effClearance = 15.0;

  return new EdgeStyle(effRouting as Routing, Number(effCr), Number(effClearance));
}

/** Position every element and route every edge of `diagram`. */
export function runLayout(diagram: LayoutDiagram): void {
  const elements = diagram.solver.allElements();
  reset(diagram, elements);
  for (const el of elements) el.prepare();
  growToFitLabels(elements, diagram.fitLabels ?? true);
  applyLayoutFile(diagram, elements);
  let autoIds = new Set<string>();
  if (diagram.layout === "auto") autoIds = autoPlace(diagram, elements);
  diagram.solver.solve();
  const groups = deepestFirst(diagram.groups);
  snapToGrid(elements, Number(diagram.grid || 0.0));
  refreshGroupBounds(groups);

  // 1. Build Scene & Route Edges
  let scene = RoutingScene.build(elements, new Rect(0.0, 0.0, diagram.width, diagram.height));
  const edgeRouter = new EdgeRouter();
  const styles = new Map<Edge, EdgeStyle>();
  for (const edge of diagram.edges) styles.set(edge, resolveEdgeStyle(edge, diagram));
  const offsets = spreadPorts(diagram.edges, styles, edgeRouter, scene);
  for (const [k, v] of explicitAnchors(diagram.edges, offsets)) offsets.set(k, v);
  scene = scene.withAnchorOffsets(offsets);
  const routes = new Map<Edge, RoutedPath>();
  for (const edge of diagram.edges) {
    const style = styles.get(edge)!;
    let path: RoutedPath;
    if (edge.manualWaypoints !== null && edge.manualWaypoints.length > 0) {
      path = new RoutedPath(PathKind.POLYLINE, edge.manualWaypoints, style.cornerRadius);
    } else {
      path = edgeRouter.route(edge, scene, style);
      if (style.routing !== Routing.DIRECT && !edge.fixedRoute && pathCollides(edge, path, scene)) {
        warnLayout(
          `edge ${pyStrRepr(edge.source.label)} -> ${pyStrRepr(edge.target.label)} could not be ` +
            "routed clear of other elements; move them apart or set ports",
        );
      }
    }
    edge.resolvedPath = path;
    edge.resolvedStyle = style;
    routes.set(edge, path);
  }
  // Shapes lines and badges must stay off: not annotations, not frames around others.
  const isSolid = (s: Element): boolean => s.obstacle !== false && !((s as { children?: unknown[] }).children?.length);
  const solid = diagram.shapes.filter(isSolid).map((s) => s.bounds);
  separateLanes(diagram.edges, routes, solid);
  diagram.routes = routes;

  // 2. Frame & Grow Canvas
  frame(elements, groups, routes);
  placeFloating(diagram, elements, routes);
  frame(elements, groups, routes, true); // a caption wider than the drawing
  if (diagram.pixelSnap) snapToPixels(elements, diagram.edges, routes);
  const keepClear = diagram.shapes.filter(isSolid).map((s) => s.bounds);
  for (const g of diagram.groups) {
    const t = groupTitleRect(g);
    if (t !== null) keepClear.push(t);
  }
  placeBadges(diagram.edges, routes, keepClear);
  growCanvas(diagram, elements, routes);
  const state = diagram.layoutState!;
  state.grownSize = [diagram.width, diagram.height];
  state.solved = new Map(elements.map((el) => [el, [el.width, el.height] as [number, number]]));
  if (diagram.layout === "auto") warnPinnedOverlaps(diagram, elements, autoIds);
}

/**
 * Enlarge shapes whose inside label cannot fit even at the smallest size.
 *
 * A label must never spill out of its box. Growing happens before placement,
 * so relative constraints and auto-layout see the final size.
 */
function growToFitLabels(elements: Element[], dflt = true): void {
  for (const el of elements) {
    if (el instanceof Group || !el.label) continue;
    const wanted = (el as { fitLabel?: boolean | null }).fitLabel ?? null;
    if (!(wanted === null ? dflt : wanted)) continue;
    const label = nodeLabel(el as never);
    if (label.fits) continue;
    const b = el.bounds;
    const w = Math.max(b.width, label.neededWidth);
    let h = Math.max(b.height, label.neededHeight);
    // Widening changes how the text wraps; settle the height for the new width.
    el.bounds = new Rect(b.x, b.y, w, h);
    const again = nodeLabel(el as never);
    h = !again.fits ? Math.max(h, again.neededHeight) : h;
    el.bounds = new Rect(b.x, b.y, w, h);
    el.width = w;
    el.height = h;
  }
}

/** Port offsets for ends attached at a fraction of their side (`box.anchor(...)`). */
function explicitAnchors(
  edges: readonly Edge[],
  spread: Map<Edge, [number, number]>,
): Map<Edge, [number, number]> {
  const out = new Map<Edge, [number, number]>();
  for (const edge of edges) {
    if (edge.sourceAnchor === null && edge.targetAnchor === null) continue;
    const current: number[] = [...(spread.get(edge) ?? [0.0, 0.0])];
    const ends: Array<[Element, string | null, number | null]> = [
      [edge.source, edge.sourcePort, edge.sourceAnchor],
      [edge.target, edge.targetPort, edge.targetAnchor],
    ];
    ends.forEach(([el, port, fraction], i) => {
      if (fraction === null || port === null) return;
      const horizontalSide = port === "north" || port === "south";
      const length = horizontalSide ? el.bounds.width : el.bounds.height;
      current[i] = (fraction - 0.5) * length;
    });
    out.set(edge, [current[0]!, current[1]!]);
  }
  return out;
}

/** Move every shape's top-left corner to the nearest grid point. */
function snapToGrid(elements: Element[], grid: number): void {
  if (grid <= 0.0) return;
  for (const el of elements) {
    if (el instanceof Group || el.floating) continue;
    const b = el.bounds;
    el.translate(pyRound(b.x / grid) * grid - b.x, pyRound(b.y / grid) * grid - b.y);
  }
}

/** What self-drawing elements really cover, where that is more than their bounds (a solid's label underneath it, say). */
function drawnExtents(diagram: LayoutDiagram, elements: Element[]): Rect[] {
  const out: Rect[] = [];
  const theme = diagram.theme ?? null;
  if (theme === null) return out;
  for (const el of elements) {
    if (el instanceof Group) continue;
    const box = itemsBbox(el.draw(resolveNodeStyle(theme, el as never), theme) ?? []);
    if (box !== null) out.push(box);
  }
  return out;
}

/** Centre each unpositioned caption under everything else. */
function placeFloating(diagram: LayoutDiagram, elements: Element[], routes: Map<Edge, RoutedPath>): void {
  const floating = elements.filter((e) => e.floating);
  if (floating.length === 0) return;
  const rest = elements.filter((e) => !e.floating);
  const boxes: Rect[] = rest.filter((e) => e.parent === null).map((e) => e.bounds);
  boxes.push(...drawnExtents(diagram, rest));
  for (const path of routes.values()) boxes.push(path.bbox());
  if (boxes.length === 0) return;
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.right));
  let bottom = Math.max(...boxes.map((b) => b.bottom));
  for (const el of floating) {
    const gap = Number((el as { gap?: number }).gap ?? 24.0);
    el.translate((left + right) / 2.0 - el.bounds.width / 2.0 - el.bounds.x, bottom + gap - el.bounds.y);
    bottom = el.bounds.bottom;
  }
}

/**
 * Shift port anchors so incoming and outgoing edges on one side do not overlap.
 *
 * Edges leaving a side keep sharing one anchor (a fan-out trunk reads well),
 * and so do edges arriving at it. When a side carries both, the two sets are
 * moved to a third and two thirds of the way along it, ordered by where their
 * other ends lie so the lines do not cross.
 */
function spreadPorts(
  edges: readonly Edge[],
  styles: Map<Edge, EdgeStyle>,
  router: EdgeRouter,
  scene: RoutingScene,
): Map<Edge, [number, number]> {
  type Member = [number, Edge, Point];
  interface Side {
    element: Element;
    port: string;
    roles: Map<string, Member[]>;
  }
  // (element, port) -> role -> [(edge index, edge, other end's centre)]
  const sides = new Map<string, Side>();
  const sideKey = new Map<Element, number>();
  const keyOf = (el: Element, port: string): string => {
    let n = sideKey.get(el);
    if (n === undefined) {
      n = sideKey.size;
      sideKey.set(el, n);
    }
    return `${n}|${port}`;
  };
  const side = (el: Element, port: string): Side => {
    const k = keyOf(el, port);
    let s = sides.get(k);
    if (s === undefined) {
      s = { element: el, port, roles: new Map() };
      sides.set(k, s);
    }
    return s;
  };
  const ports = new Map<Edge, [string, string]>();
  edges.forEach((edge, idx) => {
    if (edge.fixedRoute || edge.source === edge.target) return;
    const obstacles = scene.obstaclesFor(edge, 0.0);
    const [sp, tp] = router.resolvePorts(edge, obstacles, styles.get(edge)!);
    ports.set(edge, [sp, tp]);
    const out = side(edge.source, sp).roles;
    if (!out.has("out")) out.set("out", []);
    out.get("out")!.push([idx, edge, edge.target.bounds.center]);
    const inn = side(edge.target, tp).roles;
    if (!inn.has("in")) inn.set("in", []);
    inn.get("in")!.push([idx, edge, edge.source.bounds.center]);
  });

  const offsets = new Map<Edge, number[]>();
  for (const { element, port, roles } of sides.values()) {
    if (roles.size < 2) continue;
    const horizontalSide = port === "north" || port === "south";
    const length = horizontalSide ? element.bounds.width : element.bounds.height;

    /**
     * Where the edge's other end sits along this side's axis.
     *
     * Counts a shift already given to that end, so the two ends of an
     * edge are moved the same way and the edge stays straight.
     */
    const farEnd = (role: string, edge: Edge, centre: Point): number => {
      const otherPort = ports.get(edge)![role === "out" ? 1 : 0];
      let along = horizontalSide ? centre.x : centre.y;
      if ((otherPort === "north" || otherPort === "south") === horizontalSide) {
        along += (offsets.get(edge) ?? [0.0, 0.0])[role === "out" ? 1 : 0]!;
      }
      return along;
    };

    const sortKey = (role: string): [number, number] => {
      const members = roles.get(role)!;
      const along = members.map(([, e, c]) => farEnd(role, e, c));
      return [pyRound(pySum(along) / along.length, 6), Math.min(...members.map(([i]) => i))];
    };

    // Keys are computed once per role, in insertion order, as Python's sorted() does.
    const keyed = [...roles.keys()].map((role) => ({ role, key: sortKey(role) }));
    keyed.sort((a, b) => (a.key[0] !== b.key[0] ? (a.key[0] < b.key[0] ? -1 : 1) : a.key[1] - b.key[1]));
    keyed.forEach(({ role }, slot) => {
      const shift = ((slot === 0 ? -1.0 : 1.0) * length) / 6.0;
      for (const [, edge] of roles.get(role)!) {
        let v = offsets.get(edge);
        if (v === undefined) {
          v = [0.0, 0.0];
          offsets.set(edge, v);
        }
        v[role === "out" ? 0 : 1] = shift;
      }
    });
  }
  const out = new Map<Edge, [number, number]>();
  for (const [e, v] of offsets) out.set(e, [v[0]!, v[1]!]);
  return out;
}

function reset(diagram: LayoutDiagram, elements: Element[]): void {
  let state = diagram.layoutState;
  if (state === null || state === undefined) {
    const size: [number, number] = [diagram.width, diagram.height];
    state = { bounds: new Map(), solved: new Map(), baseSize: size, grownSize: [...size] };
    diagram.layoutState = state;
  } else {
    const current: [number, number] = [diagram.width, diagram.height];
    if (current[0] === state.grownSize[0] && current[1] === state.grownSize[1]) {
      // Nothing but the pipeline's own last growth changed the size; undo it.
      [diagram.width, diagram.height] = state.baseSize;
    } else {
      // The user set width/height since the last solve; treat that as new,
      // and stop fitting an axis they have now sized themselves.
      if (current[0] !== state.grownSize[0]) diagram.fitWidth = false;
      if (current[1] !== state.grownSize[1]) diagram.fitHeight = false;
      state.baseSize = current;
    }
  }
  for (const el of elements) {
    const saved = state.bounds.get(el);
    if (saved === undefined) {
      state.bounds.set(el, [el, el.bounds, el.width, el.height]);
    } else {
      let [, base, width, height] = saved;
      const left = state.solved.get(el);
      if (left !== undefined && !(el instanceof Group) && (el.width !== left[0] || el.height !== left[1])) {
        // The user resized the element since the last solve; keep that.
        width = el.width;
        height = el.height;
        base = new Rect(base.x, base.y, width, height);
        state.bounds.set(el, [el, base, width, height]);
      }
      el.bounds = base;
      el.width = width;
      el.height = height;
    }
    el.constraints = el.constraints.filter((c) => !c.has(SOURCE_KEY));
  }
}

function applyLayoutFile(diagram: LayoutDiagram, elements: Element[]): boolean {
  let entries = diagram.layoutEntries ?? null;
  if (entries === null) {
    const path = diagram.layoutFile ?? null;
    if (path === null || !diagram.readLayoutFile) return false;
    const text = diagram.readLayoutFile(path);
    entries = text === null ? new Map() : parseLayoutText(text, path);
  }
  return applyEntries(elements, entries) > 0;
}

function deepestFirst(groups: Group[]): Group[] {
  const depth = (g: Group): number => {
    let d = 0;
    let cur = g.parent;
    while (cur !== null) {
      d += 1;
      cur = cur.parent;
    }
    return d;
  };
  const keyed = groups.map((g) => ({ g, d: depth(g) }));
  keyed.sort((a, b) => b.d - a.d);
  return keyed.map((k) => k.g);
}

function autoConstraint(x: number, y: number): AbsoluteConstraint {
  return new AbsoluteConstraint({ x, y, anchor: Anchor.TOP_LEFT, layoutSource: "auto" });
}

function place(diagram: LayoutDiagram, group: Group | null, pinned: Set<string>, engine: LayeredLayout, origin: Point): Set<string> {
  const graph = buildScopeGraph(diagram, group, pinned);
  if (diagram.direction === "LR") {
    // A badge sits in the gap between two ranks; make the gap wide enough.
    const free = new Set(graph.nodes.map((n) => n.id));
    let widest = 0.0;
    for (const edge of diagram.edges) {
      if (!edge.label) continue;
      const s = lift(edge.source, group);
      const t = lift(edge.target, group);
      if (s !== null && t !== null && s !== t && free.has(s.id) && free.has(t.id)) {
        widest = Math.max(widest, badgeSize(edge.label)[0]);
      }
    }
    if (widest + BADGE_MARGIN * 2.0 > engine.rankGap) {
      engine = new LayeredLayout({
        direction: engine.direction,
        rankGap: widest + BADGE_MARGIN * 2.0,
        nodeGap: engine.nodeGap,
        sweeps: engine.sweeps,
      });
    }
  }
  const positions = engine.arrange(graph);
  for (const child of scopeChildren(diagram, group)) {
    const pos = positions.get(child.id);
    if (pos !== undefined) {
      child.constraints.push(autoConstraint(origin.x + pos.x + nodeInset(child), origin.y + pos.y));
    }
  }
  return new Set(positions.keys());
}

function autoPlace(diagram: LayoutDiagram, elements: Element[]): Set<string> {
  const engine = new LayeredLayout({ direction: diagram.direction, rankGap: diagram.rankGap, nodeGap: diagram.nodeGap });
  const pinned = pinnedIds(elements);
  const placed = new Set<string>();
  for (const group of deepestFirst(diagram.groups)) {
    if (group.children.length === 0) continue;
    const origin = new Point(group.padding, group.padding + group.headerHeight);
    for (const id of place(diagram, group, pinned, engine, origin)) placed.add(id);
    if (pinned.has(group.id)) {
      // A pinned group is not a node in its parent's graph, so no size
      // estimate is needed -- and its descendants may reference elements
      // outside it, which a group-local solve cannot resolve.
      continue;
    }
    // Estimate this group's size for its parent scope. Every constraint in
    // an unpinned group resolves within it, so the estimate is complete;
    // the global solve below stays authoritative.
    const local = new ConstraintSolver();
    local.add(group);
    local.solve(false);
    group.calculateBounds();
  }
  for (const id of place(diagram, null, pinned, engine, new Point(FRAME_X, FRAME_Y))) placed.add(id);
  return placed;
}

/** Recompute auto-sized groups, deepest first, widening any too narrow for its title. */
function refreshGroupBounds(groups: Group[]): void {
  for (const g of groups) {
    if (g.isAutoSized && g.children.length > 0) {
      const b = g.calculateBounds();
      const title = groupTitleRect(g);
      if (title !== null && ((g as { fitTitle?: boolean }).fitTitle ?? true)) {
        const extra = title.width + 2.0 * GROUP_TITLE_INSET - b.width;
        if (extra > 0.0) {
          g.bounds = new Rect(b.x - extra / 2.0, b.y, b.width + extra, b.height);
          g.width = g.bounds.width;
        }
      }
    }
  }
}

/**
 * Translate the canvas when content or routes have negative or tight coordinates.
 *
 * Floating elements (captions) are placed after the first framing; pass
 * `floating = true` to frame again with them included.
 */
function frame(elements: Element[], groups: Group[], routes: Map<Edge, RoutedPath>, floating = false): void {
  const roots = elements.filter((e) => e.parent === null && (floating || !e.floating));
  if (roots.length === 0 && routes.size === 0) return;

  // Check minimum coordinates across elements and routes
  const minsX: number[] = roots.map((e) => e.bounds.x);
  const minsY: number[] = roots.map((e) => e.bounds.y);
  for (const path of routes.values()) {
    const bb = path.bbox();
    minsX.push(bb.x);
    minsY.push(bb.y);
  }

  const minX = minsX.length > 0 ? Math.min(...minsX) : 0.0;
  const minY = minsY.length > 0 ? Math.min(...minsY) : 0.0;

  const offsetX = minX < 0.0 ? Math.max(0.0, -minX + FRAME_X) : 0.0;
  const offsetY = minY < 0.0 ? Math.max(0.0, -minY + FRAME_Y) : 0.0;

  if (offsetX > 0.0 || offsetY > 0.0) {
    for (const r of roots) r.translate(offsetX, offsetY);
    refreshGroupBounds(groups);
    for (const [k, path] of [...routes]) {
      const shifted = path.translate(offsetX, offsetY);
      routes.set(k, shifted);
      k.resolvedPath = shifted;
    }
  }
}

/** Round every bound and route point to a whole pixel. */
function snapToPixels(elements: Element[], edges: readonly Edge[], routes: Map<Edge, RoutedPath>): void {
  const px = (value: number): number => Math.floor(value + 0.5);
  for (const el of elements) {
    const b = el.bounds;
    const left = px(b.x);
    const top = px(b.y);
    el.bounds = new Rect(left, top, px(b.right) - left, px(b.bottom) - top);
  }
  for (const edge of edges) {
    const path = routes.get(edge);
    if (path === undefined) continue;
    const snapped = new RoutedPath(path.kind, path.points.map((p) => new Point(px(p.x), px(p.y))), path.cornerRadius);
    routes.set(edge, snapped);
    edge.resolvedPath = snapped;
  }
}

/**
 * Size the canvas to the content.
 *
 * An axis the user sized is a minimum: it grows when content would be clipped
 * and is otherwise left alone. An axis left unset is fitted, with a trailing
 * margin that mirrors the leading one so the content sits evenly in the frame.
 */
function growCanvas(diagram: LayoutDiagram, elements: Element[], routes: Map<Edge, RoutedPath>): void {
  const roots = elements.filter((e) => e.parent === null);
  const boxes: Rect[] = roots.map((e) => e.bounds);
  boxes.push(...drawnExtents(diagram, elements));
  for (const [key, path] of routes) {
    boxes.push(path.bbox());
    const badge = edgeBadgeRect(key, path);
    if (badge !== null) boxes.push(badge);
  }
  if (boxes.length === 0) return;

  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.right));
  const bottom = Math.max(...boxes.map((b) => b.bottom));
  if (diagram.fitWidth) {
    diagram.width = Math.ceil(right + Math.min(Math.max(left, FIT_MARGIN_MIN), FRAME_X));
  } else {
    diagram.width = Math.max(diagram.width, right + FRAME_X);
  }
  if (diagram.fitHeight) {
    diagram.height = Math.ceil(bottom + Math.min(Math.max(top, FIT_MARGIN_MIN), FRAME_Y));
  } else {
    diagram.height = Math.max(diagram.height, bottom + FRAME_Y);
  }
}

function warnPinnedOverlaps(diagram: LayoutDiagram, elements: Element[], autoIds: Set<string>): void {
  const scopes: Array<Group | null> = [null, ...elements.filter((e): e is Group => e instanceof Group)];
  for (const scope of scopes) {
    const siblings = scopeChildren(diagram, scope);
    const auto = siblings.filter((s) => autoIds.has(s.id));
    const fixed = siblings.filter((s) => !autoIds.has(s.id));
    for (const p of fixed) {
      for (const a of auto) {
        if (p.bounds.intersects(a.bounds)) {
          warnLayout(
            `pinned ${pyStrRepr(p.label)} overlaps auto-placed ${pyStrRepr(a.label)}; ` +
              "move the pin or give both explicit positions",
          );
        }
      }
    }
  }
}

export type { LayoutState };
