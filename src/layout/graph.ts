/**
 * Turn one scope of a diagram (the canvas or a group) into a LayoutGraph.
 *
 * The diagram is duck-typed: anything with `solver.elements` and `edges`
 * works, so this module never imports `diagram`.
 */
import type { Edge } from "../connections.js";
import type { Element } from "../elements.js";
import { Group } from "../groups.js";
import { belowLabelExtent } from "../labels.js";
import { LABEL_BELOW_EXTRA } from "../metrics.js";
import { SOURCE_KEY, LayoutEdge, LayoutGraph, LayoutNode } from "./base.js";
import type { Constraint } from "../elements.js";

export { LABEL_BELOW_EXTRA };

/** Space kept under a below-label before the next element. */
export const BELOW_LABEL_CLEARANCE = 7.6;

/** What the scope helpers read of a diagram. */
export interface ScopeDiagram {
  solver: { elements: Element[] };
  edges: Edge[];
}

/** Direct children of a scope, in declaration order. */
export function scopeChildren(diagram: ScopeDiagram, group: Group | null): Element[] {
  if (group === null) return diagram.solver.elements.filter((e) => e.parent === null);
  return [...group.children];
}

/** The ancestor-or-self of `element` that is a direct child of `group`. */
export function lift(element: Element, group: Group | null): Element | null {
  let current: Element | null = element;
  while (current !== null) {
    if (current.parent === group) return current;
    current = current.parent;
  }
  return null;
}

/** The element's own constraints, excluding the ones auto-layout generated. */
function userConstraints(element: Element): Constraint[] {
  return element.constraints.filter((c) => c.get(SOURCE_KEY) !== "auto");
}

/** True if the author (in code or the layout file) positioned `element`. */
export function isUserPinned(element: Element): boolean {
  return userConstraints(element).length > 0;
}

/** The groups containing `element`, innermost first. */
function ancestors(element: Element): Group[] {
  const chain: Group[] = [];
  let current = element.parent;
  while (current !== null) {
    chain.push(current as Group);
    current = current.parent;
  }
  return chain;
}

/** Ids of `element` and every group containing it. */
function enclosingIds(element: Element): Set<string> {
  return new Set([element.id, ...ancestors(element).map((g) => g.id)]);
}

/**
 * Ids that auto-layout must not move, in one pass over `elements`.
 *
 * An element is pinned when the author positioned it. A group is pinned when
 * a descendant carries a user absolute constraint, or a user relative
 * constraint whose target sits outside that group: auto-placing the group
 * would translate the descendant away from the position it was anchored to.
 */
export function pinnedIds(elements: Element[]): Set<string> {
  const pinned = new Set<string>();
  const enclosingCache = new Map<string, Set<string>>();

  const getEnclosing = (target: Element): Set<string> => {
    let hit = enclosingCache.get(target.id);
    if (hit === undefined) {
      hit = enclosingIds(target);
      enclosingCache.set(target.id, hit);
    }
    return hit;
  };

  for (const el of elements) {
    const user = userConstraints(el);
    if (user.length === 0) {
      if (el.floating) {
        // Placed by the pipeline once everything else is; never a layout node.
        pinned.add(el.id);
      } else if (el.selfPlaced) {
        // Drawn where its own coordinates say (a path, a junction point).
        pinned.add(el.id);
        for (const g of ancestors(el)) pinned.add(g.id);
      }
      continue;
    }
    pinned.add(el.id);
    const anc = ancestors(el);
    if (anc.length === 0) continue;
    if (user.some((c) => c.getItem("type") === "absolute")) {
      for (const g of anc) pinned.add(g.id);
      continue;
    }
    for (const c of user) {
      if (c.getItem("type") !== "relative_dir") continue;
      const inside = getEnclosing(c.getItem("target") as Element);
      for (const g of anc) if (!inside.has(g.id)) pinned.add(g.id);
    }
  }
  return pinned;
}

/** Width and height the element occupies, including a label drawn below it. */
export function nodeSize(element: Element): [number, number] {
  const w = element.bounds.width;
  const h = element.bounds.height;
  if (element instanceof Group) return [w, h];
  const [labelW, labelH] = belowLabelExtent(element as never);
  if (!labelH) return [w, h];
  return [Math.max(w, labelW), h + labelH + BELOW_LABEL_CLEARANCE];
}

/** How far the element sits in from the left of the space `nodeSize` reserves. */
export function nodeInset(element: Element): number {
  return (nodeSize(element)[0] - element.bounds.width) / 2.0;
}

/** Unpinned direct children of `group` and the edges lifted between them. */
export function buildScopeGraph(diagram: ScopeDiagram, group: Group | null, pinned: Set<string>): LayoutGraph {
  const children = scopeChildren(diagram, group);
  const nodes: LayoutNode[] = [];
  children.forEach((c, i) => {
    if (!pinned.has(c.id)) {
      const [w, h] = nodeSize(c);
      nodes.push(new LayoutNode(c.id, w, h, i));
    }
  });
  const free = new Set(nodes.map((n) => n.id));
  const weights = new Map<string, [string, string, number]>();
  for (const edge of diagram.edges) {
    const s = lift(edge.source, group);
    const t = lift(edge.target, group);
    if (s === null || t === null || s === t || !free.has(s.id) || !free.has(t.id)) continue;
    const key = `${s.id}\u0000${t.id}`;
    const hit = weights.get(key);
    if (hit === undefined) weights.set(key, [s.id, t.id, 1]);
    else hit[2] += 1;
  }
  const edges = [...weights.values()].map(([s, t, w]) => new LayoutEdge(s, t, w));
  return new LayoutGraph(nodes, edges);
}
