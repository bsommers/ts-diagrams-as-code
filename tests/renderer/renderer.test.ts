import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { base64Encode } from "../../src/base64.js";
import { Edge } from "../../src/connections.js";
import { PathItem } from "../../src/drawing.js";
import { PathKind, Point, Rect, RoutedPath } from "../../src/geometry.js";
import { Group } from "../../src/groups.js";
import { Shape } from "../../src/elements.js";
import { OVERLAY_IDS } from "../../src/renderer_interactive.js";
import {
  SVGRenderer,
  fixPrecision,
  fontFaceCss,
  resolveScale,
  resolveShadow,
  renderDiagramSvg,
  type RenderDiagram,
} from "../../src/renderer_svg.js";
import { Style } from "../../src/style.js";
import { THEMES, Theme } from "../../src/theme.js";
import { pyRepr } from "../../src/py/format.js";
import { compareText, type Verdict } from "../conformance/compare.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/renderer.json", import.meta.url), "utf8"));
const FONT_BYTES = new Uint8Array([...Array(256).keys(), ...Array(256).keys(), ...Array(256).keys(), 0, 1, 0x77, 0x4f, 0x46, 0x32]);

const camel = (s: string): string => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
/** JSON number, or `{f: "inf"}`. */
const val = (v: any): any => (v !== null && typeof v === "object" && !Array.isArray(v) && "f" in v ? Number(v.f.replace("inf", "Infinity")) : v);
const dec = (v: any): any => {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map(dec);
  if ("f" in v) return val(v);
  if ("d" in v) return new Map(v.d.map(([k, x]: [string, any]) => [k, dec(x)]));
  return v;
};
const style = (s: any): Style | null => {
  if (s === null) return null;
  const init: any = {};
  for (const [k, v] of Object.entries(s)) if (v !== null) init[camel(k)] = dec(v);
  return new Style(init);
};
const rect = (b: any[]): Rect => new Rect(val(b[0]), val(b[1]), val(b[2]), val(b[3]));
const path = (p: any): RoutedPath | null =>
  p === null ? null : new RoutedPath(p.kind as PathKind, p.points.map((q: any[]) => new Point(val(q[0]), val(q[1]))), val(p.corner_radius));
const theme = (t: any): Theme => {
  const init: any = {};
  for (const [k, v] of Object.entries(t)) init[camel(k)] = dec(v);
  return new Theme(init);
};
/** A pre-rendered draw item: the SVG the Python item wrote. */
const fake = (svg: string): any => ({ toSvg: () => svg });

interface Built {
  theme: Theme;
  width: number;
  height: number;
  shapes: Shape[];
  groups: Group[];
  edges: Edge[];
  routes: Map<Edge, RoutedPath>;
}

/** Rebuild the solved diagram of a corpus scene with the ported classes. */
function build(sc: any): Built {
  const th = theme(sc.theme);
  const shapes: Shape[] = sc.shapes.map((r: any) => {
    const s = new Shape(r.id, r.label ?? "", {
      kind: r.kind ?? undefined,
      icon: r.icon,
      labelPosition: r.label_position,
      z: val(r.z),
      style: style(r.style),
      metadata: new Map(r.metadata.map(([k, v]: [string, any]) => [k, dec(v)])),
    } as any);
    (s as any).kind = r.kind;
    s.bounds = rect(r.bounds);
    if (r.type !== "Shape" && "drawn" in r) {
      const drawn = r.drawn;
      (s as any).draw = () => (drawn === null ? null : drawn.map(fake));
    }
    return s;
  });
  const groups: Group[] = sc.groups.map((r: any) => {
    const g = new Group(r.id, r.label ?? "", { padding: val(r.padding), headerHeight: val(r.header_height), style: style(r.style), childStyle: style(r.child_style), metadata: new Map(r.metadata.map(([k, v]: [string, any]) => [k, dec(v)])) });
    g.bounds = rect(r.bounds);
    if (r.notes !== null) (g as any).noteItems = () => r.notes.map(fake);
    return g;
  });
  const at = (ref: any[] | null): any => (ref === null ? null : ref[0] === "s" ? shapes[ref[1]] : groups[ref[1]]);
  sc.shapes.forEach((r: any, i: number) => {
    shapes[i]!.parent = at(r.parent);
    (shapes[i] as any).children = r.children.map(at);
  });
  sc.groups.forEach((r: any, i: number) => {
    groups[i]!.parent = at(r.parent);
  });
  const edges: Edge[] = [];
  const routes = new Map<Edge, RoutedPath>();
  for (const r of sc.edges) {
    const end = (x: any): any => at(x.ref) ?? { id: x.id ?? "", bounds: null };
    const e = new Edge(end(r.source), end(r.target), {});
    Object.assign(e, {
      label: r.label,
      color: r.color,
      style: r.style,
      width: r.width,
      head: r.head,
      tail: r.tail,
      arrowSize: val(r.arrow_size),
      arrowHead: r.arrow_head,
      arrowTail: r.arrow_tail,
      ellipsis: r.ellipsis,
      z: val(r.z),
      labelWrap: r.label_wrap,
      labelAnchor: r.label_anchor === null ? null : new Point(r.label_anchor[0], r.label_anchor[1]),
      labelOwner: r.label_owned ? e : null,
      metadata: new Map(r.metadata.map(([k, v]: [string, any]) => [k, dec(v)])),
      resolvedPath: path(r.resolved),
    });
    expect(e.customArrows).toBe(r.custom_arrows);
    edges.push(e);
    const route = path(r.route);
    if (route !== null) routes.set(e, route);
  }
  return { theme: th, width: val(sc.width), height: val(sc.height), shapes, groups, edges, routes };
}

const tally: Record<"exact" | "near" | "fail", number> = { exact: 0, near: 0, fail: 0 };
const fails: string[] = [];
function record(name: string, v: Verdict): void {
  tally[v.status]++;
  if (v.status !== "exact") fails.push(`${v.status} ${name}: ${v.detail ?? ""}`);
}

describe("SVG renderer against CPython: whole scenes", () => {
  it("has at least 40 scenes", () => {
    expect(corpus.scenes.length).toBeGreaterThanOrEqual(40);
    expect(corpus.failures).toEqual([]);
  });

  for (const sc of corpus.scenes as any[]) {
    it(sc.case, () => {
      const b = build(sc.scene);
      for (const v of sc.variants as any[]) {
        const o = v.opts;
        const r = new SVGRenderer(b.theme, {
          precision: o.precision,
          crisp: o.crisp,
          shadow: o.shadow,
          scale: o.scale,
          fontFile: o.font_file,
          fontLoader: () => FONT_BYTES,
        });
        const svg = r.render({ elements: b.shapes, groups: b.groups, edges: b.edges, width: b.width, height: b.height, routes: b.routes, interactive: o.interactive });
        record(`${sc.case} [${v.name}]`, compareText(svg, v.svg));
      }
    });
  }

  it("renders through the RenderDiagram interface", () => {
    const sc = corpus.scenes[2];
    const b = build(sc.scene);
    const own = sc.variants[0];
    const o = own.opts;
    const diagram: RenderDiagram = {
      width: b.width, height: b.height, shapes: b.shapes, groups: b.groups, edges: b.edges, routes: b.routes, theme: b.theme,
      precision: o.precision, pixelSnap: o.crisp, shadow: o.shadow, scale: o.scale, fontFile: o.font_file, interactive: o.interactive,
    };
    expect(renderDiagramSvg(diagram)).toBe(own.svg);
  });

  it("reports counts", () => {
    // eslint-disable-next-line no-console
    console.log(`renderer scenes: exact=${tally.exact} near=${tally.near} fail=${tally.fail}`);
    if (fails.length) console.log(fails.slice(0, 20).join("\n")); // eslint-disable-line no-console
    expect(tally.fail).toBe(0);
    expect(tally.near).toBe(0);
  });
});

describe("renderer units against CPython", () => {
  const U = corpus.units;
  it("overlay ids", () => expect([...OVERLAY_IDS]).toEqual(U.overlay_ids));

  it("fix_precision", () => {
    for (const c of U.fix_precision) expect(fixPrecision(c.markup, c.places), c.markup).toBe(c.out);
  });

  const call = (fn: () => unknown): any => {
    try {
      return { out: fn() };
    } catch (e: any) {
      return { error: e.name, message: e.message };
    }
  };

  it("resolve_shadow", () => {
    for (const c of U.shadow) {
      const env = c.env === null ? {} : { DIAGRAMS_AS_CODE_SHADOW: c.env };
      const got = call(() => resolveShadow(c.value, env));
      expect(got, JSON.stringify(c)).toEqual(c.error ? { error: c.error, message: c.message } : { out: c.out });
    }
  });

  it("resolve_scale", () => {
    for (const c of U.scale) {
      const env = c.env === null ? {} : { DIAGRAMS_AS_CODE_SCALE: c.env };
      const got = call(() => resolveScale(val(c.value), env));
      const want = c.error ? { error: c.error, message: c.message } : { out: val(c.out) };
      // NaN as `value` is handled as Python does: `not nan > 0`.
      expect(Object.is(got.out, want.out) || JSON.stringify(got) === JSON.stringify(want), JSON.stringify([c, got])).toBe(true);
    }
  });

  it("font_face_css and base64", () => {
    for (const c of U.font_face) {
      const bytes = Uint8Array.from(Buffer.from(c.bytes, "base64"));
      const got = call(() => fontFaceCss(c.path, c.family, () => bytes));
      if (c.error) {
        // The Python message names the whole host path only for `Path(...).suffix`; both name the suffix.
        expect(got.error).toBe(c.error);
        expect(got.message).toBe(c.message);
      } else expect(got.out, c.path).toBe(c.out);
      expect(base64Encode(bytes)).toBe(c.bytes);
    }
  });

  it("contrast colour", () => {
    const r = new SVGRenderer(THEMES.get("iiot_dark_gold")!);
    for (const c of U.contrast) expect(r.contrastColor(c.color), JSON.stringify(c)).toBe(c.out);
  });

  it("ellipsis split and pulled back", () => {
    for (const c of U.ellipsis) {
      const [bf, dots, af] = SVGRenderer.ellipsis(c.pts.map((p: number[]) => new Point(p[0]!, p[1]!)), c.pitch, c.skew);
      const enc = (ps: Point[]): number[][] => ps.map((p) => [p.x, p.y]);
      expect([enc(bf), enc(dots), enc(af)]).toEqual(c.out);
    }
    for (const c of U.pulled_back) {
      const q = SVGRenderer.pulledBack(new Point(c.end[0], c.end[1]), new Point(c.neighbour[0], c.neighbour[1]), c.distance);
      expect([q.x, q.y]).toEqual(c.out);
    }
  });

  it("a self-drawn item is rendered through its toSvg", () => {
    expect(new PathItem([["M", 0, 0]]).toSvg()).toContain("<path");
    void pyRepr;
  });
});
