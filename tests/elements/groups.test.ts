import { describe, expect, it } from "vitest";
import { ConstraintSolver, RuntimeError } from "../../src/constraints.js";
import { Constraint, RelativeConstraint, Shape } from "../../src/elements.js";
import { Anchor, Rect } from "../../src/geometry.js";
import { Group, getGroupLayoutEngine } from "../../src/groups.js";
import type { GroupLayoutEngine } from "../../src/groups.js";
import { TypeError_, ValueError } from "../../src/errors.js";
import { GridLayout, HorizontalFlowLayout, VerticalFlowLayout } from "./flow_engines.js";

/* eslint-disable @typescript-eslint/no-explicit-any */

// Ports of tests/test_groups.py (the Python tests import the engines from `layout`; the TS
// engines are local to these tests until the layout wave lands).

describe("Group basics", () => {
  it("initialization defaults and properties", () => {
    const g = new Group("g1", "Edge Factory", { metadata: { tier: "edge" } });
    expect([g.id, g.label, g.padding, g.headerHeight, g.isAutoSized]).toEqual(["g1", "Edge Factory", 25, 35, true]);
    expect(g.children).toEqual([]);
    expect(g.parent).toBeNull();
    expect([...g.metadata]).toEqual([["tier", "edge"]]);
    expect(g.bounds).toEqual(new Rect(0, 0, 120, 60));
  });

  it("positional padding and header height equal the options form", () => {
    const a = new Group("a", "A", 10, 20);
    const b = new Group("b", "B", { padding: 10, headerHeight: 20 });
    expect([a.padding, a.headerHeight]).toEqual([b.padding, b.headerHeight]);
  });

  it("rejects unknown options like Python rejects unknown keywords", () => {
    expect(() => new Group("g", "G", { bogus: 1 } as any)).toThrow(TypeError_);
  });

  it("add elements, duplicates and sequences", () => {
    const g = new Group("g1", "Factory");
    const s1 = new Shape("s1", "PLC");
    const s2 = new Shape("s2", "HMI");
    expect(g.add(s1, s2)).toBe(g);
    expect(g.children).toEqual([s1, s2]);
    expect([s1.parent, s2.parent]).toEqual([g, g]);
    g.add(s1);
    expect(g.children).toHaveLength(2);
    const s3 = new Shape("s3", "Sensor");
    g.add([s3]);
    expect(g.children).toContain(s3);
    expect(s3.parent).toBe(g);
  });

  it("empty group bounds", () => {
    const g = new Group("g_empty", "Empty Container", { padding: 20, headerHeight: 30 });
    expect(g.calculateBounds()).toEqual(new Rect(0, 0, 120, 60));
    expect(g.autoBounds()).toEqual(new Rect(0, 0, 120, 60));
  });

  it("bounds around a single child", () => {
    const g = new Group("g1", "Single Cell", 20, 30);
    const s = new Shape("s1", "Robot", 100, 50).at(50, 40);
    s.bounds = new Rect(50, 40, 100, 50);
    g.add(s);
    const b = g.calculateBounds();
    expect([b.left, b.top, b.width, b.height, b.right, b.bottom]).toEqual([30, -10, 140, 120, 170, 110]);
    expect(g.bounds).toEqual(b);
    expect([g.width, g.height]).toEqual([140, 120]);
  });

  it("manual sizing with isAutoSized false", () => {
    const g = new Group("g_fixed", "Fixed Group", 20, 30);
    g.bounds = new Rect(50, 50, 300, 200);
    g.width = 300;
    g.height = 200;
    g.isAutoSized = false;
    const s = new Shape("s", "Item", 50, 30).at(0, 0);
    s.bounds = new Rect(0, 0, 50, 30);
    g.add(s);
    expect(g.calculateBounds()).toEqual(new Rect(50, 50, 300, 200));
    expect(g.bounds).toEqual(new Rect(50, 50, 300, 200));
  });

  it("add rejects bad types, itself, cycles; reparenting detaches", () => {
    const g = new Group("g", "G");
    expect(() => g.add("not an element" as any)).toThrow(/Expected Element/);
    expect(() => g.add([123 as any])).toThrow(/Expected Element/);
    const self = new Group("g_self", "Self Group");
    expect(() => self.add(self)).toThrow(/Cannot add group 'g_self' to itself/);
    const gp = new Group("g_parent", "P");
    const gc = new Group("g_child", "C");
    const gg = new Group("g_grandchild", "GC");
    gp.add(gc);
    gc.add(gg);
    expect(() => gg.add(gp)).toThrow(ValueError);
    expect(() => gg.add(gp)).toThrow(/Cyclic group hierarchy detected/);
    const g1 = new Group("g1", "Old");
    const g2 = new Group("g2", "New");
    const s = new Shape("s", "Item");
    g1.add(s);
    g2.add(s);
    expect(g2.children).toContain(s);
    expect(s.parent).toBe(g2);
    expect(g1.children).not.toContain(s);
  });
});

describe("Group solving", () => {
  it("auto bounds", () => {
    const solver = new ConstraintSolver();
    const g1 = new Group("g1", "Edge Factory", { padding: 20 });
    const s1 = new Shape("s1", "PLC", 100, 50).at(100, 100);
    const s2 = new Shape("s2", "Gateway", 100, 50).below(s1, { margin: 30, align: "left" });
    g1.add(s1, s2);
    solver.add(g1, s1, s2);
    solver.solve();
    expect(g1.bounds.left).toBeLessThanOrEqual(80);
    expect(g1.bounds.right).toBeGreaterThanOrEqual(220);
    expect(g1.bounds.bottom).toBeGreaterThanOrEqual(250);
  });

  it("group to group flow placement", () => {
    const solver = new ConstraintSolver();
    const g1 = new Group("g1", "Plant Site", { padding: 20 });
    const s1 = new Shape("s1", "PLC").at(50, 50);
    g1.add(s1);
    const g2 = new Group("g2", "Cloud Platform", { padding: 20 }).rightOf(g1, { margin: 100 });
    const s2 = new Shape("s2", "Broker", 120, 60);
    g2.add(s2);
    solver.add(g1, s1, g2, s2);
    solver.solve();
    expect(g2.bounds.left).toBe(g1.bounds.right + 100);
  });

  it("directions and alignments", () => {
    const solver = new ConstraintSolver();
    const opts = { padding: 20, headerHeight: 30 };
    const g1 = new Group("g1", "Plant 1", opts);
    const s1 = new Shape("s1", "Node 1", 100, 50).at(100, 100);
    g1.add(s1);
    const mk = (id: string, place: (g: Group) => Group): [Group, Shape] => {
      const g = place(new Group(id, id, opts));
      const s = new Shape(`s${id}`, id, 100, 50);
      g.add(s);
      return [g, s];
    };
    const [g2, s2] = mk("g2", (g) => g.below(g1, { margin: 40, align: "left" }));
    const [g3, s3] = mk("g3", (g) => g.rightOf(g1, { margin: 60, align: "top" }));
    const [g4, s4] = mk("g4", (g) => g.leftOf(g1, { margin: 50, align: "bottom" }));
    const [g5, s5] = mk("g5", (g) => g.above(g1, { margin: 30, align: "right" }));
    solver.add(g1, s1, g2, s2, g3, s3, g4, s4, g5, s5);
    solver.solve();
    expect(g2.bounds.top).toBe(g1.bounds.bottom + 40);
    expect(g2.bounds.left).toBe(g1.bounds.left);
    expect(g3.bounds.left).toBe(g1.bounds.right + 60);
    expect(g3.bounds.top).toBe(g1.bounds.top);
    expect(g4.bounds.right).toBe(g1.bounds.left - 50);
    expect(g4.bounds.bottom).toBe(g1.bounds.bottom);
    expect(g5.bounds.bottom).toBe(g1.bounds.top - 30);
    expect(g5.bounds.right).toBe(g1.bounds.right);
  });

  it("children translate when the parent group moves", () => {
    const solver = new ConstraintSolver();
    const g1 = new Group("g1", "Plant Site", { padding: 25, headerHeight: 35 });
    const s1 = new Shape("s1", "PLC", 100, 50).at(100, 100);
    g1.add(s1);
    const g2 = new Group("g2", "Cloud", { padding: 30, headerHeight: 40 }).rightOf(g1, { margin: 80, align: "top" });
    const s2 = new Shape("s2", "Broker", 120, 60);
    const s3 = new Shape("s3", "Historian", 120, 60).below(s2, { margin: 20, align: "left" });
    g2.add(s2, s3);
    solver.add(g1, s1, g2, s2, s3);
    solver.solve();
    expect(g2.bounds.left).toBe(g1.bounds.right + 80);
    expect(g2.bounds.top).toBe(g1.bounds.top);
    expect(s2.bounds.left).toBe(g2.bounds.left + g2.padding);
    expect(s2.bounds.top).toBe(g2.bounds.top + g2.padding + g2.headerHeight);
    expect(s3.bounds.left).toBe(s2.bounds.left);
    expect(s3.bounds.top).toBe(s2.bounds.bottom + 20);
    expect(g2.bounds.right).toBe(s2.bounds.right + g2.padding);
    expect(g2.bounds.bottom).toBe(s3.bounds.bottom + g2.padding);
  });

  it("nested groups and three levels", () => {
    const solver = new ConstraintSolver();
    const outer = new Group("outer", "Enterprise Site", { padding: 40, headerHeight: 50 }).at(200, 200, Anchor.TOP_LEFT);
    const inner = new Group("inner", "Control Zone", { padding: 20, headerHeight: 30 });
    const s1 = new Shape("s1", "Safety Controller", 100, 50);
    inner.add(s1);
    outer.add(inner);
    solver.add(outer, inner, s1);
    solver.solve();
    expect([outer.bounds.left, outer.bounds.top]).toEqual([200, 200]);
    expect(inner.bounds.left).toBe(outer.bounds.left + outer.padding);
    expect(inner.bounds.top).toBe(outer.bounds.top + outer.padding + outer.headerHeight);
    expect(s1.bounds.left).toBe(inner.bounds.left + inner.padding);
    expect(s1.bounds.top).toBe(inner.bounds.top + inner.padding + inner.headerHeight);
    expect(outer.bounds.right).toBe(inner.bounds.right + outer.padding);
    expect(outer.bounds.bottom).toBe(inner.bounds.bottom + outer.padding);

    const s2 = new ConstraintSolver();
    const root = new Group("root", "L1", { padding: 30, headerHeight: 40 }).at(100, 100);
    const mid = new Group("mid", "L2", { padding: 20, headerHeight: 30 });
    const leaf = new Group("leaf", "L3", { padding: 10, headerHeight: 20 });
    const item = new Shape("item", "Item", 60, 30);
    leaf.add(item);
    mid.add(leaf);
    root.add(mid);
    s2.add(root);
    s2.solve();
    expect([root.bounds.left, root.bounds.top]).toEqual([100, 100]);
    expect(mid.bounds.left).toBe(root.bounds.left + 30);
    expect(mid.bounds.top).toBe(root.bounds.top + 30 + 40);
    expect(leaf.bounds.left).toBe(mid.bounds.left + 20);
    expect(leaf.bounds.top).toBe(mid.bounds.top + 20 + 30);
    expect(item.bounds.left).toBe(leaf.bounds.left + 10);
    expect(item.bounds.top).toBe(leaf.bounds.top + 10 + 20);
  });

  it("the solver finds children that were not added explicitly", () => {
    const solver = new ConstraintSolver();
    const g1 = new Group("g1", "Auto Add Group", { padding: 20 });
    const s1 = new Shape("s1", "Child Shape", 100, 50);
    g1.add(s1);
    solver.add(g1);
    solver.solve();
    expect([s1.bounds.width, s1.bounds.height, g1.bounds.width]).toEqual([100, 50, 140]);
  });

  it("group to shape and shape to group", () => {
    const solver = new ConstraintSolver();
    const lead = new Shape("s_lead", "Leader", 100, 50).at(50, 50);
    const g = new Group("g", "Follower", { padding: 20, headerHeight: 30 }).rightOf(lead, { margin: 40, align: "top" });
    const child = new Shape("s_child", "Child", 80, 40);
    g.add(child);
    const trail = new Shape("s_trail", "Trailer", 90, 45).rightOf(g, { margin: 30, align: "center" });
    solver.add(lead, g, child, trail);
    solver.solve();
    expect(g.bounds.left).toBe(lead.bounds.right + 40);
    expect(g.bounds.top).toBe(lead.bounds.top);
    expect(trail.bounds.left).toBe(g.bounds.right + 30);
    expect(trail.bounds.center.y).toBeCloseTo(g.bounds.center.y, 9);
  });

  it("invalid direction, invalid align, cycle and duplicate child id", () => {
    for (const [direction, align, msg] of [
      ["diagonal", "top", /Unknown direction/],
      ["right", "invalid_align", /Unknown align/],
    ] as const) {
      const solver = new ConstraintSolver();
      const g1 = new Group("g1", "G1", { padding: 20 }).at(0, 0);
      const g2 = new Group("g2", "G2", { padding: 20 });
      g2.constraints.push(Constraint.fromDict({ type: "relative_dir", target: g1, direction, margin: 10, align }));
      solver.add(g1, g2);
      expect(() => solver.solve()).toThrow(msg);
    }
    const solver = new ConstraintSolver();
    const a = new Group("g1", "G1");
    const b = new Group("g2", "G2");
    a.rightOf(b);
    b.rightOf(a);
    solver.add(a, b);
    expect(() => solver.solve()).toThrow(RuntimeError);

    const s = new ConstraintSolver();
    const ga = new Group("g1", "G1");
    const gb = new Group("g2", "G2");
    ga.add(new Shape("clash_id", "S1"));
    gb.add(new Shape("clash_id", "S2"));
    s.add(ga, gb);
    expect(() => s.solve()).toThrow(/Duplicate element id 'clash_id'/);
  });
});

describe("group layout engines", () => {
  it("vertical, horizontal and grid presets", () => {
    const gv = new Group("gv", "V", { padding: 20, headerHeight: 30 });
    const [v1, v2, v3] = [1, 2, 3].map((n) => new Shape(`v${n}`, `V${n}`, 80, 40));
    gv.add(v1!, v2!, v3!).verticalFlow({ margin: 15, align: "left" });
    const sv = new ConstraintSolver();
    sv.add(gv, v1!, v2!, v3!);
    sv.solve();
    expect(v2!.bounds.top).toBe(v1!.bounds.bottom + 15);
    expect(v3!.bounds.top).toBe(v2!.bounds.bottom + 15);
    expect(new Set([v1!.bounds.left, v2!.bounds.left, v3!.bounds.left]).size).toBe(1);

    const gh = new Group("gh", "H", { padding: 20, headerHeight: 30 });
    const [h1, h2, h3] = [1, 2, 3].map((n) => new Shape(`h${n}`, `H${n}`, 60, 40));
    gh.add(h1!, h2!, h3!).horizontalFlow(25, "top");
    const sh = new ConstraintSolver();
    sh.add(gh, h1!, h2!, h3!);
    sh.solve();
    expect(h2!.bounds.left).toBe(h1!.bounds.right + 25);
    expect(h3!.bounds.left).toBe(h2!.bounds.right + 25);
    expect(new Set([h1!.bounds.top, h2!.bounds.top, h3!.bounds.top]).size).toBe(1);

    const gg = new Group("gg", "Grid", { padding: 20, headerHeight: 30 });
    const [g1, g2, g3, g4] = [1, 2, 3, 4].map((n) => new Shape(`g${n}`, `G${n}`, 50, 30));
    gg.add(g1!, g2!, g3!, g4!).grid({ columns: 2, marginX: 10, marginY: 15 });
    const sg = new ConstraintSolver();
    sg.add(gg, g1!, g2!, g3!, g4!);
    sg.solve();
    expect(g2!.bounds.left).toBe(g1!.bounds.right + 10);
    expect(g2!.bounds.top).toBe(g1!.bounds.top);
    expect(g3!.bounds.top).toBe(g1!.bounds.bottom + 15);
    expect(g3!.bounds.left).toBe(g1!.bounds.left);
    expect(g4!.bounds.left).toBe(g3!.bounds.right + 10);
    expect(g4!.bounds.top).toBe(g3!.bounds.top);
  });

  it("flow() with engine objects, dynamic re-layout and a custom engine", () => {
    const g1 = new Group("g1", "Vertical Group");
    const [s1, s2, s3] = ["s1", "s2", "s3"].map((id) => new Shape(id, id.toUpperCase(), 100, 50));
    g1.add(s1!, s2!, s3!);
    g1.flow(new VerticalFlowLayout({ margin: 30, align: "center" }));
    expect(s2!.constraints).toHaveLength(1);
    const c = s2!.constraints[0] as RelativeConstraint;
    expect([c.direction, c.margin, c.align, c.autoLayout]).toEqual(["below", 30, "center", true]);
    expect(g1.layoutMode).toBe("vertical_flow");

    const g2 = new Group("g2", "Horizontal Group");
    const [h1, h2] = ["h1", "h2"].map((id) => new Shape(id, id.toUpperCase(), 100, 50));
    g2.add(h1!, h2!);
    g2.flow(new HorizontalFlowLayout({ margin: 15, align: "bottom" }));
    const hc = h2!.constraints[0] as RelativeConstraint;
    expect([hc.direction, hc.margin, hc.align]).toEqual(["right", 15, "bottom"]);

    const g3 = new Group("g3", "Grid Group");
    const shapes = [0, 1, 2, 3].map((i) => new Shape(`g_${i}`, `G${i}`, 50, 30));
    g3.add(...shapes);
    g3.flow(new GridLayout({ columns: 2, marginX: 10, marginY: 20 }));
    const rc = (i: number): RelativeConstraint => shapes[i]!.constraints[0] as RelativeConstraint;
    expect([rc(1).direction, rc(1).target]).toEqual(["right", shapes[0]]);
    expect([rc(2).direction, rc(2).target]).toEqual(["below", shapes[0]]);
    expect([rc(3).direction, rc(3).target]).toEqual(["right", shapes[2]]);

    // adding a child re-applies the layout
    const h3 = new Shape("h3", "H3", 100, 50);
    g2.add(h3);
    expect(h3.constraints).toHaveLength(1);
    expect((h3.constraints[0] as RelativeConstraint).target).toBe(h2);

    // custom pluggable engine
    class ReverseVerticalLayout implements GroupLayoutEngine {
      mode = "reverse_vertical";
      apply(group: Group): void {
        const children = group.children;
        for (const ch of children) ch.constraints = ch.constraints.filter((k) => !k.get("_auto_layout"));
        for (let i = 1; i < children.length; i++) {
          children[i]!.constraints.push(
            new RelativeConstraint({ target: children[i - 1], direction: "above", margin: 10, align: "center", autoLayout: true }),
          );
        }
      }
    }
    const gc = new Group("g_custom", "Custom Group");
    const c1 = new Shape("c1", "C1");
    const c2 = new Shape("c2", "C2");
    gc.add(c1, c2);
    gc.flow(new ReverseVerticalLayout());
    expect((c2.constraints[0] as RelativeConstraint).direction).toBe("above");
    expect(gc.layoutMode).toBe("reverse_vertical");
  });

  it("flow() by registered name, and the unknown-name error", () => {
    const g = new Group("g", "G");
    const a = new Shape("a", "A");
    const b = new Shape("b", "B");
    g.add(a, b).flow("vertical", { margin: 12 });
    expect((b.constraints[0] as RelativeConstraint).margin).toBe(12);
    expect(g.layoutMode).toBe("vertical");
    expect(() => g.flow("nonexistent_mode")).toThrow(/Unknown group layout mode: 'nonexistent_mode'/);
    expect(() => getGroupLayoutEngine("nonexistent_mode")).toThrow(ValueError);
  });
});
