/**
 * How a node or group is drawn, and where each setting comes from.
 *
 * A `Style` holds only what was set; unset fields are `null`. Styles are
 * merged in order, later ones winning:
 *
 *     theme  ->  enclosing groups' `childStyle` (outermost first)
 *            ->  the element's own `style`
 *            ->  legacy `metadata` keys (`fill`, `stroke`, ...)
 *
 * so a whole diagram can be restyled from its theme, a region from its group, and
 * one element from itself, without touching the others.
 */
import { ValueError } from "./errors.js";
import { pyRepr } from "./py/format.js";
import type { Theme } from "./theme.js";

/** The options of {@link Style}; `null` or omitted means "inherit". */
export interface StyleInit {
  fill?: string | null;
  stroke?: string | null;
  strokeWidth?: number | null;
  /** Corner radius of a box or group; 0 gives square corners. */
  radius?: number | null;
  /** SVG dash pattern such as `"6,4"`; `""` forces a solid line. */
  dash?: string | null;
  shadow?: boolean | null;
  textColor?: string | null;
  fontSize?: number | null;
  opacity?: number | null;
  /** Opacity of the fill alone, leaving the outline and text solid. */
  fillOpacity?: number | null;
  /** Gap in pixels to a second border drawn inside the first; 0 for a single one. */
  double?: number | null;
}

/** Field names in declaration order (the order of the Python dataclass fields). */
const STYLE_FIELDS = [
  "fill",
  "stroke",
  "strokeWidth",
  "radius",
  "dash",
  "shadow",
  "textColor",
  "fontSize",
  "opacity",
  "fillOpacity",
  "double",
] as const;
type StyleField = (typeof STYLE_FIELDS)[number];

const SNAKE: Readonly<Record<StyleField, string>> = {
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

/** Drawing attributes of a node or group. `null` means "inherit". */
export class Style {
  readonly fill: string | null;
  readonly stroke: string | null;
  readonly strokeWidth: number | null;
  readonly radius: number | null;
  readonly dash: string | null;
  readonly shadow: boolean | null;
  readonly textColor: string | null;
  readonly fontSize: number | null;
  readonly opacity: number | null;
  readonly fillOpacity: number | null;
  readonly double: number | null;

  constructor(init: StyleInit = {}) {
    this.fill = init.fill ?? null;
    this.stroke = init.stroke ?? null;
    this.strokeWidth = init.strokeWidth ?? null;
    this.radius = init.radius ?? null;
    this.dash = init.dash ?? null;
    this.shadow = init.shadow ?? null;
    this.textColor = init.textColor ?? null;
    this.fontSize = init.fontSize ?? null;
    this.opacity = init.opacity ?? null;
    this.fillOpacity = init.fillOpacity ?? null;
    this.double = init.double ?? null;
    // Style values are floats in Python (`{value!r}` prints a float repr).
    for (const name of ["strokeWidth", "radius", "fontSize", "double"] as const) {
      const value = this[name];
      if (value !== null && !(value >= 0.0 && value !== Infinity)) {
        throw new ValueError(`${SNAKE[name]} must be a finite number >= 0, got ${pyRepr(value)}`);
      }
    }
    for (const name of ["opacity", "fillOpacity"] as const) {
      const value = this[name];
      if (value !== null && !(0.0 <= value && value <= 1.0)) {
        throw new ValueError(`${SNAKE[name]} must be between 0 and 1, got ${pyRepr(value)}`);
      }
    }
    Object.freeze(this);
  }

  /** This style with every field `over` sets replaced by `over`'s value. */
  merged(over: Style | null | undefined): Style {
    if (over === null || over === undefined) return this;
    const changes: Record<string, unknown> = {};
    let any = false;
    for (const name of STYLE_FIELDS) {
      if (over[name] !== null) {
        changes[name] = over[name];
        any = true;
      }
    }
    return any ? this.replace(changes as StyleInit) : this;
  }

  /** A copy with the given fields replaced (Python `dataclasses.replace`). */
  replace(changes: StyleInit): Style {
    return new Style({ ...this.toInit(), ...changes });
  }

  private toInit(): StyleInit {
    const out: Record<string, unknown> = {};
    for (const name of STYLE_FIELDS) out[name] = this[name];
    return out as StyleInit;
  }

  /** The style expressed by legacy `metadata` keys. */
  static fromMetadata(metadata: Metadata | null | undefined): Style {
    const meta: Metadata = metadata ?? {};
    const get = (k: string): unknown => (meta instanceof Map ? meta.get(k) : meta[k]);
    const picked: Record<string, unknown> = {};
    const has = (k: string): boolean => {
      const v = get(k);
      return v !== null && v !== undefined;
    };
    for (const [snake, camel] of [
      ["fill", "fill"],
      ["stroke", "stroke"],
      ["text_color", "textColor"],
      ["dash", "dash"],
    ] as const) {
      if (has(snake)) picked[camel] = pyStrOf(get(snake));
    }
    for (const [snake, camel] of [
      ["stroke_width", "strokeWidth"],
      ["radius", "radius"],
      ["font_size", "fontSize"],
      ["opacity", "opacity"],
      ["fill_opacity", "fillOpacity"],
      ["double", "double"],
    ] as const) {
      if (has(snake)) picked[camel] = pyFloat(get(snake));
    }
    if (has("shadow")) picked["shadow"] = pyBool(get("shadow"));
    return new Style(picked as StyleInit);
  }
}

/** The `metadata` mapping of an element: a plain object or a Map. */
export type Metadata = Record<string, unknown> | Map<string, unknown>;

/** Python `str(x)` for the values legacy metadata carries. */
function pyStrOf(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : pyRepr(v);
  return String(v);
}

/** Python `float(x)` for a number, bool or numeric string. */
function pyFloat(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") {
    const t = v.trim();
    const lower = t.toLowerCase().replace(/^[+-]/, "");
    if (lower === "nan") return NaN;
    if (lower === "inf" || lower === "infinity") return t.startsWith("-") ? -Infinity : Infinity;
    if (t !== "" && /^[+-]?(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d+)?$/.test(t)) {
      return Number(t.replace(/_/g, ""));
    }
    throw new ValueError(`could not convert string to float: '${v}'`);
  }
  throw new ValueError(`float() argument must be a string or a real number`);
}

/** Python truthiness. */
function pyBool(v: unknown): boolean {
  if (v === null || v === undefined || v === false || v === 0 || v === "") return false;
  if (Array.isArray(v)) return v.length > 0;
  if (v instanceof Map) return v.size > 0;
  if (typeof v === "object") return Object.keys(v as object).length > 0;
  return true;
}

/** The default node {@link Style} taken from `theme`. */
export function themeNodeStyle(theme: Theme): Style {
  return new Style({
    fill: theme.nodeFill,
    stroke: theme.nodeStroke,
    strokeWidth: theme.nodeStrokeWidth,
    radius: theme.nodeRadius,
    dash: "",
    shadow: theme.shadow,
  });
}

/** The default group {@link Style} taken from `theme`. */
export function themeGroupStyle(theme: Theme): Style {
  return new Style({
    fill: theme.groupBg,
    stroke: theme.groupStroke,
    strokeWidth: theme.groupStrokeWidth,
    radius: theme.groupRadius,
    dash: theme.groupDash,
    shadow: false,
  });
}

/**
 * What `style.py` reads from an element or group (Python `getattr` with a
 * default). Elements and groups are not ported yet, so this is a structural
 * type: any object with these optional fields qualifies. Names are the Python
 * attributes in camelCase.
 */
export interface StyleSource {
  parent?: StyleSource | null;
  style?: Style | null;
  childStyle?: Style | null;
  metadata?: Metadata | null;
}

/** Enclosing groups of `element`, outermost first. */
function ancestors(element: StyleSource): StyleSource[] {
  const chain: StyleSource[] = [];
  let parent = element.parent ?? null;
  while (parent !== null && !chain.includes(parent)) {
    chain.push(parent);
    parent = parent.parent ?? null;
  }
  return chain.reverse();
}

/** The style `element` is drawn with. */
export function resolveNodeStyle(theme: Theme, element: StyleSource): Style {
  let style = themeNodeStyle(theme);
  for (const group of ancestors(element)) {
    style = style.merged(group.childStyle ?? null);
  }
  style = style.merged(element.style ?? null);
  return style.merged(Style.fromMetadata(element.metadata ?? null));
}

/** The style the frame of `group` is drawn with. */
export function resolveGroupStyle(theme: Theme, group: StyleSource): Style {
  const style = themeGroupStyle(theme).merged(group.style ?? null);
  return style.merged(Style.fromMetadata(group.metadata ?? null));
}
