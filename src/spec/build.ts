/**
 * Stage 3: a normalized spec to a {@link Diagram}.
 *
 * Only the public API is used (`Diagram`, `d.group`, `d.shape`, `d.connect`, `d.caption`),
 * so a spec diagram is exactly what the equivalent script would draw. Declaration order
 * is kept: nodes are created in spec order, and a group (with everything inside it) is
 * opened where its first node appears, since auto-layout breaks ties by declaration order.
 *
 * Importing this module also wires {@link setSpecHooks}: the theme list, the icon lookup
 * and the label-markup check that `validateSpec` needs.
 */
import { Diagram } from "../diagram.js";
import type { Element } from "../elements.js";
import { KeyError, ValueError } from "../errors.js";
import { ShapeLibrary } from "../shapes.js";
import { layout as richLayout } from "../text/rich.js";
import { listThemes } from "../theme.js";
import { ARROW_FLAGS } from "./model.js";
import type { NormEdge, NormGroup, NormNode, NormSpec } from "./validate.js";
import { setSpecHooks } from "./validate.js";

/** The sizes of a normalized node are `PyFloat`s (or plain numbers in hand-written specs). */
function fnum(v: unknown): number {
  return typeof v === "number" ? v : (v as { value: number }).value;
}

setSpecHooks({
  themes: () => listThemes(),
  iconOk: (name) => new ShapeLibrary().hasIcon(name),
  markupError: (text) => {
    if (!text.includes("$")) return null;
    try {
      richLayout(text);
    } catch (exc) {
      // RangeError is checked first and on its own: ValueError and KeyError are
      // structurally identical to RangeError, so a combined check can narrow
      // the remaining branch to `never` (seen once agent_api.ts joined the program).
      if (exc instanceof RangeError) return "maximum recursion depth exceeded";
      if (exc instanceof ValueError || exc instanceof KeyError) return (exc as Error).message;
      throw exc;
    }
    return null;
  },
});

type Item = ["group", NormGroup] | ["node", NormNode];

/** Group id (`null` for the top level) to its nodes and child groups, in order. */
function contents(spec: NormSpec): Map<string | null, Item[]> {
  const groups = new Map(spec.groups.map((g) => [g.id, g] as const));
  const out = new Map<string | null, Item[]>([[null, []]]);
  for (const g of groups.keys()) out.set(g, []);
  const placed = new Set<string>();

  const placeGroup = (gid: string): void => {
    if (placed.has(gid)) return;
    placed.add(gid);
    const g = groups.get(gid)!;
    const parent = g.parent ?? null;
    if (parent !== null) placeGroup(parent);
    out.get(parent)!.push(["group", g]);
  };

  for (const node of spec.nodes) {
    const gid = node.group ?? null;
    if (gid !== null) placeGroup(gid);
    out.get(gid)!.push(["node", node]);
  }
  return out;
}

/** Build the diagram a validated spec (from `validateSpec`) describes. */
export function buildDiagram(spec: NormSpec): Diagram {
  const items = contents(spec);
  const made = new Map<string, Element>();
  const d = new Diagram(spec.title, { theme: spec.theme, layout: spec.layout, direction: spec.direction });

  const emit = (list: Item[]): void => {
    for (const [what, item] of list) {
      if (what === "group") {
        d.group(item.label, { id: item.id }, (g) => {
          made.set(item.id, g);
          emit(items.get(item.id)!);
        });
        continue;
      }
      const shape = d.shape(item.label, {
        width: fnum(item.width),
        height: fnum(item.height),
        kind: item.kind,
        icon: item.icon ?? null,
        id: item.id,
        metadata: item.metadata !== undefined ? new Map(item.metadata) : null,
      });
      if (item.at !== undefined) shape.at(fnum(item.at[0]), fnum(item.at[1]));
      made.set(item.id, shape);
    }
  };

  d.build(() => {
    emit(items.get(null)!);
    for (const e of spec.edges as NormEdge[]) {
      const [head, tail] = ARROW_FLAGS[e.arrow]!;
      d.connect(made.get(e.from), made.get(e.to), {
        label: e.label,
        color: e.color ?? null,
        style: e.style,
        routing: e.routing ?? null,
        arrowHead: head,
        arrowTail: tail,
      });
    }
    if (spec.caption !== undefined) d.caption(spec.caption);
  });
  return d;
}
