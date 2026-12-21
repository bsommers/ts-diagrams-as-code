/**
 * Pure standalone SVG renderer for IIoT diagrams.
 *
 * Port of `renderer_svg.py`. The core imports nothing from `node:*`: the
 * environment variables of the Python version are an injected `env` record, and
 * a font file is read by an injected `fontLoader`.
 */
import { base64Encode } from "./base64.js";
import * as drawing from "./drawing.js";
import type { DrawItem } from "./drawing.js";
import { objectId, portToAnchor, Routing } from "./connections.js";
import type { Port } from "./connections.js";
import { PathKind, Point, Rect, RoutedPath, flatten, pyFloat, pyStrRepr } from "./geometry.js";
import type { Anchor } from "./geometry.js";
import { ValueError } from "./errors.js";
import {
  BELOW_GAP,
  GROUP_TITLE_BASELINE,
  ICON_GAP,
  PLATE_KINDS,
  edgeBadgeRect,
  groupTitleBlock,
  labelArea,
  labelValign,
  metaGet,
  nodeLabel,
  shapeKind,
} from "./labels.js";
import type { EdgeLike, ShapeLike } from "./labels.js";
import { wrapText } from "./metrics.js";
import { InteractiveOverlay } from "./renderer_interactive.js";
import { ShapeLibrary } from "./shapes.js";
import { resolveGroupStyle, resolveNodeStyle } from "./style.js";
import type { Metadata, Style, StyleSource } from "./style.js";
import { htmlEscape } from "./text/pystr.js";
import { Theme } from "./theme.js";
import { pyFormatFixed, pyInt, pyMod, pyRepr, pyRound, pySum, pyStr, svgNum } from "./py/format.js";

export const ENV_FONT = "DIAGRAMS_AS_CODE_FONT";
export const ENV_FONT_FILE = "DIAGRAMS_AS_CODE_FONT_FILE";
export const ENV_SHADOW = "DIAGRAMS_AS_CODE_SHADOW";
export const ENV_SCALE = "DIAGRAMS_AS_CODE_SCALE";

/** Environment variables as the renderer sees them (Python `os.environ`). */
export type Env = Readonly<Record<string, string | undefined>>;
/** Reads a local font file; injected so the core stays free of `node:fs`. */
export type FontLoader = (path: string) => Uint8Array;

/**
 * Node shadow styles. `none` is crisp (default); `offset` is a hard,
 * unblurred drop shadow; `soft` is the legacy blurred shadow.
 */
export const SHADOWS: readonly string[] = ["none", "offset", "soft"];
export const DEFAULT_SHADOW = "none";
/**
 * Default output scale: the SVG width/height attributes are this multiple of
 * the viewBox, so diagrams display larger without changing layout geometry.
 */
export const DEFAULT_SCALE = 1.5;

const FONT_MIME: ReadonlyMap<string, readonly [string, string]> = new Map([
  [".woff2", ["font/woff2", "woff2"]],
  [".woff", ["font/woff", "woff"]],
  [".ttf", ["font/ttf", "truetype"]],
  [".otf", ["font/otf", "opentype"]],
]);

/** Return a validated shadow style from `value` or `DIAGRAMS_AS_CODE_SHADOW`. */
export function resolveShadow(value?: string | null, env: Env = {}): string {
  const raw = value ?? (env[ENV_SHADOW] || DEFAULT_SHADOW);
  const shadow = raw.toLowerCase();
  if (!SHADOWS.includes(shadow)) {
    throw new ValueError(`shadow must be one of (${SHADOWS.map(pyStrRepr).join(", ")}), got ${pyStrRepr(shadow)}`);
  }
  return shadow;
}

/** Return a positive output scale from `value` or `DIAGRAMS_AS_CODE_SCALE`. */
export function resolveScale(value?: number | string | null, env: Env = {}): number {
  const raw: number | string = value ?? (env[ENV_SCALE] || DEFAULT_SCALE);
  const reprRaw = typeof raw === "string" ? pyStrRepr(raw) : pyRepr(raw);
  let scale: number;
  try {
    scale = typeof raw === "string" ? pyFloat(raw) : raw;
  } catch {
    throw new ValueError(`scale must be a positive number, got ${reprRaw}`);
  }
  if (!(scale > 0)) throw new ValueError(`scale must be a positive number, got ${reprRaw}`);
  return scale;
}

/** Python `Path(p).suffix`. */
function pathSuffix(path: string): string {
  const name = path.split("/").filter((s) => s !== "").pop() ?? "";
  const i = name.lastIndexOf(".");
  return i <= 0 || i === name.length - 1 ? "" : name.slice(i);
}

/**
 * Build an `@font-face` rule for a local font file (embedded, read by `loader`)
 * or http(s) URL (linked).
 */
export function fontFaceCss(fontFile: string, family: string, loader: FontLoader | null = null): string {
  let src: string;
  if (fontFile.startsWith("http://") || fontFile.startsWith("https://")) {
    const suffix = pathSuffix(fontFile.split("?")[0]!).toLowerCase();
    const fmt = FONT_MIME.get(suffix)?.[1];
    src = `url('${fontFile}')` + (fmt ? ` format('${fmt}')` : "");
  } else {
    const suffix = pathSuffix(fontFile);
    const entry = FONT_MIME.get(suffix.toLowerCase());
    if (entry === undefined) {
      const known = [...FONT_MIME.keys()].sort().map(pyStrRepr).join(", ");
      throw new ValueError(`unsupported font file type ${pyStrRepr(suffix)}; use [${known}]`);
    }
    if (loader === null) throw new ValueError(`no font loader given to read ${pyStrRepr(fontFile)}`);
    const data = base64Encode(loader(fontFile));
    src = `url('data:${entry[0]};base64,${data}') format('${entry[1]}')`;
  }
  return `@font-face { font-family: '${family}'; src: ${src}; font-weight: 100 900; }`;
}

/** A number as SVG text: no trailing `.0`, at most three decimals. */
export function num(value: number): string {
  return svgNum(value);
}

/** Attributes whose values are lengths or coordinates. */
const NUMERIC_ATTRS =
  "x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|d|points|transform|dx|dy|" +
  "stroke-width|font-size|viewBox|opacity|fill-opacity";
// Python's `\s` is the Unicode whitespace of `str.isspace`; JavaScript's differs a little.
const PY_SPACE = "\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const ATTR_RE = new RegExp(`(?<=[${PY_SPACE}])(${NUMERIC_ATTRS})="([^"]*)"`, "g");
const DECIMAL_RE = /-?\d+\.\d+(?:[eE][-+]?\d+)?/g;
const TRANSFORM_RE = /(\w+)\(([^)]*)\)/g;

/**
 * `markup` with every coordinate and length rounded to `places` decimals.
 *
 * Only numeric attributes are touched, never text content or names, so a
 * label such as "p < 0.00125" is left as written. Scale and rotation factors
 * in a `transform` keep four more places, since a glyph scale of 0.013
 * rounded to 0.01 would shrink the glyph by a quarter. Trailing zeros are
 * dropped and a negative zero is written as 0.
 */
export function fixPrecision(markup: string, places = 2): string {
  const rounded = (text: string, digits: number): string => {
    const value = pyRound(Number(text), digits);
    let out: string;
    if (digits > 0) {
      out = pyFormatFixed(value, digits).replace(/0+$/, "").replace(/\.+$/, "");
    } else {
      out = pyFormatFixed(value, 0);
    }
    return out === "-0" || out === "" ? "0" : out;
  };
  const length = (m: string): string => rounded(m, places);
  const factor = (m: string): string => rounded(m, places + 4);
  const transform = (_m: string, fn: string, args: string): string => {
    const digits = fn === "translate" ? length : factor;
    return `${fn}(${args.replace(DECIMAL_RE, digits)})`;
  };
  return markup.replace(ATTR_RE, (_m, name: string, value: string) => {
    if (name === "transform") return `${name}="${value.replace(TRANSFORM_RE, transform)}"`;
    return `${name}="${value.replace(DECIMAL_RE, length)}"`;
  });
}

// ---- structural types of what `render` reads -------------------------------------

/** A node as the renderer reads it: a `Shape`, `Junction` or a primitive that draws itself. */
export interface RenderElement extends StyleSource {
  id: string;
  label?: string | null;
  bounds: Rect;
  z?: number;
  children?: readonly unknown[] | null;
  kind?: string | null;
  labelPosition?: string;
  icon?: string | null;
  metadata?: Metadata | null;
  parent?: (StyleSource & { id: string }) | null;
  draw?(style: Style, theme: Theme): DrawItem[] | null;
}

/** A group frame as the renderer reads it. */
export interface RenderGroup extends StyleSource {
  id: string;
  label?: string | null;
  bounds: Rect;
  headerHeight?: number;
  parent?: RenderGroup | null;
  /** Side notes of a band: drawing items, given the theme. */
  noteItems?: ((theme: Theme) => DrawItem[]) | null;
}

/** An end of an edge: an element or a group. */
export interface RenderEndpoint {
  id?: string;
  bounds?: Rect | null;
  parent?: { id: string } | null;
}

/** An edge as the renderer reads it. */
export interface RenderEdge extends EdgeLike {
  source: RenderEndpoint;
  target: RenderEndpoint;
  label: string;
  color: string | null;
  style: string;
  width: number | null;
  head: string;
  tail: string;
  arrowSize: number;
  arrowHead: boolean;
  arrowTail: boolean;
  ellipsis: boolean;
  z?: number;
  customArrows?: boolean;
  routing?: string;
  cornerRadius?: number | null;
  manualWaypoints?: readonly Point[] | null;
  waypoints?: readonly Point[] | null;
  resolvedPath?: RoutedPath | null;
  sourcePort?: Port | null;
  targetPort?: Port | null;
}

/** What `SVGRenderer.render` takes: the solved parts of a diagram. */
export interface RenderArgs {
  elements?: readonly RenderElement[] | null;
  groups?: readonly RenderGroup[] | null;
  edges?: readonly RenderEdge[] | null;
  width?: number;
  height?: number;
  /** Routed paths by edge (`Map<Edge, RoutedPath>`; an `objectId` key is read too). */
  routes?: ReadonlyMap<unknown, RoutedPath> | null;
  interactive?: boolean;
}

/**
 * A solved diagram: exactly what rendering reads. `Diagram` (src/diagram.ts)
 * implements it; see {@link renderDiagramSvg}.
 */
export interface RenderDiagram {
  title?: string;
  /** Canvas size in px. */
  width: number;
  height: number;
  shapes: readonly RenderElement[];
  groups: readonly RenderGroup[];
  edges: readonly RenderEdge[];
  /** Routed paths, keyed by edge. */
  routes: ReadonlyMap<unknown, RoutedPath> | null;
  theme: Theme;
  /** Font stack that overrides the theme's (Python `font_family`), or `null`. */
  fontFamily?: string | null;
  /** Decimal places kept in coordinates and lengths. */
  precision: number;
  /** Half-pixel shift for crisp odd-width strokes (Python `pixel_snap`). */
  pixelSnap: boolean;
  shadow?: string | null;
  scale?: number | null;
  fontFile?: string | null;
  interactive: boolean;
}

/** Options of {@link SVGRenderer}. */
export interface SVGRendererOptions {
  precision?: number;
  crisp?: boolean;
  shadow?: string | null;
  scale?: number | string | null;
  /** Font file (embedded) or URL (linked) declared with `@font-face`. */
  fontFile?: string | null;
  /** Environment for `DIAGRAMS_AS_CODE_*` fallbacks; default none. */
  env?: Env;
  /** Reads a local font file for embedding. */
  fontLoader?: FontLoader | null;
}

const asNum = (v: unknown): number => (typeof v === "number" ? v : typeof v === "string" ? pyFloat(v) : Number(v));

/** Python `int(v)` of a metadata value. */
function pyIntOf(v: unknown): number {
  if (typeof v === "string") {
    const t = v.trim();
    if (!/^[+-]?\d+$/.test(t)) throw new ValueError(`invalid literal for int() with base 10: ${pyStrRepr(v)}`);
    return Number(t);
  }
  if (typeof v === "boolean") return v ? 1 : 0;
  return pyInt(Number(v));
}

const esc = (s: string): string => htmlEscape(s, true);

const hasPoints = (p: RoutedPath | null | undefined): p is RoutedPath => p !== null && p !== undefined && p.length > 0;

/** Renderer converting diagram elements, groups, and edges into crisp SVG XML. */
export class SVGRenderer extends InteractiveOverlay {
  readonly theme: Theme;
  /** Node shadow style: `none` (default), `offset` or `soft`. */
  shadow: string;
  /** Output size as a multiple of the viewBox. */
  scale: number;
  /** Font file (embedded) or URL (linked) declared with `@font-face`. */
  fontFile: string | null;
  /** Decimal places kept in coordinates and lengths. */
  precision: number;
  /**
   * Shift the drawing half a pixel so odd-width strokes on whole-pixel
   * coordinates cover whole pixels instead of straddling two.
   */
  crisp: boolean;
  shapes = new ShapeLibrary();
  private fontLoader: FontLoader | null;
  /** Ids the diagram's own nodes and groups use in the drawing being rendered. */
  private takenIds: ReadonlySet<string> = new Set();

  constructor(theme: Theme, options: SVGRendererOptions = {}) {
    super();
    const env = options.env ?? {};
    this.theme = theme;
    this.shadow = resolveShadow(options.shadow ?? null, env);
    this.scale = resolveScale(options.scale ?? null, env);
    this.fontFile = options.fontFile || env[ENV_FONT_FILE] || null;
    this.precision = Math.max(0, pyInt(options.precision ?? 2));
    this.crisp = Boolean(options.crisp);
    this.fontLoader = options.fontLoader ?? null;
  }

  /**
   * An id for one of the renderer's own definitions (filter, marker, clip).
   *
   * A node or group may be called `shadow` or `arrow` too. Two elements
   * with one id make `url(#shadow)` ambiguous: a renderer that resolves it
   * to the node finds no filter there and drops every shape that asked for
   * the shadow. So the definition steps aside and keeps the plain name only
   * when nothing in the diagram has it. `suffixes` lists the endings the
   * caller appends to the result, all of which must be free.
   */
  defId(name: string, suffixes: readonly string[] = [""]): string {
    let candidate = name;
    let n = 1;
    while (suffixes.some((s) => this.takenIds.has(candidate + s))) {
      n += 1;
      candidate = n === 2 ? `${name}-def` : `${name}-def${n - 1}`;
    }
    return candidate;
  }

  markerIdForColor(color: string): string {
    if (color === this.theme.accent) return this.defId("arrow", ["", "-tail"]);
    const slug = color.replace(/[^a-zA-Z0-9_-]/g, "");
    return this.defId(`arrow-${slug}`, ["", "-tail"]);
  }

  contrastColor(hexColor: unknown): string {
    if (typeof hexColor !== "string") return this.theme.text;
    let clean = hexColor.trim().replace(/^#+/, "");
    if (clean.length === 3) clean = [...clean].map((ch) => ch + ch).join("");
    if (clean.length === 6) {
      const pair = (s: string): number => (/^[0-9a-fA-F]{2}$/.test(s) ? parseInt(s, 16) : NaN);
      const r = pair(clean.slice(0, 2));
      const g = pair(clean.slice(2, 4));
      const b = pair(clean.slice(4, 6));
      if (!Number.isNaN(r + g + b)) {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
        return lum > 0.55 ? "#000000" : "#FFFFFF";
      }
    }
    return this.theme.text;
  }

  /** Break label text into visually balanced lines at word boundaries. */
  static wrapText(text: string, maxChars = 15): string[] {
    return wrapText(text, maxChars);
  }

  /** A group's title, set on the same baseline as before (24px below its top). */
  private groupLabel(label: string, x: number, top: number, indent: string): string {
    const block = groupTitleBlock(label);
    const first = block.baselines(0.0)[0]!;
    return block.toSvg(x, top + GROUP_TITLE_BASELINE - first, {
      anchor: "start",
      valign: "top",
      fill: this.theme.accent,
      fontFamily: this.theme.fontFamily,
      indent,
    });
  }

  /** Render complete SVG string for provided diagram elements and connections. */
  render(args: RenderArgs = {}): string {
    const elementList = [...(args.elements ?? [])];
    const groupList = [...(args.groups ?? [])];
    const edgeList = [...(args.edges ?? [])];
    const width = args.width ?? 1200.0;
    const height = args.height ?? 800.0;
    const routes = args.routes ?? null;
    const interactive = args.interactive ?? false;
    this.takenIds = new Set([...elementList, ...groupList].map((item) => String(item.id)));

    const wVal = Number.isInteger(width) ? pyStr(width, false) : pyRepr(width);
    const hVal = Number.isInteger(height) ? pyStr(height, false) : pyRepr(height);

    const outNum = (v: number): string => {
      const r = pyRound(v, 2);
      return Number.isInteger(r) ? pyStr(r === 0 ? 0 : r, false) : pyRepr(r);
    };
    const outW = outNum(width * this.scale);
    const outH = outNum(height * this.scale);
    const svgClass = interactive ? ' class="diagram-interactive"' : "";
    let lines: string[] = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wVal} ${hVal}" width="${outW}" height="${outH}"${svgClass}>`,
    ];
    lines.push(...this.defs(edgeList, interactive));

    // Canvas background fill
    lines.push(`  <rect width="100%" height="100%" fill="${this.theme.background}"/>`);
    if (interactive) lines.push(this.overlayIds('  <g id="diagram-content">'));

    // Painted back to front: group frames, edge lines, edge badges, nodes.
    const halfPixel = this.crisp && pyMod(pyRound(this.theme.nodeStrokeWidth), 2) === 1;
    if (halfPixel) lines.push('  <g transform="translate(0.5 0.5)">');
    // Within the nodes, lower `z` first; a negative `z` goes under the
    // edges and an edge with a positive `z` goes over the nodes.
    // A shape that holds others is a frame, like a group: it also goes under
    // the edges, so a line to a shape inside it is not hidden by its fill.
    const ordered = elementList
      .map((el, i) => [el, i] as const)
      .sort((a, b) => (a[0].z ?? 0.0) - (b[0].z ?? 0.0) || a[1] - b[1])
      .map(([el]) => el);
    const zOf = (o: { z?: number }): number => o.z ?? 0.0;
    const backdrop = (el: RenderElement): boolean => zOf(el) < 0.0 || (el.children?.length ?? 0) > 0;

    lines.push(...this.groupsPass(groupList, interactive));
    lines.push(...this.nodesPass(ordered.filter((el) => backdrop(el)), interactive));
    lines.push(...this.edgesPass(edgeList.filter((e) => zOf(e) <= 0.0), routes, interactive));
    lines.push(...this.nodesPass(ordered.filter((el) => !backdrop(el)), interactive));
    lines.push(...this.edgesPass(edgeList.filter((e) => zOf(e) > 0.0), routes, interactive));
    if (halfPixel) lines.push("  </g>");
    lines = lines.map((line) => fixPrecision(line, this.precision));

    if (interactive) {
      lines.push("  </g>");
      lines.push(...this.renderInteractiveControls(width, height));
      lines.push(...this.renderInteractiveMinimap(width, height));
      lines.push(...this.renderInteractiveScript(width, height));
    }

    lines.push("</svg>");
    return lines.join("\n");
  }

  /** Arrow markers for every edge colour, the shadow filter, interactive styles. */
  private defs(edgeList: readonly RenderEdge[], interactive: boolean): string[] {
    const t = this.theme;
    // Marker size is in stroke widths; keep arrowheads readable on hairlines.
    const edgeW = Math.max(t.edgeWidth, 0.1);
    const marker = num((6.0 * Math.max(edgeW, 1.5)) / edgeW);
    const arrow = this.markerIdForColor(t.accent);
    const lines: string[] = [
      "  <defs>",
      `    <marker id="${arrow}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="${marker}" markerHeight="${marker}" orient="auto-start-reverse">`,
      `      <path d="M 0 1 L 10 5 L 0 9 z" fill="${t.accent}"/>`,
      "    </marker>",
      `    <marker id="${arrow}-tail" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="${marker}" markerHeight="${marker}" orient="auto">`,
      `      <path d="M 10 1 L 0 5 L 10 9 z" fill="${t.accent}"/>`,
      "    </marker>",
    ];

    // Register dynamic colored arrow markers for distinct edge styles
    const registered = new Set<string>([t.accent]);
    for (const e of edgeList) {
      const c = e.color || t.edgeColor;
      if (!registered.has(c)) {
        registered.add(c);
        const mId = this.markerIdForColor(c);
        lines.push(
          `    <marker id="${mId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="${marker}" markerHeight="${marker}" orient="auto-start-reverse">`,
        );
        lines.push(`      <path d="M 0 1 L 10 5 L 0 9 z" fill="${c}"/>`);
        lines.push("    </marker>");
        lines.push(
          `    <marker id="${mId}-tail" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="${marker}" markerHeight="${marker}" orient="auto">`,
        );
        lines.push(`      <path d="M 10 1 L 0 5 L 10 9 z" fill="${c}"/>`);
        lines.push("    </marker>");
      }
    }

    if (this.shadow === "soft" || this.shadow === "offset") {
      const soft = this.shadow === "soft";
      const extent = soft ? "120%" : "125%";
      const drop = soft
        ? '<feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#000000" flood-opacity="0.4"/>'
        : '<feDropShadow dx="3" dy="3" stdDeviation="0" flood-color="#000000" flood-opacity="0.35"/>';
      lines.push(`    <filter id="${this.defId("shadow")}" x="-10%" y="-10%" width="${extent}" height="${extent}">`);
      lines.push(`      ${drop}`);
      lines.push("    </filter>");
    }
    if (this.fontFile) {
      const family = t.fontFamily.split(",")[0]!.trim().replace(/^['"]+|['"]+$/g, "");
      lines.push(`    <style>${fontFaceCss(this.fontFile, family, this.fontLoader)}</style>`);
    }
    if (interactive) {
      lines.push(
        `    <clipPath id="${this.defId("minimap-clip")}"><rect x="0" y="0" width="160" height="100" rx="6"/></clipPath>`,
      );
      lines.push(this.renderInteractiveStyles());
    }
    lines.push("  </defs>");
    return lines;
  }

  /** Group frames and titles, outermost first. */
  private groupsPass(groupList: readonly RenderGroup[], interactive: boolean): string[] {
    const lines: string[] = [];
    // Hierarchically: outermost parent groups first.
    const getDepth = (g: RenderGroup): number => {
      let d = 0;
      let curr = g.parent ?? null;
      while (curr !== null) {
        d += 1;
        curr = curr.parent ?? null;
      }
      return d;
    };
    const sortedGroups = groupList
      .map((g, i) => [g, getDepth(g), i] as const)
      .sort((a, b) => a[1] - b[1] || a[2] - b[2])
      .map(([g]) => g);
    for (const g of sortedGroups) {
      const b = g.bounds;
      const escapedGId = esc(g.id);
      const gStyle = resolveGroupStyle(this.theme, g);
      const gFill = gStyle.fill;
      const gStroke = gStyle.stroke;
      let gFrame = `rx="${num(gStyle.radius!)}" fill="${gFill}" stroke="${gStroke}" stroke-width="${num(gStyle.strokeWidth!)}"`;
      if (gStyle.dash) gFrame += ` stroke-dasharray="${gStyle.dash}"`;
      if (interactive) {
        const pAttr = g.parent ? ` data-parent-group="${esc(g.parent.id)}"` : "";
        const hH = g.headerHeight ?? 35.0;
        const gLabel = esc(g.label || "");
        lines.push(
          `  <g id="${escapedGId}" class="diagram-group" data-group-id="${escapedGId}" ` +
            `data-label="${gLabel}" ` +
            `data-collapsed="false" data-orig-height="${pyRepr(b.height)}" data-header-height="${pyRepr(hH)}"${pAttr}>`,
        );
        lines.push(
          `    <rect class="group-box" x="${pyRepr(b.x)}" y="${pyRepr(b.y)}" width="${pyRepr(b.width)}" height="${pyRepr(b.height)}" ` +
            `${gFrame} />`,
        );
        lines.push(`    <g class="group-header" data-group-id="${escapedGId}">`);
        lines.push(
          `      <rect x="${pyRepr(b.x)}" y="${pyRepr(b.y)}" width="${pyRepr(b.width)}" height="${pyRepr(hH)}" rx="8" fill="transparent" />`,
        );
        lines.push(`      <text class="group-toggle" x="${pyRepr(b.x + 14)}" y="${pyRepr(b.y + 22)}">\u25BC</text>`);
        if (g.label) lines.push(this.groupLabel(g.label, b.x + 32, b.y, "      "));
        lines.push("    </g>");
        lines.push(...this.groupNotes(g, "    "));
        lines.push("  </g>");
      } else {
        lines.push(`  <g id="${escapedGId}">`);
        lines.push(
          `    <rect x="${pyRepr(b.x)}" y="${pyRepr(b.y)}" width="${pyRepr(b.width)}" height="${pyRepr(b.height)}" ` +
            `${gFrame} />`,
        );
        if (g.label) lines.push(this.groupLabel(g.label, b.x + 16, b.y, "    "));
        lines.push(...this.groupNotes(g, "    "));
        lines.push("  </g>");
      }
    }
    return lines;
  }

  /** Side notes of a band, if the group has any. */
  private groupNotes(g: RenderGroup, indent: string): string[] {
    const notes = g.noteItems;
    return typeof notes === "function" ? drawing.itemsSvg(notes.call(g, this.theme), indent) : [];
  }

  /**
   * An edge whose weight or arrowheads are its own: heads drawn as shapes.
   *
   * The line stops short of each filled head so its square end does not
   * show through the point. With `ellipsis` the middle is three dots.
   */
  private customEdge(e: RenderEdge, path: RoutedPath, color: string, dash: string): string[] {
    const width = e.width !== null && e.width !== undefined ? e.width : this.theme.edgeWidth;
    const length = drawing.arrowLength(width, e.arrowSize);
    const pts: Point[] = [...path.points];
    const ends: Array<[Point, Point, string]> = []; // tip, direction, style
    const flat = flatten(path);

    const direction = (a: Point, b: Point): Point => new Point(b.x - a.x, b.y - a.y);
    const distinct = (points: Point[]): Point =>
      points.slice(1).find((p) => p.distanceTo(points[0]!) > 1e-6) ?? points[0]!;
    const reversed = <T>(xs: T[]): T[] => [...xs].reverse();

    if (e.arrowHead && e.head !== "none") {
      const last = flat[flat.length - 1]!;
      ends.push([last, direction(distinct(reversed(flat)), last), e.head]);
      pts[pts.length - 1] = SVGRenderer.pulledBack(pts[pts.length - 1]!, distinct(reversed(pts)), drawing.arrowTrim(e.head, length));
    }
    if (e.arrowTail && e.tail !== "none") {
      ends.push([flat[0]!, direction(distinct(flat), flat[0]!), e.tail]);
      pts[0] = SVGRenderer.pulledBack(pts[0]!, distinct(pts), drawing.arrowTrim(e.tail, length));
    }
    const line = new RoutedPath(path.kind, pts, path.cornerRadius);
    const attrs = `fill="none" stroke="${color}" stroke-width="${num(width)}"${dash}`;
    const out: string[] = [];
    if (e.ellipsis) {
      // Centre the dots on the whole line, not on what is left after trimming.
      const lastP = path.points[path.points.length - 1]!;
      const skew = (lastP.distanceTo(pts[pts.length - 1]!) - path.points[0]!.distanceTo(pts[0]!)) / 2.0;
      const [before, dots, after] = SVGRenderer.ellipsis(flatten(line), Math.max(6.0, 3.0 * width), skew);
      for (const part of [before, after]) {
        if (part.length >= 2) out.push(`<path d="${drawing.svgD(drawing.polyline(part))}" ${attrs} />`);
      }
      const radius = Math.max(1.25, 0.75 * width);
      for (const p of dots) out.push(new drawing.PathItem(drawing.ellipse(p.x, p.y, radius), { fill: color }).toSvg());
    } else {
      out.push(`<path d="${line.svgD()}" ${attrs} />`);
    }
    for (const [tip, toward, style] of ends) {
      out.push(...drawing.itemsSvg(drawing.arrowhead(tip, toward, style, length, color, width)));
    }
    return out;
  }

  /** `end` moved `distance` towards `neighbour`, at most most of the way. */
  static pulledBack(end: Point, neighbour: Point, distance: number): Point {
    const span = end.distanceTo(neighbour);
    if (distance <= 0.0 || span <= 1e-6) return end;
    const t = Math.min(distance, 0.9 * span) / span;
    return new Point(end.x + (neighbour.x - end.x) * t, end.y + (neighbour.y - end.y) * t);
  }

  /**
   * Split a polyline around its middle: (before, three dot centres, after).
   *
   * `skew` moves the middle along the line, towards its end when positive.
   */
  static ellipsis(pts: Point[], pitch: number, skew = 0.0): [Point[], Point[], Point[]] {
    const lengths: number[] = [];
    for (let i = 0; i + 1 < pts.length; i++) lengths.push(pts[i]!.distanceTo(pts[i + 1]!));
    const total = pySum(lengths);
    const gap = Math.min(4.0 * pitch, total * 0.6);

    const at = (distance: number): [Point, number] => {
      let run = 0.0;
      for (let i = 0; i < lengths.length; i++) {
        const seg = lengths[i]!;
        if (run + seg >= distance && seg > 0.0) {
          const t = (distance - run) / seg;
          const a = pts[i]!;
          const b = pts[i + 1]!;
          return [new Point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t), i];
        }
        run += seg;
      }
      return [pts[pts.length - 1]!, pts.length - 2];
    };

    const mid = total / 2.0 + skew;
    const [start, i0] = at(mid - gap / 2.0);
    const [stop, i1] = at(mid + gap / 2.0);
    const step = gap / 4.0;
    const dots = [-1, 0, 1].map((k) => at(mid + k * step)[0]);
    return [[...pts.slice(0, i0 + 1), start], dots, [stop, ...pts.slice(i1 + 1)]];
  }

  /**
   * The path to draw for `e`.
   *
   * Normally the route the layout produced. An edge drawn without a layout
   * (the renderer called directly) falls back to its own waypoints, or to a
   * straight line between its ports.
   */
  private edgePath(e: RenderEdge, routes: ReadonlyMap<unknown, RoutedPath> | null): RoutedPath {
    let path: RoutedPath | null = null;
    if (routes !== null) {
      const found = routes.get(e);
      path = hasPoints(found) ? found : null;
      if (path === null) {
        const byId = routes.get(objectId(e));
        path = hasPoints(byId) ? byId : null;
      }
    }
    if (path === null) {
      const resolved = e.resolvedPath ?? null;
      if (resolved !== null) path = resolved;
    }
    if (path !== null) return path;

    const mw = e.manualWaypoints;
    const waypoints = mw && mw.length > 0 ? mw : e.waypoints;
    if (waypoints && waypoints.length > 0) {
      const kind = e.routing === Routing.CURVE ? PathKind.BEZIER_CHAIN : PathKind.POLYLINE;
      return new RoutedPath(kind, waypoints, Number(e.cornerRadius || 0.0));
    }

    const srcB = e.source?.bounds ?? null;
    const tgtB = e.target?.bounds ?? null;
    if (srcB === null || tgtB === null) throw new ValueError(`No route provided for edge ${e.label}`);

    const portPoint = (box: Rect, port: Port | null | undefined): Point => {
      if (port === null || port === undefined) return box.center;
      const anchor: Anchor = portToAnchor(port);
      return box.getAnchor(anchor);
    };
    return new RoutedPath(PathKind.POLYLINE, [portPoint(srcB, e.sourcePort), portPoint(tgtB, e.targetPort)]);
  }

  /** Edge lines, then their badges on top so no line strikes through a label. */
  private edgesPass(
    edgeList: readonly RenderEdge[],
    routes: ReadonlyMap<unknown, RoutedPath> | null,
    interactive: boolean,
  ): string[] {
    const lines: string[] = [];
    const getGroupId = (elem: RenderEndpoint): string | null => {
      if (elem && (elem as { isGroup?: boolean }).isGroup) return elem.id ?? null;
      if (elem && elem.parent !== null && elem.parent !== undefined) return elem.parent.id;
      return null;
    };

    const badgeLayer: string[] = [];
    for (const e of edgeList) {
      const path = this.edgePath(e, routes);
      if (path.points.length < 2) continue;

      const pathD = path.svgD();
      const edgeColor = e.color || this.theme.edgeColor;
      const dash =
        e.style === "dashed" ? ' stroke-dasharray="5,5"' : e.style === "dotted" ? ' stroke-dasharray="2,2"' : "";

      const mId = this.markerIdForColor(edgeColor);
      const markerEnd = e.arrowHead && e.head !== "none" ? ` marker-end="url(#${mId})"` : "";
      const markerStart = e.arrowTail && e.tail !== "none" ? ` marker-start="url(#${mId}-tail)"` : "";
      const custom = e.customArrows ? this.customEdge(e, path, edgeColor, dash) : null;
      const plain = `<path d="${pathD}" fill="none" stroke="${edgeColor}" stroke-width="${num(this.theme.edgeWidth)}"${dash}${markerStart}${markerEnd} />`;

      if (interactive) {
        const srcGid = getGroupId(e.source);
        const tgtGid = getGroupId(e.target);
        const srcId = e.source?.id ?? "";
        const tgtId = e.target?.id ?? "";
        let edgeAttrs = "";
        if (srcId) edgeAttrs += ` data-source-id="${esc(srcId)}"`;
        if (tgtId) edgeAttrs += ` data-target-id="${esc(tgtId)}"`;
        if (srcGid) edgeAttrs += ` data-source-group="${esc(srcGid)}"`;
        if (tgtGid) edgeAttrs += ` data-target-group="${esc(tgtGid)}"`;
        lines.push(`  <g class="diagram-edge"${edgeAttrs}>`);
        if (custom !== null) lines.push(...custom.map((part) => `    ${part}`));
        else lines.push(`    ${plain}`);
      } else if (custom !== null) {
        lines.push(...custom.map((part) => `  ${part}`));
      } else {
        lines.push(`  ${plain}`);
      }

      // Centered protocol badge so edge lines don't cross text
      const badgeRect = edgeBadgeRect(e, path);
      if (badgeRect !== null) {
        const meta = e.metadata ?? null;
        const pick = (key: string, dflt: string): string => {
          const v = metaGet(meta, key);
          return v === undefined ? dflt : String(v);
        };
        const badgeFill = pick("badge_fill", this.theme.nodeFill);
        const badgeTextColor = pick("badge_text_color", this.theme.text);
        const fs = metaGet(meta, "font_size");
        const fontSize = fs === undefined ? 10.0 : asNum(fs);
        const badgeSvg = this.shapes.renderBadge(
          badgeRect.x,
          badgeRect.y,
          e.label,
          badgeFill,
          badgeTextColor,
          fontSize,
          badgeRect.height,
          8.0,
          this.theme.fontFamily,
          e.labelWrap ?? e._labelWrap ?? null,
        );
        if (interactive) {
          // Kept with its edge so collapsing a group hides both together.
          lines.push(`    ${badgeSvg}`);
        } else {
          badgeLayer.push(`  ${badgeSvg}`);
        }
      }

      if (interactive) lines.push("  </g>");
    }

    // Badges go above every edge line, so no line strikes through a label.
    lines.push(...badgeLayer);
    return lines;
  }

  /** Node shapes with their icons and labels. */
  private nodesPass(elementList: readonly RenderElement[], interactive: boolean): string[] {
    const lines: string[] = [];
    for (const el of elementList) {
      const b = el.bounds;
      const escapedElId = esc(el.id);
      const style = resolveNodeStyle(this.theme, el);
      const items = typeof el.draw === "function" ? el.draw(style, this.theme) : null;
      if (items !== null && items.length === 0) continue; // an element that draws itself and has nothing to show
      let nodeAttrs =
        style.shadow && items === null && this.shadow !== "none" ? ` filter="url(#${this.defId("shadow")})"` : "";
      if (style.opacity !== null && style.opacity < 1.0) nodeAttrs += ` opacity="${num(style.opacity)}"`;
      if (interactive) {
        const escapedLabel = esc(el.label || "");
        const pAttr = el.parent ? ` data-parent-group="${esc(el.parent.id)}"` : "";
        lines.push(
          `  <g id="${escapedElId}" class="diagram-node" data-node-id="${escapedElId}" data-label="${escapedLabel}"${pAttr}${nodeAttrs}>`,
        );
      } else {
        lines.push(`  <g id="${escapedElId}"${nodeAttrs}>`);
      }

      if (items !== null) {
        lines.push(...drawing.itemsSvg(items, "    "));
        lines.push("  </g>");
        continue;
      }

      const kindRaw = el.kind === undefined ? "box" : el.kind;
      const kind = (kindRaw || "box").toLowerCase().replace(/-/g, "_");

      let labelPos = el.labelPosition ?? "auto";
      if (labelPos === "auto") labelPos = kind === "icon" ? "bottom" : "inside";
      else if (labelPos === "below") labelPos = "bottom";

      const fill = style.fill!;
      const stroke = style.stroke!;
      const strokeWidth = num(style.strokeWidth!);
      const meta = el.metadata ?? null;

      if (kind === "icon") {
        // Pure icon: no container background box
      } else if (kind === "box") {
        lines.push(
          `    ${this.shapes.renderBox(b.x, b.y, b.width, b.height, fill, stroke, strokeWidth, num(style.radius!), style.dash || "", style.fillOpacity)}`,
        );
        const gap = style.double ?? 0.0;
        if (gap > 0.0 && b.width > 2.0 * gap && b.height > 2.0 * gap) {
          // Second border, inset; its corners follow the outer ones.
          lines.push(
            `    ${this.shapes.renderBox(b.x + gap, b.y + gap, b.width - 2.0 * gap, b.height - 2.0 * gap, "none", stroke, strokeWidth, num(Math.max((style.radius ?? 0.0) - gap, 0.0)), style.dash || "")}`,
          );
        }
      } else if (kind === "cylinder") {
        lines.push(`    ${this.shapes.renderCylinder(b.x, b.y, b.width, b.height, fill, stroke, strokeWidth)}`);
      } else if (kind === "database" || kind === "db") {
        const v = metaGet(meta, "num_tiers");
        const numTiers = v === undefined ? 3 : pyIntOf(v);
        lines.push(`    ${this.shapes.renderDatabase(b.x, b.y, b.width, b.height, fill, stroke, strokeWidth, numTiers)}`);
      } else if (kind === "server_rack" || kind === "rack" || kind === "server") {
        const v = metaGet(meta, "num_units");
        const numUnits = v === undefined ? 4 : pyIntOf(v);
        lines.push(`    ${this.shapes.renderServerRack(b.x, b.y, b.width, b.height, fill, stroke, strokeWidth, numUnits)}`);
      } else if (kind === "cloud") {
        lines.push(`    ${this.shapes.renderCloud(b.x, b.y, b.width, b.height, fill, stroke, strokeWidth)}`);
      } else if (kind === "diamond" || kind === "rhombus" || kind === "decision") {
        lines.push(`    ${this.shapes.renderDiamond(b.x, b.y, b.width, b.height, fill, stroke, strokeWidth)}`);
      } else {
        lines.push(`    ${this.shapes.renderBox(b.x, b.y, b.width, b.height, fill, stroke, strokeWidth)}`);
      }

      // Determine text color with proper contrast
      let textColor = style.textColor;
      if (textColor === null) {
        if (labelPos === "bottom" || kind === "icon") textColor = this.theme.text;
        else if (fill !== this.theme.nodeFill) textColor = this.contrastColor(fill);
        else textColor = this.theme.text;
      }

      const iconName = el.icon ?? null;
      const label = nodeLabel(el as unknown as ShapeLike);
      const family = this.theme.fontFamily;
      const iconColor = (): string => {
        const v = metaGet(meta, "icon_color");
        return v === undefined ? this.theme.accent : String(v);
      };

      if (label.position === "bottom") {
        // Icon centred in the shape (or alone, for kind="icon"); label underneath.
        if (iconName) {
          let iconSize: number;
          let iconY: number;
          const v = metaGet(meta, "icon_size");
          if (kind === "icon") {
            iconSize = v === undefined ? Math.min(36.0, Math.max(24.0, Math.min(b.width, b.height) * 0.6)) : asNum(v);
            iconY = b.y + Math.max(2.0, (b.height - iconSize) / 2.0);
          } else {
            iconSize = v === undefined ? Math.min(28.0, Math.max(18.0, b.height * 0.45)) : asNum(v);
            iconY = b.center.y - iconSize / 2.0;
          }
          lines.push(
            `    ${this.shapes.renderIcon(iconName, b.center.x - iconSize / 2.0, iconY, iconSize, iconColor())}`,
          );
        }
        if (label.block !== null) {
          lines.push(
            label.block.toSvg(b.center.x, b.bottom + BELOW_GAP, {
              valign: "top",
              fill: textColor,
              fontFamily: family,
              indent: "    ",
            }),
          );
        }
      } else {
        // Icon (if any) stacked above the label, the pair centred in the
        // part of the shape its artwork leaves free.
        const area = labelArea(el as unknown as ShapeLike);
        const cx = area.center.x;
        let top = area.y + (area.height - label.contentHeight) / 2.0;
        if (labelValign(el as unknown as ShapeLike) === "top") top = area.y + 6.0 + (style.double ?? 0.0);
        if (PLATE_KINDS.has(shapeKind(el as unknown as ShapeLike)) && (iconName || label.block !== null)) {
          // The artwork fills the body: clear a plate for the label to sit on.
          let plateW = Math.max(label.block !== null ? label.block.width : 0.0, label.iconSize) + 12.0;
          plateW = Math.min(plateW, b.width - 8.0);
          const plateH = Math.min(label.contentHeight + 6.0, b.height - 4.0);
          lines.push(
            `    <rect class="label-plate" x="${pyRepr(cx - plateW / 2.0)}" y="${pyRepr(top - 3.0)}" ` +
              `width="${pyRepr(plateW)}" height="${pyRepr(plateH)}" rx="3" fill="${fill}" />`,
          );
        }
        if (iconName) {
          lines.push(
            `    ${this.shapes.renderIcon(iconName, cx - label.iconSize / 2.0, top, label.iconSize, iconColor())}`,
          );
          top += label.iconSize + (label.block !== null ? ICON_GAP : 0.0);
        }
        if (label.block !== null) {
          lines.push(label.block.toSvg(cx, top, { valign: "top", fill: textColor, fontFamily: family, indent: "    " }));
        }
      }

      lines.push("  </g>");
    }
    return lines;
  }
}

/**
 * Render a solved diagram to SVG, as `Diagram.render_svg` does: the renderer
 * carries the diagram's precision, shadow, scale and font options, and the
 * diagram's font family (or `DIAGRAMS_AS_CODE_FONT`) replaces the theme's.
 */
export function renderDiagramSvg(
  diagram: RenderDiagram,
  options: { scale?: number | null; interactive?: boolean; env?: Env; fontLoader?: FontLoader | null } = {},
): string {
  const env = options.env ?? {};
  let theme = diagram.theme;
  const family = diagram.fontFamily || env[ENV_FONT];
  if (family) theme = new Theme({ ...theme, fontFamily: family });
  const renderer = new SVGRenderer(theme, {
    precision: diagram.precision,
    crisp: diagram.pixelSnap,
    shadow: diagram.shadow ?? null,
    scale: options.scale === undefined || options.scale === null ? (diagram.scale ?? null) : options.scale,
    fontFile: diagram.fontFile ?? null,
    env,
    fontLoader: options.fontLoader ?? null,
  });
  return renderer.render({
    elements: diagram.shapes,
    groups: diagram.groups,
    edges: diagram.edges,
    width: diagram.width,
    height: diagram.height,
    routes: diagram.routes,
    interactive: options.interactive ?? diagram.interactive,
  });
}
