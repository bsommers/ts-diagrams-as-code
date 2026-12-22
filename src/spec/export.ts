/**
 * The reverse direction: a `Diagram` to a compact spec, and spec compaction.
 *
 * {@link toSpec} covers exactly what spec version 1 can say: boxes and the other built-in
 * node kinds, nested groups, edges between nodes or groups with a label, line style, colour,
 * routing and arrow ends, absolute `.at()` pins and one caption. Anything else (free text,
 * drawing primitives, relative placement, ports, waypoints, custom arrowheads, group styles)
 * throws `ValueError` naming it, rather than being dropped silently. Diagram-wide tuning
 * (gaps, default routing, theme overrides, fixed canvas size) is not part of the spec and is
 * not exported.
 *
 * Results are plain objects in the Python key order; `width`, `height` and `at` are `PyFloat`s,
 * so `dumps` prints them like Python floats.
 */
import type { Edge } from "../connections.js";
import { Shape } from "../elements.js";
import { ValueError } from "../errors.js";
import { Anchor, pyStrRepr } from "../geometry.js";
import { Group } from "../groups.js";
import { Caption } from "../primitives.js";
import { listThemes } from "../theme.js";
import * as m from "./model.js";
import { PyFloat } from "./pyvalue.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
export type Dict = Record<string, any>;

const GROUP_DEFAULTS = { padding: 25.0, headerHeight: 35.0 };

function fval(v: unknown): unknown {
  return v instanceof PyFloat ? v.value : v;
}

/** Python `==` between two decoded values (a `PyFloat` equals the number it holds). */
function same(a: unknown, b: unknown): boolean {
  return fval(a) === fval(b);
}

/** A normalized spec with every value equal to its default left out. */
export function compact(spec: Dict): Dict {
  const out: Dict = { version: spec["version"] };
  for (const [key, dflt] of Object.entries(m.ROOT_DEFAULTS)) {
    const v = key in spec ? spec[key] : dflt;
    if (!same(v, dflt)) out[key] = spec[key];
  }
  if (spec["caption"]) out["caption"] = spec["caption"];
  if (spec["groups"] && spec["groups"].length > 0) {
    out["groups"] = (spec["groups"] as Dict[]).map((g) => {
      const r: Dict = {};
      for (const [k, v] of Object.entries(g)) if (!(k === "label" && v === g["id"])) r[k] = v;
      return r;
    });
  }
  out["nodes"] = (spec["nodes"] as Dict[]).map((n) => {
    const r: Dict = {};
    for (const [k, v] of Object.entries(n)) {
      const has = Object.prototype.hasOwnProperty.call(m.NODE_DEFAULTS, k);
      if (!((has && same((m.NODE_DEFAULTS as Dict)[k], v)) || (k === "label" && v === n["id"]))) r[k] = v;
    }
    return r;
  });
  if (spec["edges"] && spec["edges"].length > 0) {
    out["edges"] = (spec["edges"] as Dict[]).map((e) => {
      const r: Dict = {};
      for (const [k, v] of Object.entries(e)) {
        const has = Object.prototype.hasOwnProperty.call(m.EDGE_DEFAULTS, k);
        if (!(has && same((m.EDGE_DEFAULTS as Dict)[k], v))) r[k] = v;
      }
      return r;
    });
  }
  return out;
}

/** The constraints the author gave, without those the layout pipeline added. */
function authored(shape: Shape): Any[] {
  return shape.constraints.filter((c) => (c.layoutSource === null || c.layoutSource === undefined) && !c.autoLayout);
}

/** The size the author asked for: layout may have grown the shape to fit its label. */
function size(shape: Shape, diagram: Any): [number, number] {
  const state = diagram.layoutState ?? null;
  const saved = state !== null ? state.bounds.get(shape) : undefined;
  if (saved !== undefined && saved[0] === shape) return [Number(saved[2]), Number(saved[3])];
  return [Number(shape.width), Number(shape.height)];
}

function pin(shape: Shape): [PyFloat, PyFloat] | null {
  const a = authored(shape);
  const pins = a.filter((c) => (c.type ?? "") === "absolute");
  const others = a.filter((c) => !pins.includes(c));
  if (others.length > 0) {
    throw new ValueError(
      `node ${pyStrRepr(shape.id)} is placed relative to another element; a spec can only pin nodes with 'at'`,
    );
  }
  if (pins.length === 0) return null;
  const p = pins[pins.length - 1];
  if (String(p.anchor).toLowerCase() !== Anchor.TOP_LEFT) {
    throw new ValueError(`node ${pyStrRepr(shape.id)} is pinned by a non top-left anchor`);
  }
  return [new PyFloat(Number(p.x)), new PyFloat(Number(p.y))];
}

function node(shape: Any, diagram: Any): Dict {
  if (shape.constructor !== Shape) {
    throw new ValueError(
      `element ${pyStrRepr(shape.id)} is a ${shape.constructor.name}; spec version ${m.SPEC_VERSION} has nodes of kind ${m.KINDS.join(", ")} only`,
    );
  }
  if (!(m.KINDS as readonly string[]).includes(shape.kind)) {
    throw new ValueError(`node ${pyStrRepr(shape.id)} has kind ${pyStrRepr(shape.kind)}; choose from ${m.KINDS.join(", ")}`);
  }
  if (shape.children.length > 0 || shape.labelPosition !== "auto" || (shape.fitLabel !== null && shape.fitLabel !== undefined)) {
    throw new ValueError(`node ${pyStrRepr(shape.id)} uses nesting or label options a spec cannot express`);
  }
  const [width, height] = size(shape, diagram);
  const out: Dict = {
    id: shape.id,
    label: shape.label,
    kind: shape.kind,
    width: new PyFloat(width),
    height: new PyFloat(height),
  };
  if (shape.icon) out["icon"] = shape.icon;
  if (shape.parent instanceof Group) out["group"] = shape.parent.id;
  const at = pin(shape);
  if (at !== null) out["at"] = at;
  if (shape.metadata.size > 0) {
    for (const [k, v] of shape.metadata) {
      if (typeof k !== "string" || typeof v !== "string") {
        throw new ValueError(`node ${pyStrRepr(shape.id)} has non-string metadata`);
      }
    }
    out["metadata"] = new Map(shape.metadata);
  }
  return out;
}

function group(g: Group): Dict {
  if (
    g.padding !== GROUP_DEFAULTS.padding ||
    g.headerHeight !== GROUP_DEFAULTS.headerHeight ||
    g.style ||
    g.childStyle ||
    g.layoutMode
  ) {
    throw new ValueError(`group ${pyStrRepr(g.id)} has padding, style or flow settings a spec cannot express`);
  }
  const out: Dict = { id: g.id, label: g.label };
  if (g.parent instanceof Group) out["parent"] = g.parent.id;
  return out;
}

function edge(e: Edge): Dict {
  const p = e as unknown as { _routing: { toString(): string } | null; _cornerRadius: number | null; _clearance: number | null };
  if (
    e.sourcePort ||
    e.targetPort ||
    e.fixedRoute ||
    e.customArrows ||
    e.metadata.size > 0 ||
    e.z ||
    p._cornerRadius !== null ||
    p._clearance !== null
  ) {
    throw new ValueError(
      `edge ${pyStrRepr((e.source as Any).id)} -> ${pyStrRepr((e.target as Any).id)} uses ports, waypoints, arrowhead or routing options a spec cannot express`,
    );
  }
  const arrow = Object.entries(m.ARROW_FLAGS).find(([, [h, t]]) => h === e.arrowHead && t === e.arrowTail)![0];
  const out: Dict = {
    from: (e.source as Any).id,
    to: (e.target as Any).id,
    label: e.label,
    style: e.style,
    arrow,
  };
  if (!(m.EDGE_STYLES as readonly string[]).includes(e.style)) {
    throw new ValueError(`edge style ${pyStrRepr(e.style)} is not one of ${m.EDGE_STYLES.join(", ")}`);
  }
  if (e.color) out["color"] = e.color;
  if (p._routing !== null) {
    const r = String(p._routing);
    if (!(m.ROUTINGS as readonly string[]).includes(r)) {
      throw new ValueError(`edge routing ${pyStrRepr(r)} is not one of ${m.ROUTINGS.join(", ")}`);
    }
    out["routing"] = r;
  }
  return out;
}

/** The compact version-1 spec of `diagram`; `ValueError` if it cannot be expressed. */
export function toSpec(diagram: Any): Dict {
  if (!listThemes().includes(diagram.theme.name)) {
    throw new ValueError(`theme ${pyStrRepr(diagram.theme.name)} is not a built-in theme`);
  }
  const captions = (diagram.shapes as Any[]).filter((s) => s instanceof Caption);
  if (captions.length > 1) throw new ValueError("a spec holds at most one caption");
  const spec: Dict = {
    version: m.SPEC_VERSION,
    title: diagram.title,
    theme: diagram.theme.name,
    layout: diagram.layout,
    direction: diagram.direction,
    groups: (diagram.groups as Group[]).map((g) => group(g)),
    nodes: (diagram.shapes as Any[]).filter((s) => !(s instanceof Caption)).map((s) => node(s, diagram)),
    edges: (diagram.edges as Edge[]).map((e) => edge(e)),
  };
  if (captions.length > 0) spec["caption"] = captions[0].label;
  return compact(spec);
}
