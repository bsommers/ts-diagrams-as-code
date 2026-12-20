import { readFileSync } from "node:fs";
import { describe, expect, it, beforeEach, afterAll } from "vitest";
import { GLYPHS } from "../../src/icon_glyphs.js";
import {
  Style,
  resolveGroupStyle,
  resolveNodeStyle,
  themeGroupStyle,
  themeNodeStyle,
  type StyleSource,
} from "../../src/style.js";
import {
  Theme,
  THEMES,
  createTheme,
  getDarkThemes,
  getLightThemes,
  getTheme,
  listThemes,
  registerTheme,
  resetThemes,
  type ThemeInit,
} from "../../src/theme.js";

const load = (f: string) =>
  JSON.parse(readFileSync(new URL(`../../conformance/units/${f}`, import.meta.url), "utf8"));
const theme = load("theme.json");
const icons = load("icons.json");

const camel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const toInit = (d: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [camel(k), v]));
/** Theme as a snake_case dict, like the corpus. */
const themeDict = (t: Theme): Record<string, unknown> => ({
  name: t.name, background: t.background, group_bg: t.groupBg, group_stroke: t.groupStroke,
  node_fill: t.nodeFill, node_stroke: t.nodeStroke, accent: t.accent, text: t.text, subtext: t.subtext,
  edge_color: t.edgeColor, font_family: t.fontFamily, node_stroke_width: t.nodeStrokeWidth,
  node_radius: t.nodeRadius, group_stroke_width: t.groupStrokeWidth, group_radius: t.groupRadius,
  group_dash: t.groupDash, edge_width: t.edgeWidth, shadow: t.shadow, serif_family: t.serifFamily,
  accent_gold: t.accentGold, text_color: t.textColor, subtext_color: t.subtextColor,
});
const styleDict = (s: Style): Record<string, unknown> => ({
  fill: s.fill, stroke: s.stroke, stroke_width: s.strokeWidth, radius: s.radius, dash: s.dash,
  shadow: s.shadow, text_color: s.textColor, font_size: s.fontSize, opacity: s.opacity,
  fill_opacity: s.fillOpacity, double: s.double,
});
const styleOf = (d: Record<string, unknown>): Style => new Style(toInit(d) as never);
/** Run `fn`, mapping it to the corpus `{ok}` / `{error, message}` shape. */
function attempt(fn: () => unknown): Record<string, unknown> {
  try {
    return { ok: fn() };
  } catch (e) {
    const err = e as Error;
    return { error: err.name, message: err.message };
  }
}

const T = theme.themes;

describe("themes", () => {
  beforeEach(resetThemes);
  afterAll(resetThemes);

  it("registry matches the corpus: keys, order and every field", () => {
    expect([...THEMES.entries()].map(([k, v]) => [k, themeDict(v)])).toEqual(T.registry);
    expect(T.registry.length).toBe(16);
  });
  it("list functions", () => {
    expect(listThemes()).toEqual(T.list);
    expect(getLightThemes()).toEqual(T.light);
    expect(getDarkThemes()).toEqual(T.dark);
  });
  it("getTheme", () => {
    for (const [name, d] of Object.entries(T.get)) expect(themeDict(getTheme(name))).toEqual(d);
    expect(themeDict(getTheme())).toEqual(T.get_default);
    expect(attempt(() => getTheme(5 as never))).toEqual(T.get_errors[0]);
    expect(attempt(() => getTheme(null as never))).toEqual(T.get_errors[1]);
  });
  it("getTheme returns a copy; Theme is frozen", () => {
    const a = getTheme("nord");
    expect(a).not.toBe(THEMES.get("nord"));
    expect(Object.isFrozen(a)).toBe(true);
    expect(() => {
      (a as { name: string }).name = "x";
    }).toThrow();
  });
  it("create/register sequence matches the corpus", () => {
    const run: Record<string, () => unknown> = {
      "create plain": () => createTheme("Mine"),
      "create base nord": () => createTheme("n2", "nord", { accent: "#ff0000" }),
      "create base theme": () => createTheme("p2", getTheme("paper"), { text: "#111" }),
      "create overrides all": () =>
        createTheme("big", "iiot_dark_gold", {
          nodeStrokeWidth: 3.5, nodeRadius: 0.0, groupStrokeWidth: 2.0, groupRadius: 1.0,
          groupDash: "2,2", edgeWidth: 0.5, shadow: false, serifFamily: "serif",
        }),
      "create missing base": () => createTheme("zz", "nope"),
      "create bad override": () => createTheme("bad", "iiot_dark_gold", { bogus: 1 } as never),
      "create empty name": () => createTheme(""),
      "create blank name": () => createTheme("   "),
      "create override name": () => createTheme("a", "iiot_dark_gold", { name: "Renamed" } as never),
      "register bad type": () => registerTheme("x" as never),
      "register replace builtin": () =>
        registerTheme(new Theme({
          name: "Nord", background: "#1", groupBg: "#2", groupStroke: "#3", nodeFill: "#4",
          nodeStroke: "#5", accent: "#6", text: "#7", subtext: "#8", edgeColor: "#9",
        } satisfies ThemeInit)),
      "get after register": () => getTheme("nord"),
      "get Nord upper": () => getTheme(" NORD "),
      "get Mine": () => getTheme("mine"),
    };
    for (const step of T.steps) {
      if (step.label === "after reset") {
        resetThemes();
        expect(listThemes()).toEqual(step.result.ok);
        expect([...THEMES.keys()]).toEqual(step.keys);
        continue;
      }
      const fn = run[step.label as string]!;
      const r = attempt(() => {
        const x = fn();
        return x instanceof Theme ? themeDict(x) : (x ?? null);
      });
      expect(r, step.label).toEqual(step.result);
      expect(listThemes(), step.label).toEqual(step.list);
      expect(getLightThemes(), step.label).toEqual(step.light);
      expect(getDarkThemes(), step.label).toEqual(step.dark);
      expect([...THEMES.keys()], step.label).toEqual(step.keys);
    }
  });
});

describe("style", () => {
  const S = theme.styles;
  const dec = (v: unknown) => (v === "nan" ? NaN : v === "inf" ? Infinity : v);

  it("defaults and constructor validation", () => {
    expect(styleDict(new Style())).toEqual(S.style_default);
    for (const c of S.style_ctor) {
      const init = Object.fromEntries(Object.entries(c.in as Record<string, unknown>).map(([k, v]) => [k, dec(v)]));
      expect(attempt(() => styleDict(styleOf(init))), JSON.stringify(c.in)).toEqual(c.out);
    }
  });
  it("merged", () => {
    for (const c of S.merged) {
      expect(styleDict(styleOf(c.a).merged(c.b === null ? null : styleOf(c.b)))).toEqual(c.out);
    }
  });
  it("fromMetadata", () => {
    for (const c of S.from_metadata) {
      expect(attempt(() => styleDict(Style.fromMetadata(c.meta))), JSON.stringify(c.meta)).toEqual(c.out);
    }
  });
  it("theme styles", () => {
    for (const n of ["iiot_dark_gold", "paper", "nord"]) {
      expect(styleDict(themeNodeStyle(getTheme(n)))).toEqual(S.theme_node_style[n]);
      expect(styleDict(themeGroupStyle(getTheme(n)))).toEqual(S.theme_group_style[n]);
    }
  });
  it("resolve over parent chains, including a cycle", () => {
    const defs = S.elements as Record<string, Record<string, unknown>>;
    const els: Record<string, StyleSource> = {};
    for (const [n, d] of Object.entries(defs)) {
      els[n] = {
        style: d.style ? styleOf(d.style as never) : (d.style as null | undefined),
        childStyle: d.child_style ? styleOf(d.child_style as never) : (d.child_style as null | undefined),
        metadata: d.metadata as never,
      };
    }
    for (const [n, d] of Object.entries(defs)) {
      if ("parent" in d) els[n]!.parent = d.parent ? els[d.parent as string]! : null;
    }
    for (const c of S.resolve_node) {
      expect(styleDict(resolveNodeStyle(getTheme(c.theme), els[c.element]!)), `${c.theme}/${c.element}`).toEqual(c.out);
    }
    for (const c of S.resolve_group) {
      expect(styleDict(resolveGroupStyle(getTheme(c.theme), els[c.element]!)), `${c.theme}/${c.element}`).toEqual(c.out);
    }
    expect(S.resolve_node.length).toBe(18);
  });
});

describe("icon glyphs", () => {
  it("same names in the same order", () => {
    expect([...GLYPHS.keys()]).toEqual(icons.names);
    expect(icons.names.length).toBe(92);
  });
  it("every glyph renders byte-identically (int and float widths)", () => {
    let n = 0;
    for (const [name, cases] of Object.entries(icons.render) as [string, Array<Record<string, unknown>>][]) {
      const fn = GLYPHS.get(name)!;
      for (const c of cases) {
        expect(fn(c.color as string, c.sw as number, c.float as boolean), `${name} ${c.color} ${c.sw}`).toBe(c.svg);
        n++;
      }
    }
    expect(n).toBe(92 * 6);
  });
  it("default stroke width is a float", () => {
    expect(GLYPHS.get("sensor")!("#fff", 2)).toContain('stroke-width="2.0"');
    expect(GLYPHS.get("sensor")!("#fff", 2, false)).toContain('stroke-width="2"');
  });
});
