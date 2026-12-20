/**
 * Rebuilds the JSON scenes of tools/corpus/units_constraints.py and records the same
 * output shape, so results compare with `toEqual` (every float as a repr string).
 */
import { align, distribute } from "../../src/arrange.js";
import { ConstraintSolver } from "../../src/constraints.js";
import { Constraint, Element, Shape, SpanConstraint } from "../../src/elements.js";
import type { ElementOptions } from "../../src/elements.js";
import { Group } from "../../src/groups.js";
import { Rect } from "../../src/geometry.js";
import { pyRepr } from "../../src/py/format.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Json = any;

export class StretchV extends Shape {
  setLength(n: number): void {
    this.bounds = new Rect(this.bounds.x, this.bounds.y, this.bounds.width, n);
  }
}
export class StretchH extends Shape {
  setLength(n: number): void {
    this.bounds = new Rect(this.bounds.x, this.bounds.y, n, this.bounds.height);
  }
}

const FLOAT_KEYS = new Set(["x", "y", "margin", "dx", "dy", "gap"]);

/** A constraint field value as the corpus writes it. */
export function encValue(key: string, v: unknown): Json {
  if (typeof v === "number") return FLOAT_KEYS.has(key) || !Number.isInteger(v) ? pyRepr(v) : v;
  if (v instanceof Element) return { ref: v.id };
  return v;
}

export const encRect = (r: Rect): string[] => [pyRepr(r.x), pyRepr(r.y), pyRepr(r.width), pyRepr(r.height)];

export function constraintDump(c: Constraint): Json {
  return c.keys().map((k) => [k, encValue(k, c.getItem(k))]);
}

export function err(e: unknown): { error: string; message: string } {
  const x = e as Error;
  return { error: x.name, message: x.message };
}

const CAMEL: Record<string, string> = {
  right_of: "rightOf",
  left_of: "leftOf",
  below: "below",
  above: "above",
  align_with: "alignWith",
  move_to: "moveTo",
  clear_constraints: "clearConstraints",
  header_height: "headerHeight",
};

export function camel(name: string): string {
  return CAMEL[name] ?? name;
}

/** Call a Python-named method with positional args and keyword args (as a trailing options object). */
export function callOp(el: any, name: string, args: unknown[], kw: Record<string, unknown>): void {
  const fn = el[camel(name)];
  if (typeof fn !== "function") throw new Error(`no method ${name}`);
  if (Object.keys(kw).length > 0) fn.call(el, ...args, kw);
  else fn.call(el, ...args);
}

export function buildScene(sc: Json): { byId: Map<string, Element>; order: Element[]; solver: ConstraintSolver } {
  const byId = new Map<string, Element>();
  const order: Element[] = [];
  for (const e of sc.elements) {
    let el: Element;
    if (e.type === "group") {
      const o: Record<string, number> = {};
      if ("padding" in e) o["padding"] = e.padding;
      if ("header_height" in e) o["headerHeight"] = e.header_height;
      el = new Group(e.id, e.label, o);
    } else {
      const Cls = ({ shape: Shape, stretch_v: StretchV, stretch_h: StretchH } as Record<string, typeof Shape>)[e.type]!;
      el = new Cls(e.id, e.label, e.width, e.height);
    }
    byId.set(e.key ?? e.id, el);
    order.push(el);
  }
  sc.elements.forEach((e: Json, i: number) => {
    const el = order[i] as any;
    for (const o of e.ops) {
      const kw: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(o)) if (!["op", "target", "other"].includes(k)) kw[k] = v;
      const name: string = o.op;
      if (["right_of", "left_of", "below", "above", "align_with"].includes(name)) {
        callOp(el, name, [byId.get(o.target)], kw);
      } else if (name === "inside") {
        el.inside(byId.get(o.target), kw);
      } else if (name === "span") {
        el.constraints.push(
          new SpanConstraint({ target: byId.get(o.target), other: o.other ? byId.get(o.other) : null, ...kw }),
        );
      } else if (name === "raw") {
        const d = new Map<string, unknown>(Object.entries(o.dict));
        if (d.has("target")) d.set("target", byId.get(d.get("target") as string));
        el.constraints.push(Constraint.fromDict(d));
      } else if (name === "translate") {
        el.translate(o.dx, o.dy);
      } else if (name === "clear") {
        el.clearConstraints();
      } else if (name === "at" || name === "move_to") {
        el[camel(name)](o.x, o.y, kw["anchor"]);
      } else {
        callOp(el, name, [], kw);
      }
    }
  });
  sc.elements.forEach((e: Json, i: number) => {
    if (e.children.length > 0) (order[i] as Group).add(...e.children.map((c: string) => byId.get(c)!));
  });
  for (const a of sc.arrange) {
    const items = a.ids.map((i: string) => byId.get(i)!);
    if (a.fn === "align") {
      if ("edge" in a) align(items, a.edge);
      else align(items);
    } else {
      distribute(items, a.direction, a.gap, a.align);
    }
  }
  return { byId, order, solver: new ConstraintSolver() };
}

export function runScene(sc: Json): Json {
  const rec: Json = { name: sc.name };
  let built: ReturnType<typeof buildScene>;
  try {
    built = buildScene(sc);
    for (const i of sc.solver) built.solver.add(built.byId.get(i)!);
  } catch (e) {
    rec.build_error = err(e);
    return rec;
  }
  const { order, solver } = built;
  if (sc.solve) {
    try {
      solver.solve(sc.strict);
      rec.solve = "ok";
    } catch (e) {
      rec.solve = err(e);
    }
    try {
      rec.all = solver.allElements().map((x) => x.id);
    } catch (e) {
      rec.all = err(e);
    }
  }
  rec.elements = order.map((el) => ({
    id: el.id,
    bounds: encRect(el.bounds),
    width: pyRepr(el.width),
    height: pyRepr(el.height),
    parent: el.parent !== null ? el.parent.id : null,
    children: ((el as any).children ?? []).map((c: Element) => c.id),
    constraints: el.constraints.map(constraintDump),
  }));
  return rec;
}
