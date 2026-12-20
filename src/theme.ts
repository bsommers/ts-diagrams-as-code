/** Theme presets and color system for IIoT diagrams. */
import { LIGHT_THEME_NAMES, THEME_ENTRIES, type ThemeData } from "./data/themes.js";
import { TypeError_, ValueError } from "./errors.js";

/** The constructor options of {@link Theme}: the nine colors are required, the rest default. */
export interface ThemeInit {
  name: string;
  background: string;
  groupBg: string;
  groupStroke: string;
  nodeFill: string;
  nodeStroke: string;
  accent: string;
  text: string;
  subtext: string;
  edgeColor: string;
  fontFamily?: string;
  nodeStrokeWidth?: number;
  nodeRadius?: number;
  groupStrokeWidth?: number;
  groupRadius?: number;
  /** SVG dash pattern for group frames; `""` is a solid line. */
  groupDash?: string;
  edgeWidth?: number;
  shadow?: boolean;
  /** Font stack for text set with `font="serif"` (captions, figure notes). */
  serifFamily?: string;
}

const DEFAULT_FONT_FAMILY =
  "Inter, 'DejaVu Sans', 'Liberation Sans', -apple-system, BlinkMacSystemFont, " +
  "'Segoe UI', Roboto, sans-serif";
const DEFAULT_SERIF_FAMILY = "'STIX Two Text', 'Times New Roman', Times, 'Liberation Serif', serif";

/** Python dataclass field names (snake_case) to the TS option names. */
const SNAKE_TO_CAMEL: Readonly<Record<string, keyof ThemeInit>> = {
  name: "name",
  background: "background",
  group_bg: "groupBg",
  group_stroke: "groupStroke",
  node_fill: "nodeFill",
  node_stroke: "nodeStroke",
  accent: "accent",
  text: "text",
  subtext: "subtext",
  edge_color: "edgeColor",
  font_family: "fontFamily",
  node_stroke_width: "nodeStrokeWidth",
  node_radius: "nodeRadius",
  group_stroke_width: "groupStrokeWidth",
  group_radius: "groupRadius",
  group_dash: "groupDash",
  edge_width: "edgeWidth",
  shadow: "shadow",
  serif_family: "serifFamily",
};

/** Configurable color palette and typography theme for diagram styling. Immutable. */
export class Theme {
  readonly name: string;
  readonly background: string;
  readonly groupBg: string;
  readonly groupStroke: string;
  readonly nodeFill: string;
  readonly nodeStroke: string;
  readonly accent: string;
  readonly text: string;
  readonly subtext: string;
  readonly edgeColor: string;
  readonly fontFamily: string;
  /** Line weights, corner radii and effects. */
  readonly nodeStrokeWidth: number;
  readonly nodeRadius: number;
  readonly groupStrokeWidth: number;
  readonly groupRadius: number;
  /** SVG dash pattern for group frames; `""` is a solid line. */
  readonly groupDash: string;
  readonly edgeWidth: number;
  readonly shadow: boolean;
  /** Font stack for text set with `font="serif"` (captions, figure notes). */
  readonly serifFamily: string;

  constructor(init: ThemeInit) {
    this.name = init.name;
    this.background = init.background;
    this.groupBg = init.groupBg;
    this.groupStroke = init.groupStroke;
    this.nodeFill = init.nodeFill;
    this.nodeStroke = init.nodeStroke;
    this.accent = init.accent;
    this.text = init.text;
    this.subtext = init.subtext;
    this.edgeColor = init.edgeColor;
    this.fontFamily = init.fontFamily ?? DEFAULT_FONT_FAMILY;
    this.nodeStrokeWidth = init.nodeStrokeWidth ?? 2.0;
    this.nodeRadius = init.nodeRadius ?? 6.0;
    this.groupStrokeWidth = init.groupStrokeWidth ?? 1.5;
    this.groupRadius = init.groupRadius ?? 8.0;
    this.groupDash = init.groupDash ?? "";
    this.edgeWidth = init.edgeWidth ?? 2.0;
    this.shadow = init.shadow ?? true;
    this.serifFamily = init.serifFamily ?? DEFAULT_SERIF_FAMILY;
    Object.freeze(this);
  }

  /** Alias for accent color matching corporate design specifications. */
  get accentGold(): string {
    return this.accent;
  }

  /** Alias for primary text color. */
  get textColor(): string {
    return this.text;
  }

  /** Alias for secondary text color. */
  get subtextColor(): string {
    return this.subtext;
  }

  /** A shallow copy (Python `copy.copy`). */
  copy(): Theme {
    return new Theme(this);
  }
}

function buildDefaultThemes(): Map<string, Theme> {
  const defaults = new Map<string, Theme>();
  for (const [key, data] of THEME_ENTRIES) {
    if (typeof data === "string") defaults.set(key, defaults.get(data)!);
    else defaults.set(key, new Theme(data as ThemeData));
  }
  return defaults;
}

/** The global theme registry, in insertion order. */
export const THEMES: Map<string, Theme> = buildDefaultThemes();

export const IIOT_DARK_GOLD: Theme = THEMES.get("iiot_dark_gold")!;
export const IIOT_LIGHT: Theme = THEMES.get("iiot_light")!;
export const BLUEPRINT: Theme = THEMES.get("blueprint")!;
export const CYBER_SLATE: Theme = THEMES.get("cyber_slate")!;
export const NORD: Theme = THEMES.get("nord")!;
export const EMERALD: Theme = THEMES.get("emerald")!;
export const CRIMSON: Theme = THEMES.get("crimson")!;
export const MONOCHROME: Theme = THEMES.get("monochrome")!;
export const SOLARIZED_LIGHT: Theme = THEMES.get("solarized_light")!;
export const PASTEL_LIGHT: Theme = THEMES.get("pastel_light")!;
export const DRACULA: Theme = THEMES.get("dracula")!;
export const SYNTHWAVE: Theme = THEMES.get("synthwave")!;
export const HIGH_CONTRAST: Theme = THEMES.get("high_contrast")!;

const LIGHT_NAMES: ReadonlySet<string> = new Set(LIGHT_THEME_NAMES);

/** Python `sorted()` of strings: by code point. */
function sortedStrings(xs: Iterable<string>): string[] {
  return [...xs].sort((a, b) => {
    const A = Array.from(a);
    const B = Array.from(b);
    const n = Math.min(A.length, B.length);
    for (let i = 0; i < n; i++) {
      const d = A[i]!.codePointAt(0)! - B[i]!.codePointAt(0)!;
      if (d !== 0) return d;
    }
    return A.length - B.length;
  });
}

/** Return sorted list of all unique registered theme names. */
export function listThemes(): string[] {
  const names = new Set(THEMES.keys());
  names.delete("dark");
  names.delete("light");
  return sortedStrings(names);
}

/** Return list of registered light-palette theme names. */
export function getLightThemes(): string[] {
  return sortedStrings(listThemes().filter((k) => LIGHT_NAMES.has(k)));
}

/** Return list of registered dark-palette theme names. */
export function getDarkThemes(): string[] {
  return sortedStrings(listThemes().filter((k) => !LIGHT_NAMES.has(k)));
}

/** Reset global THEMES registry to default built-in presets. */
export function resetThemes(): void {
  THEMES.clear();
  for (const [k, v] of buildDefaultThemes()) THEMES.set(k, v);
}

/** Python `str.strip().lower()` for the whitespace and case forms theme names use. */
function normalizeKey(name: string): string {
  return name.trim().toLowerCase();
}

function pyTypeName(x: unknown): string {
  if (x === null || x === undefined) return "NoneType";
  if (typeof x === "string") return "str";
  if (typeof x === "boolean") return "bool";
  if (typeof x === "number") return Number.isInteger(x) ? "int" : "float";
  if (Array.isArray(x)) return "list";
  if (x instanceof Map) return "dict";
  if (typeof x === "object") return (x as object).constructor?.name === "Object" ? "dict" : (x as object).constructor.name;
  return typeof x;
}

/** Retrieve theme by name or return copy of Theme instance. */
export function getTheme(nameOrTheme: Theme | string = "iiot_dark_gold"): Theme {
  if (nameOrTheme instanceof Theme) return nameOrTheme.copy();
  if (typeof nameOrTheme !== "string") {
    throw new TypeError_(
      `Theme name must be a str or Theme instance, got ${pyTypeName(nameOrTheme)}`,
    );
  }
  const key = normalizeKey(nameOrTheme);
  const selected = THEMES.get(key) ?? THEMES.get("iiot_dark_gold")!;
  return selected.copy();
}

/** Register a custom Theme in the global theme registry. */
export function registerTheme(theme: Theme): void {
  if (!(theme instanceof Theme)) {
    throw new TypeError_(`Expected Theme instance, got ${pyTypeName(theme)}`);
  }
  if (!theme.name || typeof theme.name !== "string" || !theme.name.trim()) {
    throw new ValueError("Theme name must be a non-empty string");
  }
  const key = normalizeKey(theme.name);
  THEMES.set(key, theme.copy());
  THEMES.set(theme.name, theme.copy());
}

/** Optional fields of a theme that {@link createTheme} accepts as overrides. */
export type ThemeOverrides = Partial<Omit<ThemeInit, "name">>;

/** Create a new Theme derived from a base preset with custom overrides. */
export function createTheme(
  name: string,
  base: Theme | string = "iiot_dark_gold",
  overrides: ThemeOverrides = {},
): Theme {
  const baseTheme = getTheme(base);
  const fields: ThemeInit = {
    name,
    background: baseTheme.background,
    groupBg: baseTheme.groupBg,
    groupStroke: baseTheme.groupStroke,
    nodeFill: baseTheme.nodeFill,
    nodeStroke: baseTheme.nodeStroke,
    accent: baseTheme.accent,
    text: baseTheme.text,
    subtext: baseTheme.subtext,
    edgeColor: baseTheme.edgeColor,
    fontFamily: baseTheme.fontFamily,
  };
  const known = new Set<string>(Object.values(SNAKE_TO_CAMEL));
  for (const key of Object.keys(overrides)) {
    if (key === "name") {
      throw new TypeError_("create_theme() got multiple values for argument 'name'");
    }
    if (!known.has(key)) {
      throw new TypeError_(`Theme.__init__() got an unexpected keyword argument '${key}'`);
    }
  }
  Object.assign(fields, overrides);
  const newTheme = new Theme(fields);
  registerTheme(newTheme);
  return newTheme;
}
