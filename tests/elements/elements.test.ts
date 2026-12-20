import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as A from "../../src/arrange.js";
import {
  AbsoluteConstraint,
  AlignConstraint,
  AnchorRef,
  Constraint,
  Element,
  InsideConstraint,
  Junction,
  RelativeConstraint,
  Shape,
  SpanConstraint,
  constraintTargets,
  setEdgeFactory,
  sideName,
  toConstraint,
} from "../../src/elements.js";
import { Anchor, Point, Rect } from "../../src/geometry.js";
import { Group } from "../../src/groups.js";
import { Style } from "../../src/style.js";
import { KeyError, TypeError_, ValueError } from "../../src/errors.js";
import * as context from "../../src/context.js";
import { pyRepr } from "../../src/py/format.js";
import { callOp, constraintDump, encRect, encValue, err, runScene } from "../constraints/scene.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/elements.json", import.meta.url), "utf8"));

/** Run `fn` and record the result the way the corpus does. */
function attempt(fn: () => unknown): any {
  try {
    return { ok: fn() };
  } catch (e) {
    return err(e);
  }
}

/** Compare `actual` with a corpus record; error messages are compared unless `loose`. */
function same(actual: any, expected: any, loose = false): void {
  if (loose && "error" in expected) expect(actual.error).toBe(expected.error);
  else expect(actual).toEqual(expected);
}

const encMeta = (v: unknown): unknown => (typeof v === "number" ? (Number.isInteger(v) ? v : pyRepr(v)) : v);

const STYLE_SNAKE: Record<string, string> = {
  fill: "fill",
  stroke: "stroke",
  strokeWidth: "stroke_width",
  radius: "radius",
  dash: "dash",
  shadow: "shadow",
  textColor: "text_color",
  fontSize: "font_size",
  opacity: "opacity",
  fillOpacity: "fill_opacity",
  double: "double",
};
const STYLE_CAMEL = Object.fromEntries(Object.entries(STYLE_SNAKE).map(([c, s]) => [s, c]));

function styleOf(s: Style | null): any {
  if (s === null) return null;
  const out: any = {};
  for (const [c, snake] of Object.entries(STYLE_SNAKE)) if ((s as any)[c] !== null) out[snake] = (s as any)[c];
  return out;
}

function makeStyle(d: Record<string, unknown>): Style {
  return new Style(Object.fromEntries(Object.entries(d).map(([k, v]) => [STYLE_CAMEL[k]!, v])));
}

function snapshot(el: Element): any {
  const d: any = {
    cls: el.constructor.name,
    id: el.id,
    label: el.label,
    width: pyRepr(el.width),
    height: pyRepr(el.height),
    bounds: encRect(el.bounds),
    z: pyRepr(el.z),
    obstacle: el.obstacle,
    annotation: el.annotation,
    floating: el.floating,
    self_placed: el.selfPlaced,
    explicit_id: el.explicitId,
    parent: el.parent === null ? null : el.parent.id,
    metadata: [...el.metadata].map(([k, v]) => [k, encMeta(v)]),
    constraints: el.constraints.map(constraintDump),
    style: styleOf(el.style),
  };
  if (el instanceof Shape) {
    Object.assign(d, {
      kind: el.kind,
      icon: el.icon,
      label_position: el.labelPosition,
      fit_label: el.fitLabel,
      children: el.children.map((c) => c.id),
    });
  }
  if (el instanceof Junction) Object.assign(d, { dot: el.dot, radius: pyRepr(el.radius) });
  if (el instanceof Group) {
    Object.assign(d, {
      padding: pyRepr(el.padding),
      header_height: pyRepr(el.headerHeight),
      is_auto_sized: el.isAutoSized,
      layout_mode: el.layoutMode,
      child_style: styleOf(el.childStyle),
      children: el.children.map((c) => c.id),
    });
  }
  return d;
}

const KNOWN: Record<string, string> = {
  label_position: "labelPosition",
  fit_label: "fitLabel",
  header_height: "headerHeight",
  child_style: "childStyle",
};

/** Python keyword pairs to a TS options object: known snake_case names become camelCase, extras stay verbatim. */
function toOptions(kw: Array<[string, any]>): any {
  const o: any = {};
  for (const [k, v] of kw) {
    const val = v !== null && typeof v === "object" && "style" in v ? makeStyle(v.style) : v;
    o[KNOWN[k] ?? k] = val;
  }
  return o;
}

function construct(c: any): Element {
  const o = toOptions(c.kw);
  const pos: any[] = c.pos;
  switch (c.cls) {
    case "Element":
      return new Element(pos[0], pos[1], pos[2], pos[3], o);
    case "Shape": {
      if (pos.length > 4) o.kind = pos[4];
      if (pos.length > 5) o.icon = pos[5];
      return new Shape(pos[0], pos[1], pos[2], pos[3], o);
    }
    case "Junction":
      return new Junction(pos[0], pos[1], pos[2], o);
    default:
      return new Group(pos[0], pos[1], pos[2], pos[3], o);
  }
}

describe("construction", () => {
  corpus.construct.forEach((c: any, i: number) => {
    it(`${c.cls} #${i} ${JSON.stringify(c.pos)} ${JSON.stringify(c.kw)}`.slice(0, 120), () => {
      same(
        attempt(() => snapshot(construct(c))),
        c.result,
      );
    });
  });

  it("also accepts width and height inside the options object", () => {
    const s = new Shape("a", "A", { width: 77, height: "1in", icon: "db", engine: "pg" });
    expect([s.width, s.height, s.icon]).toEqual([77, 96, "db"]);
    expect([...s.metadata]).toEqual([["engine", "pg"]]);
  });

  it("keeps metadata keys verbatim and in insertion order", () => {
    const s = new Shape("db", "DB", { icon: "database", engine: "PostgreSQL", costCenter: "x", metadata: { first: 1 } });
    expect([...s.metadata.keys()]).toEqual(["first", "engine", "costCenter"]);
    const t = new Shape("t", "T", 10, 10, { metadata: new Map([["a", 1]]), b: 2, undef: undefined });
    expect([...t.metadata.keys()]).toEqual(["a", "b"]);
  });

  it("class-level defaults can be overridden per subclass and per instance", () => {
    class Caption extends Shape {
      static override obstacle = false;
      static override floating = true;
    }
    const c = new Caption("c", "C");
    expect([c.obstacle, c.floating, c.annotation]).toEqual([false, true, false]);
    expect(new Caption("c", "C", { obstacle: true }).obstacle).toBe(true);
    expect(Element.obstacle).toBe(true);
    const j = new Junction();
    expect([j.id, j.obstacle, j.annotation, j.selfPlaced, j.kind, j.fitLabel]).toEqual(["point", false, true, true, "point", false]);
  });

  it("satisfies the StyleSource shape style.ts reads", async () => {
    const { resolveNodeStyle, resolveGroupStyle } = await import("../../src/style.js");
    const { getTheme } = await import("../../src/theme.js");
    const theme = getTheme("dark");
    const g = new Group("g", "G", { childStyle: new Style({ fill: "#abcdef" }) });
    const s = new Shape("s", "S", { fill: "#111111" });
    g.add(s);
    expect(resolveNodeStyle(theme, s).fill).toBe("#111111");
    const t = new Shape("t", "T");
    g.add(t);
    expect(resolveNodeStyle(theme, t).fill).toBe("#abcdef");
    expect(resolveGroupStyle(theme, g).fill).toBe(theme.groupBg);
  });

  it("Junction draws a dot only when asked", () => {
    const theme: any = { edgeColor: "#123456" };
    expect(new Junction("j", 5, 6).draw(new Style(), theme)).toEqual([]);
    const items = new Junction("j", 5, 6, { dot: true, radius: 3 }).draw(new Style(), theme);
    expect(items).toHaveLength(1);
    expect((items[0] as any).fill).toBe("#123456");
    const own = new Junction("j", 5, 6, { dot: true, style: new Style({ fill: "#abc" }) }).draw(new Style(), theme);
    expect((own[0] as any).fill).toBe("#abc");
    expect(new Shape("s", "S").draw(new Style(), theme)).toBeNull();
  });
});

describe("anchors", () => {
  corpus.anchors.forEach((c: any, i: number) => {
    it(`anchor #${i} ${c.side} ${c.fraction}`, () => {
      same(
        attempt(() => {
          const r = c.bounds;
          const el = new Element("a", "A", r[2], r[3]);
          el.bounds = new Rect(r[0], r[1], r[2], r[3]);
          const ref = c.fraction === null ? el.anchor(c.side) : el.anchor(c.side, c.fraction);
          const p: Point = ref.point;
          return { side: ref.side, fraction: pyRepr(ref.fraction), point: [pyRepr(p.x), pyRepr(p.y)] };
        }),
        c.result,
      );
    });
  });

  it("side_name", () => {
    for (const c of corpus.side_name) same(attempt(() => sideName(c.in)), c.result);
  });

  it("an anchor is an edge end that connects through the element's diagram", () => {
    const calls: any[] = [];
    const diag = { connect: (s: unknown, t: unknown, o?: unknown) => calls.push([s, t, o]) };
    const a = new Shape("a", "A");
    const b = new Shape("b", "B");
    a.diagram = diag;
    const ref = a.anchor("right", 0.25);
    expect(ref.to(b, { label: "x" })).toBe(b);
    expect(calls).toEqual([[ref, b, { label: "x" }]]);
    b.diagram = diag;
    expect(b.anchor("top").from([a, a])).toBeInstanceOf(AnchorRef);
    expect(calls).toHaveLength(3);
  });
});

describe("connecting (the >> operator)", () => {
  it("validates all targets before connecting anything", () => {
    const calls: any[] = [];
    const diag = { connect: (s: unknown, t: unknown) => calls.push([s, t]) };
    const s1 = new Shape("s1", "S1");
    const s2 = new Shape("s2", "S2");
    s1.diagram = diag;
    expect(() => s1.to([s2, "invalid" as any])).toThrow(/Target must be Element/);
    expect(() => s1.to([s2, "invalid" as any])).toThrow(TypeError_);
    expect(() => s1.from([s2, "invalid" as any])).toThrow(/Source must be Element/);
    expect(() => s1.to("x" as any)).toThrow(TypeError_);
    expect(calls).toEqual([]);
    expect(s1.to([s2, s2])).toEqual([s2, s2]);
    expect(calls).toHaveLength(2);
    expect(s1.from(s2)).toBe(s1);
    expect(calls[2]).toEqual([s2, s1]);
  });

  it("uses the active diagram, else the registered edge factory", () => {
    const made: any[] = [];
    setEdgeFactory((s, t) => made.push([s, t]));
    const a = new Shape("a", "A");
    const b = new Shape("b", "B");
    a.to(b);
    expect(made).toEqual([[a, b]]);
    const diag = { connect: (s: unknown, t: unknown) => made.push(["diag", s, t]) };
    context.withDiagram(diag, () => b.to(a));
    expect(made[1]).toEqual(["diag", b, a]);
    setEdgeFactory(null);
    expect(() => a.to(b)).toThrow(/no active diagram/);
  });
});

describe("context stack", () => {
  it("push, pop and current nest, and pop ignores a non-innermost diagram", () => {
    expect(context.current()).toBeNull();
    const d1 = { n: 1 };
    const d2 = { n: 2 };
    context.push(d1);
    context.push(d2);
    expect(context.current()).toBe(d2);
    context.pop(d1);
    expect(context.current()).toBe(d2);
    context.pop(d2);
    expect(context.current()).toBe(d1);
    context.pop(d1);
    expect(context.current()).toBeNull();
  });

  it("withDiagram restores the stack when the callback throws and returns its value", () => {
    const d = { n: 1 };
    expect(() =>
      context.withDiagram(d, () => {
        expect(context.current()).toBe(d);
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(context.current()).toBeNull();
    expect(context.withDiagram(d, () => 42)).toBe(42);
  });

  it("elements find their diagram from the context unless they have their own", () => {
    const s = new Shape("s", "S");
    const mine = { connect() {} };
    const other = { connect() {} };
    expect(s.findDiagram()).toBeNull();
    context.withDiagram(other, () => {
      expect(s.findDiagram()).toBe(other);
      s.diagram = mine;
      expect(s.findDiagram()).toBe(mine);
    });
  });
});

describe("constraint objects", () => {
  const t = new Shape("t1", "T");
  const objs: Record<string, () => Constraint> = {
    absolute: () => new AbsoluteConstraint({ x: 100, y: 50, anchor: Anchor.CENTER }),
    absolute_default: () => new AbsoluteConstraint(),
    absolute_source: () => new AbsoluteConstraint({ x: 1, y: 2, layoutSource: "auto", autoLayout: true }),
    relative: () => new RelativeConstraint({ target: t, direction: "right", margin: 30, align: "top" }),
    relative_default: () => new RelativeConstraint(),
    relative_auto: () => new RelativeConstraint({ target: t, autoLayout: true }),
    align: () => new AlignConstraint({ target: t, align: "center", axis: "horizontal" }),
    inside: () => new InsideConstraint({ target: t, anchor: "top_left", dx: 1.5, dy: -2 }),
    span: () => new SpanConstraint({ target: t, other: null, side: "left", gap: 3 }),
    span_other: () => new SpanConstraint({ target: t, other: t }),
    base: () => new Constraint({ type: "custom", foo: 1, bar: "x", none: null }),
    base_default: () => new Constraint(),
  };
  for (const [name, mk] of Object.entries(objs)) {
    it(name, () => {
      const c = mk();
      const exp = corpus.constraint_objects[name];
      const keys = c.keys();
      expect(keys).toEqual(exp.keys);
      expect(c.size).toBe(exp.len);
      expect(keys.map((k) => [k, encValue(k, c.getItem(k))])).toEqual(exp.dict);
      expect(c.type).toBe(exp.type);
      const has: any = {};
      for (const k of Object.keys(exp.has)) has[k] = c.has(k);
      expect(has).toEqual(exp.has);
      const get: any = {};
      for (const k of Object.keys(exp.get)) get[k] = encValue(k, c.get(k, "DFLT"));
      expect(get).toEqual(exp.get);
      same(
        attempt(() => constraintTargets(c).map((x: any) => x.id)),
        exp.targets,
      );
      same(
        attempt(() => c.getItem("nope")),
        exp.getitem_missing,
      );
      expect(c.copy().equals(c)).toBe(exp.copy_equal);
      expect([...c.toDict().keys()]).toEqual(exp.to_dict_keys);
    });
  }

  it("to_constraint round trips dicts of every type", () => {
    for (const c of corpus.to_constraint) {
      const d = new Map<string, unknown>(c.in.map(([k, v]: [string, unknown]) => [k, v === "TARGET" ? t : v]));
      same(
        attempt(() => {
          const x = toConstraint(d);
          return { cls: x.constructor.name, dict: x.keys().map((k) => [k, encValue(k, x.getItem(k))]) };
        }),
        c.result,
      );
    }
    expect([5, "x", null].map((v) => attempt(() => toConstraint(v as any)))).toEqual(
      corpus.to_constraint_errors.map((e: any) => ({ error: e.error, message: e.message })),
    );
  });

  it("mapping-style mutation", () => {
    const c = new AbsoluteConstraint({ x: 100, y: 50, anchor: Anchor.CENTER });
    const steps: any[] = [];
    const snap = (label: string): void => {
      steps.push([label, c.keys(), c.has("_source"), c.get("_source"), c.autoLayout]);
    };
    snap("init");
    c.setItem("_source", "auto");
    snap("set_source");
    c.setItem("_layout_source", "x");
    snap("set_layout_source");
    c.source = null;
    snap("none_source");
    c.setItem("_auto_layout", 5);
    snap("set_auto");
    c.delItem("_auto_layout");
    snap("del_auto");
    c.setItem("x", 7.5);
    snap("set_x");
    c.delItem("x");
    snap("del_x");
    c.setItem("extra", "e");
    snap("set_extra");
    try {
      c.delItem("nope");
    } catch (e) {
      steps.push(["del_missing", (e as Error).name, (e as Error).message]);
      expect(e).toBeInstanceOf(KeyError);
    }
    expect(steps).toEqual(corpus.constraint_mutation);
  });

  it("equality with mappings", () => {
    const c = new AlignConstraint({ target: t, align: "left", axis: "x", layoutSource: "s" });
    const base: Record<string, unknown> = { type: "align", target: t, align: "left", axis: "x", _layout_source: "s" };
    const { _layout_source: _drop, ...noSource } = base;
    void _drop;
    const rights = [{ ...base, _source: "s" }, base, { type: "align", target: t }, noSource, 5];
    expect(rights.map((r) => c.equals(r))).toEqual(corpus.constraint_eq.map((r: any) => r.result));
    expect(c.equals(new Map(Object.entries(base)))).toBe(true);
  });
});

describe("placement methods", () => {
  corpus.placement.forEach((c: any, i: number) => {
    it(`${c.cls} #${i} ${JSON.stringify(c.ops)}`.slice(0, 140), () => {
      same(
        attempt(() => {
          const t0 = new Shape("t0", "T", 100, 50);
          t0.bounds = new Rect(10, 20, 100, 50);
          const el: any = c.cls === "Shape" ? new Shape("p", "P", 40, 20) : new Group("p", "P");
          for (const [name, args, kw] of c.ops) {
            callOp(
              el,
              name,
              args.map((a: any) => (a === "@t0" ? t0 : a)),
              kw,
            );
          }
          return {
            bounds: encRect(el.bounds),
            constraints: el.constraints.map(constraintDump),
            children: el.children.map((x: Element) => x.id),
          };
        }),
        c.result,
      );
    });
  });

  it("methods chain and return the same object", () => {
    const a = new Shape("a", "A");
    const b = new Shape("b", "B");
    expect(a.at(1, 2).rightOf(b).below(b).leftOf(b).above(b).alignWith(b).clearConstraints()).toBe(a);
    const g = new Group("g", "G");
    expect(g.at(1, 2).rightOf(b).below(b).leftOf(b).above(b).alignWith(b).moveTo(1, 2)).toBe(g);
  });
});

describe("inside, ancestry and clone", () => {
  for (const c of corpus.inside) {
    it(`inside ${c.kind}`, () => {
      same(
        attempt(() => {
          const a = new Shape("a", "A", 200, 100);
          a.bounds = new Rect(10, 10, 200, 100);
          const b = new Shape("b", "B", 20, 20);
          const cc = new Shape("c", "C", 10, 10);
          const g = new Group("g", "G");
          switch (c.kind) {
            case "center":
              b.inside(a);
              break;
            case "corner":
              b.inside(a, "top_left", 10, 10);
              break;
            case "kw":
              b.inside(a, { anchor: "BOTTOM_RIGHT", dx: "1cm", dy: -3 });
              break;
            case "self":
              a.inside(a);
              break;
            case "cycle":
              b.inside(a);
              a.inside(b);
              break;
            case "cycle3":
              b.inside(a);
              cc.inside(b);
              a.inside(cc);
              break;
            case "group":
              b.inside(g as any);
              break;
            case "reparent":
              b.inside(a);
              b.inside(cc);
              break;
            case "translate":
              b.inside(a);
              cc.inside(b);
              a.translate(5.5, 6.5);
              break;
          }
          return {
            a: encRect(a.bounds),
            b: encRect(b.bounds),
            c: encRect(cc.bounds),
            a_children: a.children.map((x) => x.id),
            c_children: cc.children.map((x) => x.id),
            b_parent: b.parent === null ? null : b.parent.id,
            b_constraints: b.constraints.map(constraintDump),
          };
        }),
        c.result,
      );
    });
  }

  corpus.clone.forEach((c: any, i: number) => {
    it(`clone #${i} ${JSON.stringify(c.pos)} ${JSON.stringify(c.kw)}`, () => {
      same(
        attempt(() => {
          const tpl = new Shape("tpl_drive", "VFD Inverter", {
            width: 140,
            height: 70,
            kind: "cylinder",
            icon: "cpu",
            metadata: { voltage: "480V", bus: "Modbus" },
            vendor: "abb",
            z: 4,
            obstacle: false,
          });
          tpl.at(10, 10);
          return snapshot(tpl.clone(c.pos[0] ?? null, toOptions(c.kw)));
        }),
        c.result,
        true,
      );
    });
  });

  it("clone keeps the template independent (port of test_shape_cloning_from_template)", () => {
    const tpl = new Shape("tpl_drive", "VFD Inverter", { width: 140, height: 70, kind: "cylinder", icon: "cpu", metadata: { voltage: "480V", bus: "Modbus" } });
    tpl.at(10, 10);
    const d1 = tpl.clone("vfd_1", { label: "Pump VFD 1" });
    expect([d1.id, d1.label, d1.width, d1.height, d1.kind, d1.icon]).toEqual(["vfd_1", "Pump VFD 1", 140, 70, "cylinder", "cpu"]);
    expect(d1.metadata.get("voltage")).toBe("480V");
    expect(d1.constraints).toEqual([]);
    const d2 = tpl.clone(null, { metadata: { voltage: "240V" } });
    expect(d2.id.startsWith("tpl_drive")).toBe(true);
    expect([d2.metadata.get("voltage"), d2.metadata.get("bus")]).toEqual(["240V", "Modbus"]);
    d1.at(50, 100);
    d2.below(d1, { margin: 25 });
    expect([d1.bounds.x, d1.bounds.y]).toEqual([50, 100]);
    expect(tpl.metadata.get("voltage")).toBe("480V");
  });

  it("extra kwargs go to metadata and survive clone (port of test_shape_extra_kwargs_and_clone_metadata)", () => {
    const db = new Shape("DB", "DB", { fill: "blue", vendor: "postgres" });
    expect([db.metadata.get("fill"), db.metadata.get("vendor")]).toEqual(["blue", "postgres"]);
    const db2 = db.clone("db2", { fill: "red" });
    expect([db2.id, db2.metadata.get("fill"), db2.metadata.get("vendor")]).toEqual(["db2", "red", "postgres"]);
  });
});

describe("groups (records)", () => {
  for (const c of corpus.groups) {
    it(`group ${c.name}`, () => {
      same(
        attempt(() => {
          const g = new Group("g1", "Factory", { padding: 20, headerHeight: 30 });
          const s1 = new Shape("s1", "A", 100, 50);
          const s2 = new Shape("s2", "B", 100, 50);
          const s3 = new Shape("s3", "C");
          const r: any = {};
          switch (c.name) {
            case "add":
              r.ret_self = g.add(s1, s2) === g;
              g.add(s1);
              g.add([s3]);
              g.add([s2]);
              r.children = g.children.map((x) => x.id);
              break;
            case "add_invalid":
              g.add("not an element" as any);
              break;
            case "add_invalid_seq":
              g.add([123 as any]);
              break;
            case "add_none":
              g.add(null as any);
              break;
            case "self":
              g.add(g);
              break;
            case "cycle": {
              const a = new Group("a", "A");
              const b = new Group("b", "B");
              const cc = new Group("c", "C");
              a.add(b);
              b.add(cc);
              cc.add(a);
              break;
            }
            case "reparent": {
              const g2 = new Group("g2", "G2");
              g.add(s1);
              g2.add(s1);
              r.g = g.children.map((x) => x.id);
              r.g2 = g2.children.map((x) => x.id);
              r.parent = s1.parent!.id;
              break;
            }
            case "bounds_single":
              s1.bounds = new Rect(50, 40, 100, 50);
              g.add(s1);
              r.ret = encRect(g.calculateBounds());
              break;
            case "bounds_multi":
              s1.bounds = new Rect(50.3, 40.7, 100, 50);
              s2.bounds = new Rect(-10.1, 200.2, 33.3, 11.1);
              g.add(s1, s2);
              r.ret = encRect(g.calculateBounds());
              r.auto = encRect(g.autoBounds());
              break;
            case "bounds_empty":
              r.ret = encRect(g.calculateBounds());
              break;
            case "bounds_fixed":
              g.bounds = new Rect(50, 50, 300, 200);
              g.isAutoSized = false;
              g.add(s1);
              r.ret = encRect(g.calculateBounds());
              break;
            case "translate":
              s1.bounds = new Rect(1, 2, 100, 50);
              g.add(s1);
              g.translate(1.5, 2.5);
              r.g = encRect(g.bounds);
              r.s1 = encRect(s1.bounds);
              break;
            case "nested_translate": {
              const inner = new Group("in", "In");
              inner.add(s1);
              g.add(inner);
              g.translate(10, 20);
              r.inner = encRect(inner.bounds);
              r.s1 = encRect(s1.bounds);
              break;
            }
          }
          r.snapshot = snapshot(g);
          return r;
        }),
        c.result,
      );
    });
  }
});

describe("arrange", () => {
  corpus.arrange.forEach((c: any, i: number) => {
    it(`${c.fn} #${i} ${JSON.stringify(c.args)}`, () => {
      same(
        attempt(() => {
          const els = [0, 1, 2, 3].map((n) => new Shape(`e${n}`, "E", 10 + n, 10));
          const res = c.fn === "align" ? A.align(els, ...c.args) : A.distribute(els, ...(c.args as [any, any, any]));
          return { same: res.map((x) => x.id), constraints: els.map((e) => e.constraints.map(constraintDump)) };
        }),
        c.result,
      );
    });
  });

  it("snap", () => {
    for (const c of corpus.snap) expect(pyRepr(A.snap(c.value, c.grid))).toBe(c.result);
  });
});

describe("scenes without a solve", () => {
  corpus.scenes_no_solve.scenes.forEach((sc: any, i: number) => {
    it(sc.name, () => {
      expect(runScene(sc)).toEqual(corpus.scenes_no_solve.results[i]);
    });
  });
});
