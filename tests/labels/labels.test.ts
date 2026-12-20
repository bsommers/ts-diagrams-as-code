import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PathKind, Point, Rect, RoutedPath } from "../../src/geometry.js";
import * as L from "../../src/labels.js";
import { pyRepr } from "../../src/py/format.js";
import type { TextBlock } from "../../src/text/index.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/labels.json", import.meta.url), "utf8"));

const R = (v: number): string => pyRepr(v);
const rectEnc = (r: Rect | null): string[] | null => (r === null ? null : [R(r.x), R(r.y), R(r.width), R(r.height)]);
const call = (fn: () => unknown, enc: (v: any) => any = (v) => v): any => {
  try {
    return { out: enc(fn()) };
  } catch (e: any) {
    return { error: e.name, message: e.message };
  }
};
const blockEnc = (b: TextBlock | null): any =>
  b === null
    ? null
    : {
        width: R(b.width), height: R(b.height), size: R(b.style.size), lines: b.lines.length,
        text: b.lines.map((ln) => ln.runs.map((r: any) => ("text" in r ? r.text : "$")).join("")),
        baselines: b.baselines(0.0).map(R), svg: b.toSvg(10.0, 20.0),
      };
const labelEnc = (nl: L.NodeLabel): any => ({
  position: nl.position, block: blockEnc(nl.block), icon_size: R(nl.iconSize), fits: nl.fits,
  needed_width: R(nl.neededWidth), needed_height: R(nl.neededHeight), content_height: R(nl.contentHeight),
});
const snake: Record<string, string> = {};
void snake;

/** A shape stub with the fields label placement reads (metadata keys as in Python). */
function shape(o: any): L.ShapeLike {
  const s: any = { bounds: new Rect(o.bounds[0], o.bounds[1], o.bounds[2], o.bounds[3]) };
  if (o.kind !== undefined && o.kind !== null) s.kind = o.kind;
  else if (o.kind === null) s.kind = null;
  for (const k of ["label", "icon", "metadata", "style", "parent"]) if (k in o) s[k] = o[k];
  if (o.lp !== undefined && o.lp !== null) s.labelPosition = o.lp;
  return s;
}

describe("labels against CPython", () => {
  it("constants", () => {
    const c = corpus.constants;
    expect(L.INSIDE_SIZES.map(R)).toEqual(c.INSIDE_SIZES);
    expect(L.BELOW_SIZES.map(R)).toEqual(c.BELOW_SIZES);
    expect([L.INSIDE_WEIGHT, L.BELOW_WEIGHT, L.BADGE_WEIGHT]).toEqual([c.INSIDE_WEIGHT, c.BELOW_WEIGHT, c.BADGE_WEIGHT]);
    expect(
      [L.PAD_X, L.PAD_Y, L.ICON_GAP, L.BELOW_GAP, L.BELOW_MIN_WIDTH, L.LINE_HEIGHT, L.BADGE_FONT_SIZE, L.BADGE_PAD_X,
        L.GROUP_TITLE_SIZE, L.GROUP_TITLE_BASELINE, L.GROUP_TITLE_INSET].map(R),
    ).toEqual(
      [c.PAD_X, c.PAD_Y, c.ICON_GAP, c.BELOW_GAP, c.BELOW_MIN_WIDTH, c.LINE_HEIGHT, c.BADGE_FONT_SIZE, c.BADGE_PAD_X,
        c.GROUP_TITLE_SIZE, c.GROUP_TITLE_BASELINE, c.GROUP_TITLE_INSET],
    );
    expect([...L.PLATE_KINDS].sort()).toEqual(c.PLATE_KINDS);
  });

  it("shape_kind, label_position, label_valign", () => {
    for (const c of corpus.kinds) {
      const s = shape({ bounds: [0, 0, 100, 50], label: "x", kind: c.kind ?? undefined, lp: c.lp });
      expect(L.shapeKind(s)).toBe(c.shape_kind);
      expect(L.labelPosition(s)).toBe(c.position);
      expect(L.labelValign(s)).toBe(c.valign);
    }
    const b = corpus.bare;
    const bare = shape({ bounds: [0, 0, 10, 10] });
    expect([L.shapeKind(bare), L.labelPosition(bare), L.labelValign(bare)]).toEqual([b.kind, b.position, b.valign]);
  });

  it("label_area", () => {
    for (const c of corpus.label_area) {
      const s = shape({ bounds: c.rect, kind: c.kind, ...(c.md !== null ? { metadata: c.md } : {}) });
      expect(call(() => L.labelArea(s), rectEnc)).toEqual(c.out);
    }
  });

  it("node_label, inside_icon_size, below_label_extent", () => {
    for (const c of corpus.node_label) {
      const s = shape({ bounds: c.bounds, kind: c.kind, label: c.label, icon: c.icon, lp: c.lp, metadata: c.md ?? {}, style: null, parent: null });
      expect(call(() => L.nodeLabel(s), labelEnc)).toEqual(c.label_out);
      expect(call(() => L.insideIconSize(s), R)).toEqual(c.icon_size);
      expect(call(() => L.belowLabelExtent(s), (t: number[]) => t.map(R))).toEqual(c.extent);
    }
  });

  it("pinned font sizes: metadata, style, enclosing group", () => {
    const inner = { childStyle: null, parent: null };
    const mid = { childStyle: { fontSize: 10.0 }, parent: inner };
    const top = { childStyle: { fontSize: null }, parent: null };
    const chains: Record<string, any> = { none: null, child_style: mid, empty_chain: top, deep: { childStyle: null, parent: mid } };
    for (const c of corpus.pinned) {
      const style = c.style === null ? null : { fontSize: c.style };
      const s = shape({ bounds: [0, 0, 120, 60], kind: "box", label: "Pinned label text here", icon: null, lp: c.lp, metadata: c.md, style, parent: chains[c.chain] });
      expect(call(() => L.nodeLabel(s), labelEnc)).toEqual(c.out);
    }
  });

  it("group titles", () => {
    for (const c of corpus.group_title) {
      if ("block" in c) {
        expect(blockEnc(L.groupTitleBlock(c.label))).toEqual(c.block);
        continue;
      }
      const g = { label: c.label ? c.label : null, bounds: new Rect(10.0, 20.0, 300.0, 200.0) };
      if (c.label === null) g.bounds = new Rect(0, 0, 1, 1);
      const r = c.inset === null ? L.groupTitleRect(g) : L.groupTitleRect(g, c.inset);
      expect(rectEnc(r)).toEqual(c.rect);
    }
  });

  it("badge_block and badge_size", () => {
    for (const c of corpus.badge) {
      const block = c.fs === null ? L.badgeBlock(c.label, undefined, c.mw) : L.badgeBlock(c.label, c.fs, c.mw);
      expect(blockEnc(block)).toEqual(c.block);
      const size =
        c.fs === null
          ? L.badgeSize(c.label, undefined, undefined, undefined, c.mw)
          : c.h === null
            ? L.badgeSize(c.label, c.fs, undefined, undefined, c.mw)
            : L.badgeSize(c.label, c.fs, c.h, c.px, c.mw);
      expect(size.map(R)).toEqual(c.size);
    }
  });

  it("edge_badge_rect", () => {
    const paths = corpus.edge_badge_paths.map(
      ([kind, pts]: [PathKind, number[][]]) => new RoutedPath(kind, pts.map((p) => new Point(p[0]!, p[1]!)), 0.0),
    );
    for (const c of corpus.edge_badge) {
      const e: L.EdgeLike = { label: c.label, metadata: c.extra.md ?? {} };
      if (c.extra.owner) e.labelOwner = {};
      if (c.extra.anchor) e.labelAnchor = new Point(c.extra.anchor[0], c.extra.anchor[1]);
      if (c.extra.wrap !== undefined) e.labelWrap = c.extra.wrap;
      expect(call(() => L.edgeBadgeRect(e, paths[c.path]), rectEnc)).toEqual(c.out);
    }
  });
});

// Ports of tests/test_label_area.py and tests/test_label_integration.py (shapes built directly, no solve).
const KINDS = ["box", "cylinder", "database", "server_rack", "cloud", "diamond"];
/** Like the Python test's `solve()`: the shape grows to the size its label needs. */
const one = (kind: string, label = "Primary Store", icon: string | null = "database"): L.ShapeLike => {
  const s = shape({ bounds: [60, 80, 140, 70], kind, label, icon, lp: "auto", metadata: {}, style: null, parent: null });
  for (let i = 0; i < 4; i++) {
    const nl = L.nodeLabel(s);
    if (nl.fits) break;
    s.bounds = new Rect(s.bounds.x, s.bounds.y, nl.neededWidth, nl.neededHeight);
  }
  return s;
};

describe("label area (test_label_area.py)", () => {
  it.each(KINDS)("label and icon fit inside the label area: %s", (kind) => {
    const s = one(kind);
    const label = L.nodeLabel(s);
    const area = L.labelArea(s);
    expect(label.fits).toBe(true);
    expect(label.block!.width).toBeLessThanOrEqual(area.width);
    expect(label.contentHeight).toBeLessThanOrEqual(area.height);
  });
  it.each(KINDS)("label area is inside the shape: %s", (kind) => {
    const s = one(kind);
    const area = L.labelArea(s);
    const b = s.bounds;
    expect(b.left).toBeLessThanOrEqual(area.left);
    expect(area.right).toBeLessThanOrEqual(b.right);
    expect(b.top).toBeLessThanOrEqual(area.top);
    expect(area.bottom).toBeLessThanOrEqual(b.bottom);
  });
  it("cylinder label area starts below the rim", () => {
    const s = one("cylinder");
    expect(L.labelArea(s).top).toBeGreaterThanOrEqual(s.bounds.top + 2 * Math.min(12.0, s.bounds.height / 4.0));
  });
  it("diamond label area is inscribed", () => {
    const s = one("diamond", "Primary Store", null);
    const area = L.labelArea(s);
    const b = s.bounds;
    expect(area.width / b.width + area.height / b.height).toBeLessThanOrEqual(1.0 + 1e-9);
  });
  it("plate kinds are the kinds whose artwork fills the body", () => {
    for (const k of KINDS) expect(L.PLATE_KINDS.has(k)).toBe(k === "server_rack" || k === "database");
  });
});

describe("label integration (test_label_integration.py)", () => {
  it("label and layout agree on size", () => {
    const s = shape({ bounds: [0, 0, 110, 70], kind: "box", label: "A fairly long label that wraps", icon: null, lp: "auto", metadata: {} });
    const label = L.nodeLabel(s);
    expect(label.fits).toBe(true);
    expect(label.block!.width).toBeLessThanOrEqual(110 - 12);
    expect(label.block!.height).toBeLessThanOrEqual(70 - 6);
  });
  it("a pinned font size is respected", () => {
    const s = shape({ bounds: [50, 50, 60, 30], kind: "box", label: "Sized label text", icon: null, lp: "auto", metadata: { font_size: 16 } });
    expect(L.nodeLabel(s).block!.style.size).toBe(16);
  });
  it("explicit line breaks are kept", () => {
    const s = shape({ bounds: [50, 50, 140, 80], kind: "box", label: "one\ntwo\nthree", icon: null, lp: "auto", metadata: {} });
    expect(L.nodeLabel(s).block!.lines.length).toBe(3);
  });
});
