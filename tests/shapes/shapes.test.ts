import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GLYPHS } from "../../src/icon_glyphs.js";
import { ShapeLibrary, ShapeRenderer, type IconFileSystem } from "../../src/shapes.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
const corpus: any = JSON.parse(readFileSync(new URL("../../conformance/units/shapes.json", import.meta.url), "utf8"));

const call = (fn: () => unknown): any => {
  try {
    return { out: fn() };
  } catch (e: any) {
    return { error: e.name, message: e.message };
  }
};
/** The corpus `{out}` or `{error, message}` of a record. */
const want = (c: any): any => (c.error ? { error: c.error, message: c.message } : { out: c.out });
const lib = new ShapeLibrary();

describe("icon catalog against CPython", () => {
  it("catalog, aliases and canonical names keep Python order", () => {
    expect([...ShapeLibrary.ICON_CATALOG].map(([k, [d, desc]]) => [k, d, desc])).toEqual(corpus.catalog);
    expect([...ShapeLibrary.ICON_ALIASES].map(([k, v]) => [k, v])).toEqual(corpus.aliases);
    expect([...ShapeLibrary.CANONICAL_ICONS].sort()).toEqual(corpus.canonical);
    expect(lib.listIcons()).toEqual(corpus.list_icons);
    expect(ShapeRenderer).toBe(ShapeLibrary);
    expect(corpus.same_alias).toBe(true);
  });
  it("has_icon", () => {
    for (const c of corpus.has_icon) expect(lib.hasIcon(c.name), JSON.stringify(c.name)).toBe(c.out);
  });
});

describe("render_icon against CPython", () => {
  it("every icon and alias", () => {
    for (const c of corpus.icons) {
      const r = c.args ? call(() => lib.renderIcon(c.name, c.args[0], c.args[1], c.args[2], c.args[3], c.args[4])) : call(() => lib.renderIcon(c.name, 1.0, 2.0));
      expect(r, c.name).toEqual(want(c));
    }
  });
  it("errors", () => {
    for (const c of corpus.icon_errors) {
      expect(call(() => lib.renderIcon(c.name, ...(c.args as [number, number, number?]))), c.name).toEqual(want(c));
    }
  });
  it("glyph content with int and float stroke widths", () => {
    for (const c of corpus.content_int) expect(lib.renderIconContent(c.name, "currentColor", 2, false), c.name).toBe(c.out);
    for (const c of corpus.content_float) expect(lib.renderIconContent(c.name, "#ABCDEF", 1.25), c.name).toBe(c.out);
    expect(call(() => lib.renderIconContent("nonesuch", "#000", 2.0))).toEqual(want(corpus.content_unhandled));
  });
  it("convenience helpers", () => {
    for (const c of corpus.helpers) {
      const name = c.name.replace(/_([a-z])/g, (_: string, ch: string) => ch.toUpperCase());
      const fn = (lib as any)[name].bind(lib);
      expect(fn(5.0, 6.0), c.name).toBe(c.default);
      expect(fn(5.5, 6.5, 32.0, "#ABCDEF", 1.0), c.name).toBe(c.args);
    }
  });
});

describe("shape renderers against CPython", () => {
  it("box, cylinder, diamond, cloud, server rack and database", () => {
    for (const c of corpus.shapes) {
      const [x, y, w, h] = c.rect as number[];
      const { fill, stroke, sw } = c;
      const tag = `${c.theme} ${c.rect}`;
      expect(lib.renderBox(x!, y!, w!, h!, fill, stroke, sw, c.radius), tag).toBe(c.box);
      expect(lib.renderBox(x!, y!, w!, h!, fill, stroke, sw, 0.0, "4,2", 0.5), tag).toBe(c.box_dash);
      expect(lib.renderBox(x!, y!, w!, h!, fill, stroke, "2", "6", "", 1.0), tag).toBe(c.box_str);
      expect(lib.renderBox(x!, y!, w!, h!, fill, stroke), tag).toBe(c.box_default);
      expect(lib.renderCylinder(x!, y!, w!, h!, fill, stroke, sw), tag).toBe(c.cylinder);
      expect(lib.renderCylinder(x!, y!, w!, h!, fill, stroke, "1.5"), tag).toBe(c.cylinder_str);
      expect(lib.renderDiamond(x!, y!, w!, h!, fill, stroke, sw), tag).toBe(c.diamond);
      expect(lib.renderCloud(x!, y!, w!, h!, fill, stroke, sw), tag).toBe(c.cloud);
      for (const [n, v] of Object.entries(c.rack)) expect(lib.renderServerRack(x!, y!, w!, h!, fill, stroke, sw, Number(n)), `${tag} rack ${n}`).toBe(v);
      expect(lib.renderServerRack(x!, y!, w!, h!, fill, stroke), tag).toBe(c.rack_default);
      for (const [n, v] of Object.entries(c.database)) expect(lib.renderDatabase(x!, y!, w!, h!, fill, stroke, sw, Number(n)), `${tag} db ${n}`).toBe(v);
      expect(lib.renderDatabase(x!, y!, w!, h!, fill, stroke), tag).toBe(c.database_default);
    }
  });
  it("non-positive sizes are rejected", () => {
    const fns: Record<string, (w: number, h: number) => string> = {
      render_box: (w, h) => lib.renderBox(0, 0, w, h, "#fff", "#000"),
      render_cylinder: (w, h) => lib.renderCylinder(0, 0, w, h, "#fff", "#000"),
      render_diamond: (w, h) => lib.renderDiamond(0, 0, w, h, "#fff", "#000"),
      render_cloud: (w, h) => lib.renderCloud(0, 0, w, h, "#fff", "#000"),
      render_server_rack: (w, h) => lib.renderServerRack(0, 0, w, h, "#fff", "#000"),
      render_database: (w, h) => lib.renderDatabase(0, 0, w, h, "#fff", "#000"),
    };
    for (const c of corpus.shape_errors) expect(call(() => fns[c.fn]!(c.w, c.h)), `${c.fn} ${c.w} ${c.h}`).toEqual(want(c));
  });
  it("fill opacity on boxes and fractional tiers", () => {
    for (const c of corpus.box_opacity) expect(lib.renderBox(1, 2, 3, 4, "#abc", "#def", 2.0, 6.0, "", c.fo), String(c.fo)).toBe(c.out);
    for (const c of corpus.tiers_float) expect(lib.renderDatabase(0, 0, 50, 60, "#fff", "#000", 2.0, c.n)).toBe(c.out);
  });
});

describe("badges against CPython", () => {
  const badge = (c: any) => {
    const k = c.kw;
    return lib.renderBadge(c.x, c.y, c.text, k.fill, k.text_color, k.font_size, k.height, k.padding_x, k.font_family, k.max_width ?? null);
  };
  it("render_badge", () => {
    for (const c of corpus.badges) expect(call(() => badge(c)), JSON.stringify(c.text)).toEqual(want(c));
  });
  it("errors", () => {
    for (const c of corpus.badge_errors) expect(call(() => badge({ ...c, x: 0.0, y: 0.0, text: "x" }))).toEqual(want(c));
  });
});

describe("custom icons against CPython", () => {
  it("register, list, render", () => {
    const l = new ShapeLibrary();
    const ops: Record<string, () => void> = {
      "register plain": () => l.registerSvgIcon("Logo", '<svg viewBox="0 0 24 24"><path d="M0 0" stroke="currentColor"/></svg>'),
      "register bare": () => l.registerSvgIcon("  Bare ", '  <circle r="3" fill="currentColor"/>  '),
      "register multiline": () => l.registerSvgIcon("multi", '<SVG\n a="b">\n <g/>\n</SVG>\n<svg><p/></svg>'),
      "register empty name": () => l.registerSvgIcon("", "<svg/>"),
      "register nonstr": () => l.registerSvgIcon(5 as unknown as string, "<svg/>"),
      "register shadow canonical": () => l.registerSvgIcon("sensor", "<svg><i/></svg>"),
      "register shadow alias": () => l.registerSvgIcon("db", "<svg><b/></svg>"),
      "register unicode ws": () => l.registerSvgIcon("ws", "\u00a0\x1c<svg>\u2003x\u3000</svg>\x85"),
    };
    for (const s of corpus.custom_steps) {
      const r = call(() => {
        ops[s.label]!();
        return null;
      });
      if (s.error) expect(r.error, s.label).toBe(s.error);
      else expect(r.error, s.label).toBeUndefined();
      if (s.error && s.label !== "register nonstr") expect(r.message, s.label).toBe(s.message);
      expect(l.listIcons(), s.label).toEqual(s.list);
    }
    for (const c of corpus.custom_render) {
      expect(call(() => l.renderIcon(c.name, 1.0, 2.0, 12.0, "#ABCDEF", 1.5)), c.name).toEqual(want(c));
    }
    for (const c of corpus.custom_has) expect(l.hasIcon(c.name), c.name).toBe(c.out);
    expect(call(() => l.renderIcon("zzz", 0.0, 0.0))).toEqual(want(corpus.custom_error_list));
  });
  it("load_icon_file and load_icons_from_directory through an injected file system", () => {
    const files: Record<string, string> = {};
    for (const [rel, text] of Object.entries(corpus.load_files as Record<string, string>)) files[`/icons/${rel}`] = text;
    const fs: IconFileSystem = {
      isFile: (p) => p in files,
      isDir: (p) => Object.keys(files).some((f) => f.startsWith(p.replace(/\/$/, "") + "/")),
      readText: (p) => files[p]!,
      globSvg: (d) => Object.keys(files).filter((f) => f.startsWith(d + "/") && f.endsWith(".svg")),
    };
    const lf = corpus.load_file;
    const l1 = new ShapeLibrary();
    expect(l1.loadIconFile("/icons/a.svg", fs)).toBe(lf.name_default);
    expect(l1.loadIconFile("/icons/sub/d.svg", fs, "Dee")).toBe(lf.name_given);
    expect(l1.loadIconFile("/icons/sub/d.svg", fs, "")).toBe(lf.name_empty_falls_back);
    expect(call(() => l1.loadIconFile("/icons/nope.svg", fs))).toEqual(want(lf.missing));
    expect(call(() => l1.loadIconFile("/icons/sub", fs))).toEqual(want(lf.dir_as_file));
    const customs = (l: ShapeLibrary): [string, string][] =>
      l.listIcons().filter((n) => !ShapeLibrary.CANONICAL_ICONS.has(n)).sort().map((n) => [n, l.renderIconContent(n, "currentColor", 2.0)]);
    expect(customs(l1)).toEqual(lf.customs);
    const ld = corpus.load_dir;
    const l2 = new ShapeLibrary();
    expect(l2.loadIconsFromDirectory("/icons", fs)).toEqual(ld.loaded);
    expect(customs(l2)).toEqual(ld.customs);
    expect(l2.listIcons()).toEqual(ld.list);
    expect(call(() => l2.loadIconsFromDirectory("/icons/a.svg", fs))).toEqual(want(ld.not_dir));
    expect(call(() => l2.loadIconsFromDirectory("/icons/zzz", fs))).toEqual(want(ld.missing));
  });
});

// Ports of tests/test_icon_catalog.py, test_icon_glyphs.py, test_org_icons.py and
// test_project_management_icons.py (the parts that do not read the icons/ tree or docs).
describe("icon catalog invariants", () => {
  it("every alias resolves to a canonical icon", () => {
    const unresolved = [...ShapeLibrary.ICON_ALIASES].filter(([, t]) => !ShapeLibrary.ICON_CATALOG.has(t));
    expect(unresolved).toEqual([]);
  });
  it("every catalog icon has exactly one glyph", () => {
    expect(new Set(GLYPHS.keys())).toEqual(new Set(ShapeLibrary.ICON_CATALOG.keys()));
    expect(GLYPHS.size).toBe(ShapeLibrary.ICON_CATALOG.size);
  });
  it("glyphs use the requested color and stroke", () => {
    for (const [name, glyph] of GLYPHS) {
      const body = glyph("#ABCDEF", 1.25);
      expect(body, name).toContain("#ABCDEF");
      expect(body.trim().length, name).toBeGreaterThan(0);
    }
  });
  it("the catalog lists the domains' icon counts", () => {
    const count = (d: string): number => [...ShapeLibrary.ICON_CATALOG.values()].filter(([dom]) => dom === d).length;
    expect(count("org")).toBe(19);
    expect(count("project_management")).toBe(13);
  });
  it("org and project-management icons render well-formed text-free markup on the 24 grid", () => {
    for (const [name, [domain]] of ShapeLibrary.ICON_CATALOG) {
      if (domain !== "org" && domain !== "project_management") continue;
      const body = lib.renderIconContent(name, "currentColor", 2);
      expect(body, name).not.toContain("<text");
      const opens = (body.match(/<[a-z]/g) ?? []).length;
      const selfClosed = (body.match(/\/>/g) ?? []).length;
      const closes = (body.match(/<\//g) ?? []).length;
      expect(opens, name).toBe(selfClosed + closes);
      const coords = [...body.matchAll(/\b(?:cx|cy|x|y|x1|y1|x2|y2)="(-?[\d.]+)"/g)].map((m) => Number(m[1]));
      for (const v of coords) {
        expect(v, name).toBeGreaterThanOrEqual(0);
        expect(v, name).toBeLessThanOrEqual(24);
      }
    }
  });
  it("render_icon wraps the glyph in a scaled, positioned group", () => {
    const svg = lib.renderIcon("sensor", 10, 20, 48);
    expect(svg.startsWith('<g class="icon icon-sensor" transform="translate(10.0, 20.0) scale(2.0)">\n')).toBe(true);
    expect(svg.endsWith("\n</g>")).toBe(true);
    expect(lib.renderIcon("edge", 0, 0)).toContain("icon-gateway");
  });
});
