/**
 * Where a node's label goes and how large it is.
 *
 * One place decides this so layout, drawing and the visual audit always agree.
 *
 * The functions take structural views (`ShapeLike`, `GroupLike`, `EdgeLike`)
 * of the element classes, so this module does not depend on `elements.ts`.
 */
import { Rect } from "./geometry.js";
import { pyInt } from "./py/format.js";
import { TextBlock, TextStyle, layout } from "./text/index.js";

/** Python `max(a, b)`: keeps `a` unless `b` is strictly larger. */
function pyMax(a: number, b: number): number {
  return b > a ? b : a;
}
/** Python `min(a, b)`: keeps `a` unless `b` is strictly smaller. */
function pyMin(a: number, b: number): number {
  return b < a ? b : a;
}

/** Font sizes tried, largest first, for a label drawn inside its shape. */
export const INSIDE_SIZES: readonly number[] = [13.0, 12.0, 11.0, 10.0];
/** Font sizes tried for a label drawn below its shape. */
export const BELOW_SIZES: readonly number[] = [12.0, 11.0];
export const INSIDE_WEIGHT = 500;
export const BELOW_WEIGHT = 600;

export const PAD_X = 6.0; // clear space left and right of an inside label
export const PAD_Y = 3.0; // clear space above and below an inside label (and its icon)
export const ICON_GAP = 2.0; // between an icon and the label under it
export const BELOW_GAP = 2.0; // between a shape's bottom edge and a label drawn below it
export const BELOW_MIN_WIDTH = 100.0; // a below-label may be at least this wide before wrapping

export const LINE_HEIGHT = 1.2; // of the font size, for node labels

export const BADGE_FONT_SIZE = 10.0;
export const BADGE_WEIGHT = 600;
export const BADGE_PAD_X = 8.0;

/** A Python `dict` of metadata: a plain object or a `Map`. Keys are read as given, then in camelCase. */
export type MetadataLike = Readonly<Record<string, unknown>> | ReadonlyMap<string, unknown>;

/** The fields of a shape that label placement reads. */
export interface ShapeLike {
  bounds: Rect;
  kind?: string | null;
  label?: string | null;
  labelPosition?: string;
  icon?: string | null;
  metadata?: MetadataLike | null;
  style?: { fontSize?: number | null } | null;
  parent?: GroupLike | null;
}

/** The fields of a group that label placement reads. */
export interface GroupLike {
  label?: string | null;
  bounds: Rect;
  childStyle?: { fontSize?: number | null } | null;
  parent?: GroupLike | null;
}

/** The fields of an edge that badge placement reads. */
export interface EdgeLike {
  label?: string | null;
  metadata?: MetadataLike | null;
  labelOwner?: unknown;
  labelAnchor?: { x: number; y: number } | null;
  labelWrap?: number | null;
  _labelOwner?: unknown;
  _labelAnchor?: { x: number; y: number } | null;
  _labelWrap?: number | null;
}

const camel = (s: string): string => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

/** `metadata.get(key)` with `undefined` for a missing key. */
export function metaGet(meta: MetadataLike | null | undefined, key: string): unknown {
  if (meta === null || meta === undefined) return undefined;
  if (meta instanceof Map) {
    if (meta.has(key)) return meta.get(key);
    return meta.get(camel(key));
  }
  const o = meta as Readonly<Record<string, unknown>>;
  if (Object.prototype.hasOwnProperty.call(o, key)) return o[key];
  const ck = camel(key);
  return Object.prototype.hasOwnProperty.call(o, ck) ? o[ck] : undefined;
}

/** Python truthiness for the values metadata can hold. */
function truthy(v: unknown): boolean {
  if (v === undefined || v === null || v === false || v === 0 || v === "") return false;
  if (typeof v === "number" && Number.isNaN(v)) return true;
  return true;
}

/** A node's label, laid out. */
export class NodeLabel {
  constructor(
    /** "inside" | "bottom" */
    readonly position: string,
    readonly block: TextBlock | null,
    /** 0 when the node has no icon */
    readonly iconSize: number,
    /** False when even the smallest size overflows the shape */
    readonly fits: boolean,
    /** shape size that would make the label fit */
    readonly neededWidth: number,
    readonly neededHeight: number,
  ) {}

  /** Height of icon plus label when stacked inside the shape. */
  get contentHeight(): number {
    const text = this.block ? this.block.height : 0.0;
    const gap = this.iconSize && this.block ? ICON_GAP : 0.0;
    return this.iconSize + gap + text;
  }
}

/** 'inside' or 'bottom' for `shape`. */
export function labelPosition(shape: ShapeLike): string {
  const kind = shapeKind(shape);
  const pos = shape.labelPosition ?? "auto";
  if (pos === "auto") return kind === "icon" ? "bottom" : "inside";
  return pos === "below" || pos === "bottom" ? "bottom" : "inside";
}

/**
 * 'top' when an inside label is set against the top edge, else 'middle'.
 *
 * `labelPosition="top"` suits a box that holds other shapes: the label
 * becomes its heading and the middle stays free.
 */
export function labelValign(shape: ShapeLike): string {
  return (shape.labelPosition ?? "auto") === "top" ? "top" : "middle";
}

/** Kinds whose artwork fills the body; an inside label gets a plain plate behind it. */
export const PLATE_KINDS: ReadonlySet<string> = new Set(["server_rack", "database"]);

/** A shape's kind, lower-cased with '-' replaced by '_'; 'box' when unset. */
export function shapeKind(shape: ShapeLike): string {
  const k = shape.kind ?? "box";
  return (k || "box").toLowerCase().split("-").join("_");
}

/**
 * The part of `shape` an inside label (and its icon) may occupy.
 *
 * It leaves out the artwork of the shape's kind: the rim of a cylinder, the
 * lobes of a cloud, the corners of a diamond. Layout, drawing and the audit
 * all use it, so a label that fits here is clear of the outline.
 */
export function labelArea(shape: ShapeLike): Rect {
  const b = shape.bounds;
  const kind = shapeKind(shape);
  if (kind === "cylinder") {
    const ry = pyMin(12.0, b.height / 4.0);
    return new Rect(b.x, b.y + 2.0 * ry, b.width, pyMax(b.height - 2.5 * ry, 1.0));
  }
  if (kind === "database") {
    const nt = metaGet(shape.metadata, "num_tiers");
    const tiers = pyMax(1, pyInt(nt === undefined ? 3 : Number(nt)));
    const ry = pyMin(12.0, b.height / (tiers * 2.0));
    return new Rect(b.x, b.y + 2.0 * ry, b.width, pyMax(b.height - 2.5 * ry, 1.0));
  }
  if (kind === "cloud") {
    return new Rect(b.x + 0.14 * b.width, b.y + 0.34 * b.height, 0.72 * b.width, 0.5 * b.height);
  }
  if (kind === "diamond") {
    // A rectangle inscribed in a rhombus: its width and height shares sum to one.
    return new Rect(b.x + 0.18 * b.width, b.y + 0.32 * b.height, 0.64 * b.width, 0.36 * b.height);
  }
  return b;
}

function fit(
  text: string,
  maxWidth: number,
  maxHeight: number,
  sizes: readonly number[],
  weight: number,
): [TextBlock, boolean] {
  let block: TextBlock | null = null;
  for (const size of sizes) {
    block = layout(text, new TextStyle({ size, weight, lineHeight: LINE_HEIGHT }), maxWidth);
    if (block.width <= maxWidth + 0.01 && block.height <= maxHeight + 0.01) return [block, true];
  }
  if (block === null) throw new Error("AssertionError");
  return [block, false];
}

/** Icon size in px for an inside label: 0 without an icon, else `metadata['icon_size']` or 16 to 24 scaled to height. */
export function insideIconSize(shape: ShapeLike): number {
  if (!shape.icon) return 0.0;
  const h = shape.bounds.height;
  const v = metaGet(shape.metadata, "icon_size");
  return v === undefined ? pyMin(24.0, pyMax(16.0, h * 0.38)) : Number(v);
}

/**
 * Font sizes to try: just the pinned one, if the shape or a group pins it.
 *
 * `metadata["font_size"]` wins, then the shape's `style`, then the
 * `childStyle` of the nearest enclosing group that sets one.
 */
function sizes(shape: ShapeLike, dflt: readonly number[]): readonly number[] {
  let pinned: unknown = metaGet(shape.metadata, "font_size");
  if (!truthy(pinned)) pinned = shape.style?.fontSize ?? null;
  let parent: GroupLike | null | undefined = shape.parent ?? null;
  let seen = 0;
  while (!truthy(pinned) && parent !== null && parent !== undefined && seen < 64) {
    pinned = parent.childStyle?.fontSize ?? null;
    parent = parent.parent ?? null;
    seen += 1;
  }
  return truthy(pinned) ? [Number(pinned)] : dflt;
}

/** Lay out the label of `shape` for its current size. */
export function nodeLabel(shape: ShapeLike): NodeLabel {
  const b = shape.bounds;
  const text = shape.label || "";
  const position = labelPosition(shape);
  if (position === "bottom") {
    if (!text) return new NodeLabel(position, null, 0.0, true, b.width, b.height);
    const [block] = fit(text, pyMax(b.width, BELOW_MIN_WIDTH), Infinity, sizes(shape, BELOW_SIZES), BELOW_WEIGHT);
    return new NodeLabel(position, block, 0.0, true, b.width, b.height);
  }

  const icon = insideIconSize(shape);
  if (!text) return new NodeLabel(position, null, icon, true, b.width, b.height);
  const chrome = icon + (icon ? ICON_GAP : 0.0);
  const area = labelArea(shape);
  const maxW = pyMax(area.width - 2 * PAD_X, 1.0);
  const maxH = pyMax(area.height - 2 * PAD_Y - chrome, 1.0);
  const [block, fits] = fit(text, maxW, maxH, sizes(shape, INSIDE_SIZES), INSIDE_WEIGHT);
  // The artwork takes the same share of a larger shape, so scale the need up.
  const shareW = b.width > 0 ? area.width / b.width : 1.0;
  const shareH = b.height > 0 ? area.height / b.height : 1.0;
  return new NodeLabel(
    position,
    block,
    icon,
    fits,
    pyMax(b.width, (block.width + 2 * PAD_X) / pyMax(shareW, 0.1)),
    pyMax(b.height, (block.height + chrome + 2 * PAD_Y) / pyMax(shareH, 0.1)),
  );
}

/** (width, height) a label drawn below `shape` occupies, gap included. */
export function belowLabelExtent(shape: ShapeLike): [number, number] {
  const nl = nodeLabel(shape);
  if (nl.position !== "bottom" || nl.block === null) return [0.0, 0.0];
  return [nl.block.width, BELOW_GAP + nl.block.height];
}

export const GROUP_TITLE_SIZE = 14.0;
export const GROUP_TITLE_BASELINE = 24.0; // below the group's top edge
export const GROUP_TITLE_INSET = 16.0; // from the group's left edge

/** The text of a group's title. */
export function groupTitleBlock(label: string): TextBlock {
  return layout(label, new TextStyle({ size: GROUP_TITLE_SIZE, bold: true }));
}

/** The box a group's title is drawn in, or `null` if it has no title. */
export function groupTitleRect(group: GroupLike, inset: number = GROUP_TITLE_INSET): Rect | null {
  const label = group.label;
  if (!label) return null;
  const block = groupTitleBlock(label);
  const b = group.bounds;
  const top = b.y + GROUP_TITLE_BASELINE - block.baselines(0.0)[0]!;
  return new Rect(b.x + inset, top, block.width, block.height);
}

/** The text of an edge label badge, wrapped at `maxWidth` if given. */
export function badgeBlock(label: string, fontSize: number = BADGE_FONT_SIZE, maxWidth: number | null = null): TextBlock {
  return layout(label, new TextStyle({ size: fontSize, weight: BADGE_WEIGHT }), maxWidth);
}

/** (width, height) of an edge label badge. */
export function badgeSize(
  label: string,
  fontSize: number = BADGE_FONT_SIZE,
  height = 18.0,
  paddingX: number = BADGE_PAD_X,
  maxWidth: number | null = null,
): [number, number] {
  const block = badgeBlock(label, fontSize, maxWidth);
  return [pyMax(block.width + 2.0 * paddingX, 24.0), pyMax(height, block.height + 4.0)];
}

/** Anything with a `labelAnchor()` method returning `[x, y]` (a `RoutedPath`). */
export interface LabelAnchored {
  labelAnchor(): [number, number];
}

/**
 * The box of an edge's label badge, or `null` if the edge draws none.
 *
 * An edge draws no badge when it has no label, or when the layout let it share
 * the badge of another edge carrying the same label along a common trunk
 * (`edge.labelOwner`). Otherwise the badge is centred on the anchor the
 * layout chose (`edge.labelAnchor`), or on the path's own midpoint when no
 * layout ran, and its text is wrapped at `edge.labelWrap` if that is set.
 * The private spellings `_labelOwner`, `_labelAnchor` and `_labelWrap` are read too.
 */
export function edgeBadgeRect(edge: EdgeLike, path: LabelAnchored): Rect | null {
  const owner = edge.labelOwner ?? edge._labelOwner ?? null;
  if (!edge.label || owner !== null) return null;
  const meta = edge.metadata ?? null;
  const fs = metaGet(meta, "font_size");
  const bh = metaGet(meta, "badge_height");
  const [w, h] = badgeSize(
    edge.label,
    fs === undefined ? BADGE_FONT_SIZE : Number(fs),
    bh === undefined ? 18.0 : Number(bh),
    BADGE_PAD_X,
    edge.labelWrap ?? edge._labelWrap ?? null,
  );
  const anchor = edge.labelAnchor ?? edge._labelAnchor ?? null;
  const [x, y] = anchor !== null ? [anchor.x, anchor.y] : path.labelAnchor();
  return new Rect(x - w / 2.0, y - h / 2.0, w, h);
}
