/**
 * Technical-drawing primitives: free text, captions, brackets, polygons, paths,
 * projected solids and layer bands.
 *
 * Each one is a `Shape` that describes its own artwork as drawing items, so it
 * can be positioned, nested, grouped and connected like any other shape.
 *
 * Constructors take the Python positional parameters that people write
 * positionally (`id`, then the text, points, path or solid and an optional
 * label) and one trailing options object for every keyword argument, with
 * camelCase keys. Keys a primitive does not know go to `Shape` and, failing
 * that, into `metadata` in order, as in Python.
 */
import * as drawing from "./drawing.js";
import { PathItem, TextItem } from "./drawing.js";
import type { DrawItem } from "./drawing.js";
import { Element, Shape, SpanConstraint } from "./elements.js";
import type { ShapeOptions } from "./elements.js";
import { TypeError_, ValueError } from "./errors.js";
import { Point, Rect, pyStrRepr, toPx } from "./geometry.js";
import { Group } from "./groups.js";
import { pySum } from "./py/format.js";
import * as solids from "./solids.js";
import { pyMax, pyMin } from "./solids_mesh.js";
import { Style } from "./style.js";
import type { Theme } from "./theme.js";
import { TextStyle, layout } from "./text/index.js";
import type { TextBlock } from "./text/index.js";

export type PointLike = Point | readonly number[];
type Opts = Record<string, unknown>;

/** `[own, rest]`: the entries of `options` named in `keys`, and the others in order. */
function split(options: Opts, keys: readonly string[]): [Opts, Opts] {
  const own: Opts = {};
  const rest: Opts = {};
  for (const [k, v] of Object.entries(options)) {
    if (v === undefined) continue;
    if (keys.includes(k)) own[k] = v;
    else rest[k] = v;
  }
  return [own, rest];
}

/** A shape that draws itself. Not listed in the bill of materials. */
export class Primitive extends Shape {
  static override annotation = true;

  /**
   * @param id Unique id.
   * @param label Text of the primitive.
   * @param width Width (default 0); may also be an option.
   * @param height Height (default 0); may also be an option.
   * @param options {@link ShapeOptions}; `kind` defaults to `"primitive"`, `fitLabel` to `false`.
   */
  constructor(id: string, label = "", width?: number | string | null, height?: number | string | null, options: ShapeOptions = {}) {
    const o: ShapeOptions = { ...options };
    const w = width ?? (o.width as number | string | undefined) ?? 0.0;
    const h = height ?? (o.height as number | string | undefined) ?? 0.0;
    delete o.width;
    delete o.height;
    if (o.fitLabel === undefined) o.fitLabel = false;
    if (o.kind === undefined) o.kind = "primitive";
    super(id, label, w, h, o);
  }

  /** Set the size and keep the top-left corner. */
  protected resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.bounds = new Rect(this.bounds.x, this.bounds.y, this.width, this.height);
  }

  protected fontFor(theme: Theme, role: string): string {
    return role === "serif" ? theme.serifFamily : theme.fontFamily;
  }

  /** Return the draw items for this primitive under `style` and `theme`; subclasses must implement it. */
  override draw(_style: Style, _theme: Theme): DrawItem[] {
    throw new Error("NotImplementedError");
  }
}

/** Options of {@link Text}; other keys are {@link ShapeOptions} or metadata. */
export interface TextOptions extends ShapeOptions {
  size?: number | string;
  bold?: boolean;
  italic?: boolean;
  /** `"sans"` or `"serif"`. */
  font?: string;
  /** `"left"`, `"center"` or `"right"`. */
  align?: string;
  maxWidth?: number | string | null;
  color?: string | null;
  smallCaps?: boolean;
  lineHeight?: number;
  /** Clear space kept around the text, so a line to it stops short of the letters. */
  padding?: number | string;
}

const TEXT_KEYS = ["size", "bold", "italic", "font", "align", "maxWidth", "color", "smallCaps", "lineHeight", "padding"];

/**
 * Text with no box around it; its size is the size of the text.
 *
 * The text takes the label markup: `**bold**`, `*italic*`, `$math$` and
 * `\n`. `maxWidth` wraps it. `font` is `"sans"` or `"serif"`.
 */
export class Text extends Primitive {
  size: number;
  bold: boolean;
  italic: boolean;
  smallCaps: boolean;
  font: string;
  align: string;
  color: string | null;
  maxWidth: number | null;
  lineHeight: number;
  /** Clear space kept around the text, so a line to it stops short of the letters. */
  padding: number;

  constructor(id: string, text: string, options: TextOptions = {}) {
    const [own, rest] = split(options, TEXT_KEYS);
    const align = (own["align"] as string | undefined) ?? "left";
    const font = (own["font"] as string | undefined) ?? "sans";
    if (!["left", "center", "right"].includes(align)) {
      throw new ValueError(`align must be left, center or right, got ${pyStrRepr(align)}`);
    }
    if (!["sans", "serif"].includes(font)) {
      throw new ValueError(`font must be 'sans' or 'serif', got ${pyStrRepr(font)}`);
    }
    if (rest["kind"] === undefined) rest["kind"] = "text";
    super(id, text, null, null, rest as ShapeOptions);
    this.size = toPx((own["size"] as number | string | undefined) ?? 13.0);
    this.bold = Boolean(own["bold"] ?? false);
    this.italic = Boolean(own["italic"] ?? false);
    this.smallCaps = Boolean(own["smallCaps"] ?? false);
    this.font = font;
    this.align = align;
    this.color = (own["color"] as string | null | undefined) ?? null;
    const mw = own["maxWidth"] as number | string | null | undefined;
    this.maxWidth = mw === null || mw === undefined ? null : toPx(mw);
    this.lineHeight = Number(own["lineHeight"] ?? 1.25);
    this.padding = toPx((own["padding"] as number | string | undefined) ?? 0.0);
    this.prepare();
  }

  /** The laid-out text block (label markup applied, wrapped at `maxWidth`). */
  get block(): TextBlock {
    const style = new TextStyle({
      size: this.size,
      bold: this.bold,
      italic: this.italic,
      lineHeight: this.lineHeight,
      smallCaps: this.smallCaps,
    });
    return layout(this.label || "", style, this.maxWidth);
  }

  /** Size the element to its text block plus `padding` on each side. */
  override prepare(): void {
    const block = this.block;
    this.resize(block.width + 2.0 * this.padding, block.height + 2.0 * this.padding);
  }

  /** Draw the label aligned left, centre or right inside the padded bounds; nothing if empty. */
  override draw(style: Style, theme: Theme): DrawItem[] {
    if (!this.label) return [];
    const b = this.bounds;
    const pad = this.padding;
    const table: Record<string, [number, string]> = {
      left: [b.x + pad, "start"],
      center: [b.center.x, "middle"],
      right: [b.right - pad, "end"],
    };
    const [x, anchor] = table[this.align]!;
    return [
      new TextItem(this.block, x, b.y + pad, {
        anchor,
        valign: "top",
        fill: this.color || style.textColor || theme.text,
        fontFamily: this.fontFor(theme, this.font),
        // The bundled metrics describe the sans face; pin serif runs to them.
        precise: this.font === "serif",
      }),
    ];
  }
}

/** Options of {@link Caption}. */
export interface CaptionOptions extends TextOptions {
  /** Space between the drawing and the caption. */
  gap?: number | string;
}

/** A figure caption. Unless positioned, it is centred under the whole drawing. */
export class Caption extends Text {
  static override obstacle = false;
  /** Space between the drawing and the caption. */
  gap: number;

  constructor(id: string, text: string, options: CaptionOptions = {}) {
    const [own, rest] = split(options, ["gap"]);
    const o: TextOptions = { ...rest };
    if (o.font === undefined) o.font = "serif";
    if (o.size === undefined) o.size = 15.0;
    if (o.align === undefined) o.align = "center";
    if (o.kind === undefined) o.kind = "caption";
    super(id, text, o);
    this.gap = toPx((own["gap"] as number | string | undefined) ?? 28.0);
    // True when the caption has no constraints and so is placed by the diagram.
    Object.defineProperty(this, "floating", { get: () => this.constraints.length === 0, set: () => {}, configurable: true });
  }
}

/** Options of {@link Bracket}. */
export interface BracketOptions extends ShapeOptions {
  length?: number | string;
  /** `"left"`, `"right"`, `"top"` or `"bottom"`. */
  side?: string;
  /** `"curly"`, `"square"` or `"round"`. */
  shape?: string;
  depth?: number | string;
  fontSize?: number | string;
}

const BRACKET_KEYS = ["length", "side", "shape", "depth", "fontSize"];

/**
 * A brace, square bracket or parenthesis along one side of what it groups.
 *
 * `side` is where the bracket sits relative to its content, so
 * `new Bracket(..., { side: "right" })` opens to the left. `spanning(a, b)` sizes
 * and places it against two elements; `length` sizes it by hand.
 */
export class Bracket extends Primitive {
  static readonly SHAPES = ["curly", "square", "round"] as const;
  static readonly LABEL_GAP = 6.0;

  side: string;
  shape: string;
  depth: number;
  fontSize: number;
  length: number;

  constructor(id: string, label = "", options: BracketOptions = {}) {
    const [own, rest] = split(options, BRACKET_KEYS);
    const side = (own["side"] as string | undefined) ?? "right";
    const shape = (own["shape"] as string | undefined) ?? "curly";
    if (!["left", "right", "top", "bottom"].includes(side)) {
      throw new ValueError(`side must be left, right, top or bottom, got ${pyStrRepr(side)}`);
    }
    if (!(Bracket.SHAPES as readonly string[]).includes(shape)) {
      throw new ValueError(
        `shape must be one of (${Bracket.SHAPES.map(pyStrRepr).join(", ")}), got ${pyStrRepr(shape)}`,
      );
    }
    if (rest["kind"] === undefined) rest["kind"] = "bracket";
    super(id, label, null, null, rest as ShapeOptions);
    this.side = side;
    this.shape = shape;
    this.depth = toPx((own["depth"] as number | string | undefined) ?? 10.0);
    this.fontSize = toPx((own["fontSize"] as number | string | undefined) ?? 12.0);
    this.length = toPx((own["length"] as number | string | undefined) ?? 80.0);
    this.prepare();
  }

  private get labelBlock(): TextBlock | null {
    return this.label ? layout(this.label, new TextStyle({ size: this.fontSize })) : null;
  }

  /** Set the length in px that the bracket spans and recompute its size. */
  setLength(length: number): void {
    this.length = length;
    this.prepare();
  }

  /** Size the element to the bracket depth and length plus its label. */
  override prepare(): void {
    const block = this.labelBlock;
    const extraW = block ? block.width + Bracket.LABEL_GAP : 0.0;
    const extraH = block ? block.height + Bracket.LABEL_GAP : 0.0;
    if (this.side === "left" || this.side === "right") {
      this.resize(this.depth + extraW, pyMax(this.length, block ? block.height : 0.0));
    } else {
      this.resize(pyMax(this.length, block ? block.width : 0.0), this.depth + extraH);
    }
  }

  /** Run the bracket along `first` .. `last` on this bracket's side. */
  spanning(first: Element, last: Element | null = null, gap = 8.0): this {
    this.constraints.push(new SpanConstraint({ target: first, other: last, side: this.side, gap: toPx(gap) }));
    return this;
  }

  /** The bracket with its open ends at v=0 and its back at v=depth, along u. */
  private outline(): drawing.Command[] {
    const d = this.depth;
    const n = this.length;
    if (this.shape === "square") {
      return drawing.polyline([
        [0, 0],
        [0, d],
        [n, d],
        [n, 0],
      ]);
    }
    if (this.shape === "round") {
      return [
        ["M", 0.0, 0.0],
        ["C", n * 0.2, d * 1.33, n * 0.8, d * 1.33, n, 0.0],
      ];
    }
    const h = d / 2.0;
    const q = pyMin(h * 1.6, n / 4.0);
    const m = n / 2.0;
    return [
      ["M", 0.0, 0.0],
      ["C", 0.0, h, 0.0, h, q, h],
      ["L", m - q, h],
      ["C", m, h, m, h, m, d],
      ["C", m, h, m, h, m + q, h],
      ["L", n - q, h],
      ["C", n, h, n, h, n, 0.0],
    ];
  }

  /** Draw the bracket and its label on the configured side. */
  override draw(style: Style, theme: Theme): DrawItem[] {
    const b = this.bounds;
    const block = this.labelBlock;

    const place = (u: number, v: number): [number, number] => {
      if (this.side === "right") return [b.x + v, b.y + (b.height - this.length) / 2.0 + u];
      if (this.side === "left") return [b.right - v, b.y + (b.height - this.length) / 2.0 + u];
      if (this.side === "bottom") return [b.x + (b.width - this.length) / 2.0 + u, b.y + v];
      return [b.x + (b.width - this.length) / 2.0 + u, b.bottom - v];
    };

    const commands = this.outline().map((c) => {
      const out: number[] = [];
      for (let i = 1; i < c.length; i += 2) out.push(...place(c[i] as number, c[i + 1] as number));
      return [c[0], ...out] as drawing.Command;
    });
    const stroke = style.stroke && style.stroke !== "none" ? style.stroke : theme.text;
    const items: DrawItem[] = [
      new PathItem(commands, {
        stroke,
        strokeWidth: style.strokeWidth || 1.0,
        dash: style.dash || "",
        linejoin: "round",
      }),
    ];
    if (block !== null) {
      const color = style.textColor || theme.text;
      const family = theme.fontFamily;
      if (this.side === "right") {
        items.push(new TextItem(block, b.right, b.center.y, { anchor: "end", valign: "middle", fill: color, fontFamily: family }));
      } else if (this.side === "left") {
        items.push(new TextItem(block, b.x, b.center.y, { anchor: "start", valign: "middle", fill: color, fontFamily: family }));
      } else if (this.side === "bottom") {
        items.push(new TextItem(block, b.center.x, b.bottom, { anchor: "middle", valign: "bottom", fill: color, fontFamily: family }));
      } else {
        items.push(new TextItem(block, b.center.x, b.y, { anchor: "middle", valign: "top", fill: color, fontFamily: family }));
      }
    }
    return items;
  }
}

/** Options of {@link Path}. */
export interface PathOptions extends ShapeOptions {
  fontSize?: number | string;
}

/**
 * A free path given as SVG path data, in its own coordinates.
 *
 * Until positioned it is drawn where its coordinates say; `at()` and the
 * relative placements move its bounding box. The label, if any, is centred
 * on that box.
 */
export class Path extends Primitive {
  static readonly FILLED: boolean = true;
  static override selfPlaced = true;

  /** The outline with its bounding box at the origin. */
  commands: drawing.Command[];
  fontSize: number;

  /**
   * @param id Unique id.
   * @param d SVG path data, or a list of path commands.
   * @param label Optional label, centred on the path's box.
   * @param options {@link PathOptions}.
   */
  constructor(id: string, d: string | readonly drawing.Command[], label = "", options: PathOptions = {}) {
    const [own, rest] = split(options, ["fontSize"]);
    if (rest["kind"] === undefined) rest["kind"] = "path";
    super(id, label, null, null, rest as ShapeOptions);
    const commands = typeof d === "string" ? drawing.parsePath(d) : [...d];
    if (commands.length === 0) throw new ValueError("a path needs at least one command");
    const box = drawing.commandsBbox(commands);
    this.commands = drawing.translate(commands, -box.x, -box.y);
    this.fontSize = toPx((own["fontSize"] as number | string | undefined) ?? 12.0);
    this.resize(box.width, box.height);
    this.bounds = new Rect(box.x, box.y, box.width, box.height);
  }

  /** Draw the path commands translated to the element's bounds, with fill only for filled kinds. */
  override draw(style: Style, theme: Theme): DrawItem[] {
    const b = this.bounds;
    const filled = (this.constructor as typeof Path).FILLED;
    const fill = filled && style.fill !== null && style.fill !== "none" && style.fill !== "transparent" ? style.fill : null;
    const items: DrawItem[] = [
      new PathItem(drawing.translate(this.commands, b.x, b.y), {
        fill,
        stroke: style.stroke === null || style.stroke === "none" ? null : style.stroke,
        strokeWidth: style.strokeWidth !== null ? style.strokeWidth : 1.0,
        dash: style.dash || "",
        fillOpacity: style.fillOpacity,
        linejoin: "round",
      }),
    ];
    if (this.label) {
      const block = layout(this.label, new TextStyle({ size: this.fontSize }));
      items.push(
        new TextItem(block, b.center.x, b.center.y, { fill: style.textColor || theme.text, fontFamily: theme.fontFamily }),
      );
    }
    return items;
  }
}

/** A closed outline through `points`, filled. */
export class Polygon extends Path {
  constructor(id: string, points: readonly PointLike[], label = "", options: PathOptions = {}) {
    if (points.length < 3) throw new ValueError("a polygon needs at least three points");
    const o = { ...options };
    if (o.kind === undefined) o.kind = "polygon";
    super(id, drawing.polyline(points, true), label, o);
  }
}

/** An open line through `points`; never filled. */
export class Polyline extends Path {
  static override readonly FILLED: boolean = false;

  constructor(id: string, points: readonly PointLike[], label = "", options: PathOptions = {}) {
    if (points.length < 2) throw new ValueError("a polyline needs at least two points");
    const o = { ...options };
    if (o.kind === undefined) o.kind = "polyline";
    super(id, drawing.polyline(points), label, o);
  }
}

/** Options of {@link SolidShape}. */
export interface SolidShapeOptions extends ShapeOptions {
  projection?: solids.Projection | null;
  /** Pixels per model unit. */
  scale?: number;
  /** `"dashed"`, `"none"` or `"solid"`. */
  hidden?: string;
  faceOpacity?: number;
  /** A `[point, normal]` plane: its section through the solid is outlined. */
  cut?: readonly [solids.Vec3, solids.Vec3] | null;
  cutSize?: number | null;
  cutFill?: string;
  /** Face indices to fill with `capFill` and hatch. */
  caps?: Iterable<number>;
  capFill?: string | null;
  /** Hatch angle in degrees, or `null` for no hatching (default 45). */
  capHatch?: number | null;
  capGap?: number;
  fontSize?: number | string;
}

const SOLID_KEYS = [
  "projection", "scale", "hidden", "faceOpacity", "cut", "cutSize", "cutFill", "caps", "capFill", "capHatch",
  "capGap", "fontSize",
];

type Section = Point[];

/**
 * A solid in parallel projection, hidden edges dashed.
 *
 * `scale` is pixels per model unit. `cut` is an optional `[point,
 * normal]` plane: its section through the solid is outlined and a patch of
 * the plane is drawn through it. The label is set underneath.
 *
 * `solid` may be a `Cut` (from `Solid.clip` or `Solid.cutaway`), or
 * pass `caps` face indices: those faces are filled with `capFill` and,
 * unless `capHatch` is `null`, lined at that angle every `capGap` px.
 */
export class SolidShape extends Primitive {
  static readonly LABEL_GAP = 6.0;

  solid: solids.Solid;
  caps: Set<number>;
  capFill: string | null;
  capHatch: number | null;
  capGap: number;
  projection: solids.Projection;
  scale: number;
  hidden: string;
  faceOpacity: number;
  cut: readonly [solids.Vec3, solids.Vec3] | null;
  cutSize: number | null;
  cutFill: string;
  fontSize: number;

  constructor(id: string, solid: solids.Solid | solids.Cut, label = "", options: SolidShapeOptions = {}) {
    const [own, rest] = split(options, SOLID_KEYS);
    const hidden = (own["hidden"] as string | undefined) ?? "dashed";
    if (!["dashed", "none", "solid"].includes(hidden)) {
      throw new ValueError(`hidden must be dashed, none or solid, got ${pyStrRepr(hidden)}`);
    }
    if (rest["kind"] === undefined) rest["kind"] = "solid";
    super(id, label, null, null, rest as ShapeOptions);
    let caps: number[] = [...((own["caps"] as Iterable<number> | undefined) ?? [])];
    let sol: solids.Solid;
    if (solid instanceof solids.Cut) {
      if (caps.length === 0) caps = [...solid.caps];
      sol = solid.solid;
    } else {
      sol = solid;
    }
    this.solid = sol;
    this.hidden = hidden;
    this.caps = new Set(caps.map((c) => Math.trunc(Number(c))));
    this.capFill = (own["capFill"] as string | null | undefined) ?? null;
    this.capHatch = "capHatch" in own ? (own["capHatch"] as number | null) : 45.0;
    this.capGap = Number(own["capGap"] ?? 5.0);
    this.projection = (own["projection"] as solids.Projection | null | undefined) || solids.oblique();
    this.scale = Number(own["scale"] ?? 1.0);
    this.faceOpacity = Number(own["faceOpacity"] ?? 1.0);
    this.cut = (own["cut"] as readonly [solids.Vec3, solids.Vec3] | null | undefined) ?? null;
    this.cutSize = (own["cutSize"] as number | null | undefined) ?? null;
    this.cutFill = (own["cutFill"] as string | undefined) ?? "#888888";
    this.fontSize = toPx((own["fontSize"] as number | string | undefined) ?? 12.0);
    this.prepare();
  }

  private geometry(): [solids.ProjectedFace[], solids.ProjectedEdge[], Point[], Section[]] {
    const [faces, edges] = this.solid.project(this.projection, this.scale);
    let plane: Point[] = [];
    let sections: Section[] = [];
    if (this.cut !== null) {
      const [point, normal] = this.cut;
      if (this.solid.convex) {
        const one = solids.sectionPoints(this.solid, point, normal, this.projection, this.scale);
        sections = one.length ? [one] : [];
      } else {
        sections = this.solid
          .sections(point, normal)
          .map((piece) => piece.map((p) => this.projection.point(p).mul(this.scale)));
      }
      if (this.cutSize) {
        plane = solids.planePoints(point, normal, this.cutSize, this.projection, this.scale);
      }
    }
    return [faces, edges, plane, sections];
  }

  private extent(): Rect {
    const [faces, , plane] = this.geometry();
    const pts = [...faces.flatMap((f) => [...f.points]), ...plane];
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return new Rect(pyMin(...xs), pyMin(...ys), pyMax(...xs) - pyMin(...xs), pyMax(...ys) - pyMin(...ys));
  }

  /** Size the element to the projected solid's extent. */
  override prepare(): void {
    const box = this.extent();
    this.resize(box.width, box.height);
  }

  /** Where the model point is drawn on the canvas, for a leader or a label. */
  locate(point: solids.Vec3): Point {
    const box = this.extent();
    const p = this.projection.point(point).mul(this.scale);
    return new Point(p.x + this.bounds.x - box.x, p.y + this.bounds.y - box.y);
  }

  /** Draw the projected faces, edges and any section, offset to the element's bounds. */
  override draw(style: Style, theme: Theme): DrawItem[] {
    const [faces, edges, plane, sections] = this.geometry();
    const box = this.extent();
    const dx = this.bounds.x - box.x;
    const dy = this.bounds.y - box.y;

    const moved = (points: readonly Point[], closed = true): drawing.Command[] =>
      drawing.polyline(points.map((p) => [p.x + dx, p.y + dy] as const), closed);

    const stroke = style.stroke || theme.nodeStroke;
    const width = style.strokeWidth !== null ? style.strokeWidth : 1.0;
    const fill = style.fill === null || style.fill === "none" || style.fill === "transparent" ? null : style.fill;
    const opacity = style.fillOpacity !== null ? style.fillOpacity : this.faceOpacity;
    const items: DrawItem[] = [];
    // Seen faces only when opaque; every face when you can see through them.
    for (const f of faces) {
      if (!(f.front || opacity < 1.0)) continue;
      const capped = this.caps.has(f.index);
      const faceFill = capped ? this.capFill || fill : fill;
      if (faceFill) items.push(new PathItem(moved(f.points), { fill: faceFill, fillOpacity: opacity }));
      if (capped && f.front && this.capHatch !== null) {
        const outline = f.points.map((p) => [p.x + dx, p.y + dy] as [number, number]);
        for (const [a, b] of drawing.hatchSegments(outline, this.capHatch, this.capGap)) {
          items.push(new PathItem(drawing.polyline([a, b]), { stroke, strokeWidth: width * 0.5, linecap: "round" }));
        }
      }
    }
    if (this.hidden !== "none") {
      for (const e of edges) {
        if (!e.visible) {
          items.push(
            new PathItem(moved([e.a, e.b], false), {
              stroke,
              strokeWidth: width * 0.75,
              dash: this.hidden === "dashed" ? "4,3" : "",
              linecap: "round",
            }),
          );
        }
      }
    }
    if (plane.length) {
      items.push(
        new PathItem(moved(plane), { fill: this.cutFill, fillOpacity: 0.25, stroke, strokeWidth: width * 0.75, linejoin: "round" }),
      );
    }
    for (const section of sections) {
      items.push(
        new PathItem(moved(section), {
          fill: this.cutFill,
          fillOpacity: 0.35,
          stroke,
          strokeWidth: width * 0.75,
          dash: "2,2",
          linejoin: "round",
        }),
      );
    }
    for (const e of edges) {
      if (e.visible) items.push(new PathItem(moved([e.a, e.b], false), { stroke, strokeWidth: width, linecap: "round" }));
    }
    if (this.label) {
      const block = layout(this.label, new TextStyle({ size: this.fontSize }));
      items.push(
        new TextItem(block, this.bounds.center.x, this.bounds.bottom + SolidShape.LABEL_GAP, {
          valign: "top",
          fill: style.textColor || theme.text,
          fontFamily: theme.fontFamily,
        }),
      );
    }
    return items;
  }
}

/** Options of {@link Band}. */
export interface BandOptions {
  notes?: string | readonly string[] | null;
  noteWidth?: number | string;
  /** `"left"` or `"right"`. */
  noteSide?: string;
  minWidth?: number | string;
  minHeight?: number | string;
  padding?: number;
  headerHeight?: number;
  metadata?: Record<string, unknown> | ReadonlyMap<string, unknown> | null;
  style?: Style | null;
  childStyle?: Style | null;
}

const BAND_KEYS = [
  "notes", "noteWidth", "noteSide", "minWidth", "minHeight", "padding", "headerHeight", "metadata", "style", "childStyle",
];

/**
 * A layer of a figure: a dashed frame with a bold title and optional side notes.
 *
 * Notes are set in a column of `noteWidth` down one side, outside the
 * content area. `minWidth`/`minHeight` let a stack of bands share a size.
 */
export class Band extends Group {
  static readonly NOTE_SIZE = 11.0;
  static readonly NOTE_GAP = 8.0;

  notes: string[];
  noteWidth: number;
  noteSide: string;
  minWidth: number;
  minHeight: number;

  constructor(id: string, label: string, options: BandOptions = {}) {
    for (const k of Object.keys(options)) {
      if (!BAND_KEYS.includes(k)) {
        throw new TypeError_(`Band.__init__() got an unexpected keyword argument ${pyStrRepr(k)}`);
      }
    }
    const noteSide = options.noteSide ?? "right";
    if (!["left", "right"].includes(noteSide)) {
      throw new ValueError(`note_side must be 'left' or 'right', got ${pyStrRepr(noteSide)}`);
    }
    const base = new Style({ fill: "none", radius: 0.0, dash: "6,4", strokeWidth: 1.0 });
    super(id, label, options.padding ?? 20.0, options.headerHeight ?? 34.0, {
      metadata: options.metadata ?? null,
      style: base.merged(options.style ?? null),
      childStyle: options.childStyle ?? null,
    });
    const notes = options.notes;
    this.notes = typeof notes === "string" ? [notes] : [...(notes ?? [])];
    this.noteWidth = toPx(options.noteWidth ?? 150.0);
    this.noteSide = noteSide;
    this.minWidth = toPx(options.minWidth ?? 0.0);
    this.minHeight = toPx(options.minHeight ?? 0.0);
  }

  /** Add a side note. */
  note(text: string): this {
    this.notes.push(text);
    return this;
  }

  private get noteColumn(): number {
    return this.notes.length ? this.noteWidth + this.padding : 0.0;
  }

  /** Laid-out italic note text blocks, wrapped at `noteWidth`. */
  noteBlocks(): TextBlock[] {
    const style = new TextStyle({ size: Band.NOTE_SIZE, italic: true });
    return this.notes.map((n) => layout(n, style, this.noteWidth));
  }

  /** Bounds of an auto-sized band: its children plus the note column, honouring minimum width and height. */
  override calculateBounds(): Rect {
    if (!this.isAutoSized || this.children.length === 0) return this.bounds;
    const b = super.calculateBounds();
    const column = this.noteColumn;
    const notesH = pySum(this.noteBlocks().map((k) => k.height)) + Band.NOTE_GAP * pyMax(this.notes.length - 1, 0);
    const width = pyMax(b.width + column, this.minWidth);
    const height = pyMax(
      b.height,
      this.minHeight,
      this.notes.length ? notesH + this.headerHeight + this.padding : 0.0,
    );
    const x = this.noteSide === "left" ? b.x - column : b.x;
    this.bounds = new Rect(x, b.y, width, height);
    this.width = width;
    this.height = height;
    return this.bounds;
  }

  /** The side notes, stacked and centred down their column. */
  noteItems(theme: Theme): DrawItem[] {
    const blocks = this.noteBlocks();
    if (blocks.length === 0) return [];
    const b = this.bounds;
    const total = pySum(blocks.map((k) => k.height)) + Band.NOTE_GAP * (blocks.length - 1);
    const top = b.y + this.headerHeight;
    let y = top + pyMax((b.bottom - this.padding - top - total) / 2.0, 0.0);
    const x = this.noteSide === "left" ? b.x + this.padding : b.right - this.padding - this.noteWidth;
    const items: DrawItem[] = [];
    for (const block of blocks) {
      items.push(new TextItem(block, x, y, { anchor: "start", valign: "top", fill: theme.subtext, fontFamily: theme.fontFamily }));
      y += block.height + Band.NOTE_GAP;
    }
    return items;
  }
}
