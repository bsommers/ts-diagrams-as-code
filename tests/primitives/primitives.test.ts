import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Shape, SpanConstraint } from "../../src/elements.js";
import { Point } from "../../src/geometry.js";
import { Band, Bracket, Caption, Path, Polygon, Polyline, SolidShape, Text } from "../../src/primitives.js";
import { Solid, cornerPlanes, isometric, oblique } from "../../src/solids.js";
import { Style } from "../../src/style.js";
import { getTheme } from "../../src/theme.js";
import { pyRepr } from "../../src/py/format.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/primitives.json", import.meta.url), "utf8"));

const paper = getTheme("paper");
const dark = getTheme("iiot_dark_gold");

/** Encode like the corpus: a number is an int where the expected value holds a number, else a float repr. */
function like(v: any, exp: any): any {
  if (typeof v === "number") return typeof exp === "number" ? v : pyRepr(v);
  if (v instanceof Point) return { Point: [pyRepr(v.x), pyRepr(v.y)] };
  if (Array.isArray(v)) return v.map((x, i) => like(x, Array.isArray(exp) ? exp[i] : undefined));
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, like(x, exp && typeof exp === "object" ? exp[k] : undefined)]));
  }
  return v;
}

function eq(label: string, fn: () => unknown, expected: any): void {
  let got: any;
  try {
    got = { out: like(fn(), expected.out) };
  } catch (e: any) {
    got = { error: e.name, message: e.message };
  }
  expect(got, label).toEqual(expected);
}

function solidOf(spec: any): any {
  const [[kind, args]] = Object.entries(spec) as [string, any][];
  switch (kind) {
    case "box":
      return Solid.box(args[0], args[1], args[2]);
    case "prism":
      return Solid.prism(args[0], args[1]);
    case "stepped":
      return Solid.stepped(args[0], args[1]);
    case "hull":
      return Solid.hull(args[0]);
    case "pyramid":
      return Solid.pyramid(args[0], args[1]);
    case "clip":
      return solidOf(args[0]).clip(args[1], args[2]);
    case "cutaway_corner":
      return solidOf(args[0]).cutaway(cornerPlanes(args[1], args[2]));
  }
  throw new Error(kind);
}

const projOf = (s: any[]) => (s[0] === "oblique" ? oblique(...(s.slice(1) as [number?, number?])) : isometric());
const pointOf = (p: any) => (Array.isArray(p) ? p : new Point(p.Point[0], p.Point[1]));

function optsOf(opts: any): any {
  const out: any = {};
  for (const [k, v] of Object.entries(opts) as [string, any][]) {
    if (k === "projection") out[k] = projOf(v);
    else if (k === "cut") out[k] = [v[0], v[1]];
    else if ((k === "style" || k === "childStyle") && v && typeof v === "object") out[k] = new Style(v);
    else out[k] = v;
  }
  return out;
}

function build(spec: any): any {
  const a = spec.args ?? [];
  const o = optsOf(spec.opts ?? {});
  switch (spec.cls) {
    case "Text":
      return new Text(a[0], a[1], o);
    case "Caption":
      return new Caption(a[0], a[1], o);
    case "Bracket":
      return new Bracket(a[0], a[1], o);
    case "Band":
      return new Band(a[0], a[1], o);
    case "Path":
      return new Path(a[0], a[1], a[2], o);
    case "Polygon":
      return new Polygon(a[0], a[1].map(pointOf), a[2], o);
    case "Polyline":
      return new Polyline(a[0], a[1].map(pointOf), a[2], o);
    case "SolidShape":
      return new SolidShape(a[0], solidOf(a[1]), a[2], o);
  }
  throw new Error(spec.cls);
}

const SNAKE_KEYS = [
  "size", "bold", "italic", "small_caps", "font", "align", "color", "max_width", "line_height", "padding", "gap", "side",
  "shape", "depth", "font_size", "length", "scale", "hidden", "face_opacity", "cut_size", "cut_fill", "cap_fill",
  "cap_hatch", "cap_gap", "note_width", "note_side", "min_width", "min_height", "notes", "header_height",
];
const camel = (s: string): string => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function constraintsOf(p: any): any[] {
  return p.constraints.map((c: any) =>
    c instanceof SpanConstraint ? [c.type, c.side, c.gap, (c.target as any)?.id ?? null, (c.other as any)?.id ?? null] : [c.type],
  );
}

function state(p: any): any {
  const d: any = {
    id: p.id,
    label: p.label,
    kind: "kind" in p ? p.kind : null,
    width: p.width,
    height: p.height,
    bounds: [p.bounds.x, p.bounds.y, p.bounds.width, p.bounds.height],
    metadata: [...p.metadata.entries()],
    z: p.z,
    obstacle: p.obstacle,
    annotation: p.annotation,
    floating: p.floating,
    self_placed: p.selfPlaced,
    fit_label: "fitLabel" in p ? p.fitLabel : null,
    icon: "icon" in p ? p.icon : null,
    constraints: constraintsOf(p),
  };
  for (const k of SNAKE_KEYS) {
    const ck = camel(k);
    if (ck in p) d[k] = p[ck] === undefined ? null : p[ck];
  }
  if ("commands" in p) d.commands = p.commands.map((c: any) => [...c]);
  if ("caps" in p) d.caps = [...p.caps].sort((a: number, b: number) => a - b);
  if ("block" in p) d.block = [p.block.width, p.block.height];
  if ("projection" in p) d.projection = p.projection.name;
  return d;
}

describe("primitives", () => {
  for (const c of corpus.cases) {
    it(c.name, () => {
      if (c.error) {
        let got: any = null;
        try {
          build(c.spec);
        } catch (e: any) {
          got = { error: e.name, message: e.message };
        }
        expect(got, c.name).toEqual({ error: c.error, message: c.message });
        return;
      }
      const p = build(c.spec);
      if (c.at) p.at(c.at[0], c.at[1]);
      expect(like(state(p), c.state), `${c.name} state`).toEqual(c.state);
      for (const d of c.draw) {
        const theme = d.theme === "paper" ? paper : dark;
        eq(`${c.name} draw ${d.theme} ${JSON.stringify(d.style)}`, () => p.draw(new Style(d.style), theme).map((i: any) => i.toSvg()), d.items);
      }
      if (c.extra) extra(c, p);
    });
  }
});

function extra(c: any, p: any): void {
  const x = c.extra;
  if (c.name.startsWith("solid_")) {
    const pts = [[0.0, 0.0, 0.0], [10.0, 20.0, 30.0], [-5.5, 3.25, 7.0]];
    expect(pts.map((q, i) => like(p.locate(q), x.locate[i]))).toEqual(x.locate);
    const e = p.extent();
    expect(like([e.x, e.y, e.width, e.height], x.extent)).toEqual(x.extent);
  } else if (c.name.startsWith("bracket_spanning")) {
    const a = new Shape("a", "A", 80, 40).at(100, 100);
    const cc = new Shape("c", "C", 80, 40).at(100, 200);
    p.spanning(a, cc, 12);
    p.spanning(a);
    p.setLength(123);
    expect(like(constraintsOf(p), x.constraints)).toEqual(x.constraints);
    expect(like(state(p), x.state)).toEqual(x.state);
  } else if (c.name === "band_note") {
    expect(p.note("one")).toBe(p);
    p.note("two");
    expect(p.notes).toEqual(x.notes);
    expect(x.chained).toBe(true);
  } else if (c.name.startsWith("band_")) {
    const kids = [new Shape("k1", "K1", 80, 40).at(100, 100), new Shape("k2", "K2", 60, 30).at(220, 160)];
    p.add(...kids);
    const b1 = p.calculateBounds();
    expect(like([b1.x, b1.y, b1.width, b1.height], x.bounds)).toEqual(x.bounds);
    expect(like([p.width, p.height], x.size)).toEqual(x.size);
    expect(like(p.noteBlocks().map((k: any) => [k.width, k.height]), x.note_blocks)).toEqual(x.note_blocks);
    eq("note_items", () => p.noteItems(paper).map((i: any) => i.toSvg()), x.note_items);
    expect(like(p.noteColumn, x.note_column)).toEqual(x.note_column);
  }
}
