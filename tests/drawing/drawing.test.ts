import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ARROW_STYLES,
  KAPPA,
  PathItem,
  TextItem,
  arcToCubics,
  arrowLength,
  arrowTrim,
  arrowhead,
  commandsBbox,
  ellipse,
  hatchSegments,
  itemsBbox,
  itemsSvg,
  parsePath,
  polyline,
  rect,
  svgD,
  transform,
  translate,
  type Command,
} from "../../src/drawing.js";
import { Point, Rect, mm, pt, toPx } from "../../src/geometry.js";
import { pyRepr } from "../../src/py/format.js";
import { TextStyle, layout } from "../../src/text/index.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/drawing.json", import.meta.url), "utf8"));

const R = (v: number): string => pyRepr(v);
const cmds = (cs: readonly Command[]): any => cs.map((c) => [c[0], ...c.slice(1).map((v) => R(v as number))]);
const dec = (cs: any[][]): Command[] => cs.map((c) => [c[0], ...c.slice(1).map(Number)] as unknown as Command);
const rectEnc = (r: Rect): string[] => [R(r.x), R(r.y), R(r.width), R(r.height)];
const call = (fn: () => unknown, enc: (v: any) => any = (v) => v): any => {
  try {
    return { out: enc(fn()) };
  } catch (e: any) {
    return { error: e.name, message: e.message };
  }
};
const pt2 = (a: number[]): Point => new Point(a[0]!, a[1]!);

describe("path builders against CPython", () => {
  it("polyline", () => {
    for (const c of corpus.polyline) {
      const r = polyline(c.points, c.closed);
      expect(cmds(r)).toEqual(c.out);
      expect(svgD(r)).toBe(c.d);
    }
    for (const c of corpus.polyline_points) {
      expect(cmds(polyline(c.points.map(pt2), true))).toEqual(c.out);
    }
  });
  it("rect and ellipse", () => {
    for (const c of corpus.rect) {
      expect(cmds(rect(c.args[0], c.args[1], c.args[2], c.args[3]))).toEqual(c.out);
      expect(svgD(rect(c.args[0], c.args[1], c.args[2], c.args[3]))).toBe(c.d);
    }
    for (const c of corpus.ellipse) {
      const r = c.ry ? ellipse(c.args[0], c.args[1], c.args[2], c.args[3]) : ellipse(c.args[0], c.args[1], c.args[2]);
      expect(cmds(r)).toEqual(c.out);
      if (c.d) expect(svgD(r)).toBe(c.d);
    }
  });
  it("translate and transform", () => {
    for (const c of corpus.translate) expect(cmds(translate(dec(c.in), c.args[0], c.args[1]))).toEqual(c.out);
    for (const c of corpus.transform) {
      expect(cmds(transform(dec(c.in), c.args[0], c.args[1], c.args[2], c.args[3]))).toEqual(c.out);
    }
  });
  it("svg_d", () => {
    for (const c of corpus.svg_d) expect(svgD(dec(c.in))).toBe(c.out);
  });
  it("commands_bbox", () => {
    for (const c of corpus.commands_bbox) {
      expect(rectEnc(commandsBbox(dec(c.in)))).toEqual(c.out);
      expect(rectEnc(new PathItem(dec(c.in)).bbox())).toEqual(c.item);
    }
  });
  it("hatch_segments", () => {
    for (const c of corpus.hatch) {
      const r = c.angle === null ? hatchSegments(c.poly) : hatchSegments(c.poly, c.angle, c.gap);
      expect(r.map((s) => s.map((p) => p.map(R)))).toEqual(c.out);
    }
  });
  it("KAPPA", () => expect(R(KAPPA)).toBe(corpus.kappa));
});

describe("parse_path and arcs against CPython", () => {
  it("parse_path, including errors", () => {
    for (const c of corpus.parse_path) expect(call(() => parsePath(c.d), cmds), c.d).toEqual({ ...(c.out ? { out: c.out } : {}), ...(c.error ? { error: c.error, message: c.message } : {}) });
  });
  it("arc_to_cubics", () => {
    // glibc's sin/cos/tan are not correctly rounded for every input, while py/math is; a
    // handful of arcs may differ in the last bit. Those are checked to 1e-12 and counted.
    let near = 0;
    for (const c of corpus.arc) {
      const r = call(() => arcToCubics(c.p0, c.rx, c.ry, c.rot, c.large, c.sweep, c.p1), cmds);
      const want = { ...(c.out ? { out: c.out } : {}), ...(c.error ? { error: c.error, message: c.message } : {}) };
      if (JSON.stringify(r) === JSON.stringify(want)) continue;
      near++;
      expect(r.out.length).toBe(c.out.length);
      r.out.forEach((cmd: string[], i: number) =>
        cmd.forEach((v, j) => {
          if (j > 0) expect(Math.abs(Number(v) - Number(c.out[i][j])) / Math.max(1, Math.abs(Number(v)))).toBeLessThan(1e-12);
        }),
      );
    }
    expect(near).toBeLessThanOrEqual(2);
  });
});

describe("arrowheads against CPython", () => {
  it("arrow_length and arrow_trim", () => {
    for (const c of corpus.arrow_length) expect(R(arrowLength(c.sw, c.size))).toBe(c.out);
    for (const c of corpus.arrow_trim) expect(R(arrowTrim(c.style, c.length))).toBe(c.out);
    expect([...ARROW_STYLES]).toEqual(corpus.arrow_styles);
  });
  it("arrowhead", () => {
    for (const c of corpus.arrowhead) {
      const r = call(
        () => arrowhead(pt2(c.tip), pt2(c.dir), c.style, c.length, "#112233", c.sw),
        (items: PathItem[]) =>
          items.map((i) => ({
            cmds: cmds(i.commands), fill: i.fill, stroke: i.stroke, sw: R(i.strokeWidth), join: i.linejoin,
            cap: i.linecap, svg: i.toSvg(), bbox: rectEnc(i.bbox()),
          })),
      );
      expect(r).toEqual({ ...(c.out ? { out: c.out } : {}), ...(c.error ? { error: c.error, message: c.message } : {}) });
    }
  });
});

describe("PathItem and TextItem against CPython", () => {
  it("PathItem.to_svg and bbox", () => {
    for (const c of corpus.path_item) {
      const k = c.kw;
      const item = new PathItem(dec(c.cmds), {
        fill: k.fill, stroke: k.stroke, strokeWidth: k.stroke_width, dash: k.dash, opacity: k.opacity,
        fillOpacity: k.fill_opacity, linejoin: k.linejoin, linecap: k.linecap, strokeWidthIsInt: c.sw_int,
      });
      expect(item.toSvg(c.indent)).toBe(c.svg);
      expect(rectEnc(item.bbox())).toEqual(c.bbox);
    }
  });
  it("TextItem.to_svg and bbox", () => {
    for (const c of corpus.text_item) {
      const blk = layout(c.text, new TextStyle({ size: c.size, weight: c.weight }), c.max_width);
      const item = new TextItem(blk, c.x, c.y, {
        anchor: c.anchor, valign: c.valign, fill: c.extra.fill, fontFamily: c.extra.font_family, precise: c.extra.precise,
      });
      expect(call(() => item.bbox(), rectEnc)).toEqual(c.bbox);
      if (c.svg !== null) expect(call(() => item.toSvg("  "))).toEqual(c.svg);
    }
    const d = corpus.text_item_default;
    const item = new TextItem(layout("Default", new TextStyle({ size: 12.0 })), 5.0, 6.0);
    expect([item.anchor, item.valign, item.fill, item.fontFamily, item.precise]).toEqual([d.anchor, d.valign, d.fill, d.font_family, d.precise]);
    expect(item.toSvg()).toBe(d.svg);
    expect(rectEnc(item.bbox())).toEqual(d.bbox);
  });
  it("itemsSvg and itemsBbox", () => {
    const blk = layout("Label", new TextStyle({ size: 12.0 }));
    const items = [
      new PathItem(rect(0, 0, 10, 10), { fill: "#eee", stroke: "#111", strokeWidth: 1.0 }),
      new TextItem(blk, 50.0, 20.0, { anchor: "start", valign: "top" }),
      new PathItem(ellipse(-20.0, 30.0, 5.0)),
    ];
    const o = corpus.items;
    expect(itemsSvg(items, "   ")).toEqual(o.svg);
    expect(rectEnc(itemsBbox(items)!)).toEqual(o.bbox);
    expect(rectEnc(itemsBbox(items.slice(0, 1))!)).toEqual(o.bbox_one);
    expect(itemsBbox([])).toBeNull();
    expect(itemsSvg([])).toEqual(o.svg_empty);
  });
});

// Ports of tests/test_drawing.py
describe("test_drawing.py", () => {
  it("relative and shorthand commands become absolute lines and cubics", () => {
    const c = parsePath("M 10 10 h 20 v 20 l -5 5 H 0 V 10 z");
    expect(c.map((x) => x[0])).toEqual(["M", "L", "L", "L", "L", "L", "Z"]);
    expect(c[1]).toEqual(["L", 30.0, 10.0]);
    expect(c[3]).toEqual(["L", 25.0, 35.0]);
    expect(c[4]).toEqual(["L", 0.0, 35.0]);
    expect(c[5]).toEqual(["L", 0.0, 10.0]);
  });
  it("implicit lineto after moveto and compact numbers", () => {
    expect(parsePath("M0,0 10,0 10-5")).toEqual([["M", 0, 0], ["L", 10, 0], ["L", 10, -5]]);
  });
  it("quadratic becomes cubic with same ends and peak", () => {
    const c = parsePath("M 0 0 Q 50 100 100 0");
    expect(c[1]![0]).toBe("C");
    expect(c[1]!.slice(5)).toEqual([100, 0]);
    expect(commandsBbox(c).bottom).toBeCloseTo(50.0, 6);
  });
  it("smooth curve reflects the previous control point", () => {
    expect(parsePath("M 0 0 C 0 10 10 10 10 0 S 20 -10 20 0")[2]!.slice(1, 3)).toEqual([10, -10]);
  });
  it.each([[0, 50.0], [1, -50.0]])("half circle arc goes the way sweep %i says", (sweep, expectedY) => {
    const box = commandsBbox(parsePath(`M 0 0 A 50 50 0 1 ${sweep} 100 0`));
    expect(box.x).toBeCloseTo(0.0, 6);
    expect(box.right).toBeCloseTo(100.0, 6);
    const extreme = expectedY > 0 ? box.bottom : box.top;
    expect(Math.abs(extreme - expectedY)).toBeLessThan(0.05);
  });
  it("arc points stay on the circle", () => {
    const c = parsePath("M 100 50 A 50 50 0 0 1 50 100");
    const [, x1, y1, x2, y2, x, y] = c[1]! as unknown as number[];
    const mx = (100 + 3 * x1! + 3 * x2! + x!) / 8;
    const my = (50 + 3 * y1! + 3 * y2! + y!) / 8;
    expect(Math.abs(Math.hypot(mx - 50, my - 50) - 50.0)).toBeLessThan(0.02);
  });
  it("arc with too small radius is scaled up, not rejected", () => {
    expect(commandsBbox(parsePath("M 0 0 A 1 1 0 0 1 100 0")).width).toBeCloseTo(100.0, 6);
  });
  it.each(["10 10 L 5 5", "M 0 0 L 5", "M 0 0 X 5 5", "M 0 0 L a b"])("malformed path data %s is rejected", (bad) => {
    expect(() => parsePath(bad)).toThrow(/./);
    try {
      parsePath(bad);
    } catch (e: any) {
      expect(e.name).toBe("ValueError");
    }
  });
  it("translate and svg round trip", () => {
    const c = translate(polyline([[0, 0], [10, 0], [10, 10]], true), 5, 7);
    expect(svgD(c)).toBe("M 5.0 7.0 L 15.0 7.0 L 15.0 17.0 Z");
    expect(parsePath(svgD(c))).toEqual(c);
  });
  it("ellipse bbox", () => {
    const b = commandsBbox(ellipse(50, 40, 30, 10));
    [b.x, b.y, b.width, b.height].forEach((v, i) => expect(v).toBeCloseTo([20, 30, 60, 20][i]!, 6));
  });
  it("path item svg omits what is not set", () => {
    const svg = new PathItem(polyline([[0, 0], [4, 0]]), { stroke: "#000", strokeWidth: 1.5, dash: "2,2" }).toSvg();
    expect(svg).toContain('fill="none"');
    expect(svg).toContain('stroke-width="1.5"');
    expect(svg).toContain('stroke-dasharray="2,2"');
    expect(svg).not.toContain("opacity");
    expect(new PathItem(polyline([[0, 0], [4, 0], [4, 4]], true), { fill: "#ccc" }).toSvg()).not.toContain("stroke=");
  });
  it.each(["triangle", "stealth", "open", "diamond", "circle", "bar"])("arrowhead %s has its point at the tip and lies behind it", (style) => {
    const length = 12.0;
    const items = arrowhead(new Point(100.0, 50.0), new Point(1.0, 0.0), style, length, "#000", 1.0);
    expect(items.length).toBeGreaterThan(0);
    const box = items[0]!.bbox();
    expect(Math.abs(box.right - 100.0)).toBeLessThan(0.01);
    expect(box.left).toBeGreaterThanOrEqual(100.0 - length - 0.01);
    expect(Math.abs(box.center.y - 50.0)).toBeLessThan(0.01);
  });
  it("arrowhead follows the direction", () => {
    const box = arrowhead(new Point(0.0, 0.0), new Point(0.0, -2.0), "triangle", 10.0, "#000", 1.0)[0]!.bbox();
    expect(box.top).toBeCloseTo(0.0, 6);
    expect(box.bottom).toBeCloseTo(10.0, 6);
  });
  it("none draws nothing and unknown is an error", () => {
    expect(arrowhead(new Point(0, 0), new Point(1, 0), "none", 10, "#000", 1)).toEqual([]);
    expect(() => arrowhead(new Point(0, 0), new Point(1, 0), "fancy", 10, "#000", 1)).toThrow(/arrowhead must be one of/);
  });
  it("arrow size scales with weight but has a floor", () => {
    expect(arrowLength(1.0)).toBe(arrowLength(0.5));
    expect(arrowLength(0.5)).toBe(9.0);
    expect(arrowLength(3.0)).toBe(18.0);
    expect(arrowLength(3.0, 2.0)).toBe(36.0);
    expect(arrowTrim("open", 10.0)).toBe(0.0);
    expect(arrowTrim("triangle", 10.0)).toBeGreaterThan(0.0);
  });
  it("lengths with units", () => {
    expect(toPx(12)).toBe(12.0);
    expect(toPx("12")).toBe(12.0);
    expect(toPx(" 12px ")).toBe(12.0);
    expect(toPx("72pt")).toBeCloseTo(96.0, 9);
    expect(toPx("1in")).toBe(96.0);
    expect(toPx("25.4mm")).toBeCloseTo(96.0, 9);
    expect(toPx("2.54cm")).toBeCloseTo(96.0, 9);
    expect(mm(25.4)).toBeCloseTo(96.0, 9);
    expect(pt(72)).toBeCloseTo(96.0, 9);
    expect(() => toPx("12 furlongs")).toThrow(/./);
  });
});
