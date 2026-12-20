/**
 * Hierarchical container element with auto-bounding and flow placement.
 *
 * `Group(id, label, padding, header_height, ...)` becomes
 * `new Group(id, label, padding?, headerHeight?, options?)`, where `options`
 * (`metadata`, `style`, `childStyle`, and also `padding` / `headerHeight`) is the
 * trailing keyword object. Unlike {@link Shape}, a Group has no free-form
 * keyword arguments: an unknown option throws `TypeError`, as in Python.
 */
import { Anchor, Rect, pyStrRepr } from "./geometry.js";
import { TypeError_, ValueError } from "./errors.js";
import {
  AbsoluteConstraint,
  AlignConstraint,
  Element,
  RelativeConstraint,
  anchorFrom,
} from "./elements.js";
import type { AlignOptions, MetadataInput, PlaceOptions } from "./elements.js";
import type { Style } from "./style.js";

/** A group flow layout engine: replaces the group's auto-layout constraints on `apply`. */
export interface GroupLayoutEngine {
  apply(group: Group): void;
  /** Mode name stored in `group.layoutMode` (`"custom"` when absent). */
  mode?: string;
}

/**
 * A registered engine class: constructed with the keyword options as one
 * object (`{ margin, align }` for flows, `{ columns, marginX, marginY }` for grid).
 */
export type GroupLayoutEngineClass = new (options: Record<string, unknown>) => GroupLayoutEngine;

const LAYOUT_ENGINES: Map<string, GroupLayoutEngineClass> = new Map();

/** Register a layout engine class by mode name. */
export function registerGroupLayout(name: string, engineCls: GroupLayoutEngineClass): void {
  LAYOUT_ENGINES.set(name, engineCls);
}

/**
 * Retrieve and instantiate a registered layout engine. Python imports
 * `layout.flow` lazily when the name is unknown; TypeScript cannot import
 * synchronously, so the layout flow module must have been imported (it
 * registers `vertical_flow`, `vertical`, `horizontal_flow`, `horizontal`, `grid`).
 */
export function getGroupLayoutEngine(name: string, options: Record<string, unknown> = {}): GroupLayoutEngine {
  const EngineCls = LAYOUT_ENGINES.get(name);
  if (EngineCls === undefined) {
    throw new ValueError(`Unknown group layout mode: ${pyStrRepr(name)}`);
  }
  return new EngineCls(options);
}

/** Options of {@link Group}. */
export interface GroupOptions {
  padding?: number;
  headerHeight?: number;
  metadata?: MetadataInput | null;
  style?: Style | null;
  /** Style given to every node inside this group, over the theme. */
  childStyle?: Style | null;
}

const GROUP_KEYS = ["padding", "headerHeight", "metadata", "style", "childStyle"];

function pyTypeName(x: unknown): string {
  if (x === null || x === undefined) return "NoneType";
  if (typeof x === "string") return "str";
  if (typeof x === "boolean") return "bool";
  if (typeof x === "number") return Number.isInteger(x) ? "int" : "float";
  if (Array.isArray(x)) return "list";
  return "dict";
}

function isElementArray(x: unknown): x is readonly unknown[] {
  return Array.isArray(x);
}

function pl(m: number | PlaceOptions | undefined, a: string | undefined, dm: number, da: string): [number, string] {
  if (typeof m === "object" && m !== null) return [Number(m.margin ?? dm), m.align ?? a ?? da];
  return [Number(m ?? dm), a ?? da];
}

/** Hierarchical container element with auto-bounding and flow placement. */
export class Group extends Element {
  /** Style given to every node inside this group, over the theme. */
  childStyle: Style | null;
  children: Element[] = [];
  padding: number;
  headerHeight: number;
  isAutoSized = true;
  layoutMode: string | null = null;
  layoutMargin = 20.0;
  layoutAlign = "left";
  gridColumns = 2;
  gridMarginX = 20.0;
  gridMarginY = 20.0;
  flowEngine: GroupLayoutEngine | null = null;

  /**
   * @param id Unique id.
   * @param label Group title.
   * @param padding Space around the children (default 25); may instead be the options object.
   * @param headerHeight Room for the title above the children (default 35).
   * @param options {@link GroupOptions}.
   */
  constructor(
    id: string,
    label: string,
    padding?: number | GroupOptions,
    headerHeight?: number,
    options?: GroupOptions,
  ) {
    let o: GroupOptions;
    let pad: number | undefined;
    if (typeof padding === "object" && padding !== null) {
      o = padding;
      pad = undefined;
    } else {
      o = options ?? {};
      pad = padding;
    }
    for (const k of Object.keys(o)) {
      if (!GROUP_KEYS.includes(k)) {
        throw new TypeError_(`Group.__init__() got an unexpected keyword argument ${pyStrRepr(k)}`);
      }
    }
    super(id, label, 120.0, 60.0, { metadata: o.metadata ?? null, style: o.style ?? null });
    this.childStyle = o.childStyle ?? null;
    this.padding = Number(pad ?? o.padding ?? 25.0);
    this.headerHeight = Number(headerHeight ?? o.headerHeight ?? 35.0);
  }

  /** Add child elements (or arrays of them) to this group. */
  add(...elements: Array<Element | readonly Element[]>): this {
    for (const item of elements) {
      if (isElementArray(item)) {
        for (const el of item) this.addChild(el as Element);
      } else if (item instanceof Element) {
        this.addChild(item);
      } else {
        throw new TypeError_(`Expected Element or sequence of Elements, got ${pyTypeName(item)}`);
      }
    }
    if (this.layoutMode !== null) this.applyLayout();
    return this;
  }

  /** Add one child (Python `_add_child`), re-parenting it and rejecting cycles. */
  addChild(el: Element): void {
    if (!(el instanceof Element)) {
      throw new TypeError_(`Expected Element, got ${pyTypeName(el)}`);
    }
    if ((el as Element) === this) {
      throw new ValueError(`Cannot add group '${this.id}' to itself`);
    }
    let curr: Element | null = this.parent;
    while (curr !== null) {
      if (curr === el) {
        throw new ValueError(`Cyclic group hierarchy detected: '${el.id}' is an ancestor of '${this.id}'`);
      }
      curr = curr.parent;
    }

    if (el.parent !== null && el.parent !== this && el.parent instanceof Group) {
      const i = el.parent.children.indexOf(el);
      if (i >= 0) el.parent.children.splice(i, 1);
    }

    el.parent = this;
    if (!this.children.includes(el)) this.children.push(el);
  }

  /** Calculate and update the bounding box enclosing all children with padding and header room. */
  calculateBounds(): Rect {
    if (!this.isAutoSized || this.children.length === 0) return this.bounds;

    let unionRect = this.children[0]!.bounds;
    for (const child of this.children.slice(1)) unionRect = unionRect.union(child.bounds);

    const b = new Rect(
      unionRect.x - this.padding,
      unionRect.y - this.padding - this.headerHeight,
      unionRect.width + this.padding * 2.0,
      unionRect.height + this.padding * 2.0 + this.headerHeight,
    );
    this.bounds = b;
    this.width = b.width;
    this.height = b.height;
    return b;
  }

  /** Alias for {@link calculateBounds}. */
  autoBounds(): Rect {
    return this.calculateBounds();
  }

  /** Translate this group and all its children by delta (dx, dy). */
  override translate(dx: number, dy: number): void {
    super.translate(dx, dy);
    for (const child of this.children) child.translate(dx, dy);
  }

  /** Position group absolutely with an anchor point. `anchor` may be given as `{ anchor }`. */
  at(x: number, y: number, anchor?: Anchor | string | { anchor?: Anchor | string }): this {
    const anc: Anchor | string =
      typeof anchor === "object" && anchor !== null ? (anchor.anchor ?? Anchor.TOP_LEFT) : (anchor ?? Anchor.TOP_LEFT);
    this.constraints.push(new AbsoluteConstraint({ x: Number(x), y: Number(y), anchor: anc }));
    const anchorEnum = typeof anc === "string" ? anchorFrom(anc) : anc;
    const offset = new Rect(0.0, 0.0, this.bounds.width, this.bounds.height).getAnchor(anchorEnum);
    const targetX = Number(x) - offset.x;
    const targetY = Number(y) - offset.y;
    const dx = targetX - this.bounds.x;
    const dy = targetY - this.bounds.y;
    this.translate(dx, dy);
    return this;
  }

  /** Clear existing constraints and relocate group absolutely. */
  moveTo(x: number, y: number, anchor?: Anchor | string | { anchor?: Anchor | string }): this {
    this.clearConstraints();
    return this.at(x, y, anchor);
  }

  /** Position group to the right of another element (defaults: margin 50, align `"top"`). */
  rightOf(other: Element, margin?: number | PlaceOptions, align?: string): this {
    const [m, a] = pl(margin, align, 50.0, "top");
    this.constraints.push(new RelativeConstraint({ target: other, direction: "right", margin: m, align: a }));
    return this;
  }

  /** Position group to the left of another element (defaults: margin 50, align `"top"`). */
  leftOf(other: Element, margin?: number | PlaceOptions, align?: string): this {
    const [m, a] = pl(margin, align, 50.0, "top");
    this.constraints.push(new RelativeConstraint({ target: other, direction: "left", margin: m, align: a }));
    return this;
  }

  /** Position group below another element (defaults: margin 50, align `"left"`). */
  below(other: Element, margin?: number | PlaceOptions, align?: string): this {
    const [m, a] = pl(margin, align, 50.0, "left");
    this.constraints.push(new RelativeConstraint({ target: other, direction: "below", margin: m, align: a }));
    return this;
  }

  /** Position group above another element (defaults: margin 50, align `"left"`). */
  above(other: Element, margin?: number | PlaceOptions, align?: string): this {
    const [m, a] = pl(margin, align, 50.0, "left");
    this.constraints.push(new RelativeConstraint({ target: other, direction: "above", margin: m, align: a }));
    return this;
  }

  /** Align group relative to another element. */
  alignWith(other: Element, align?: string | AlignOptions, axis?: string): this {
    let al: string;
    let ax: string;
    if (typeof align === "object" && align !== null) {
      al = align.align ?? "center";
      ax = align.axis ?? axis ?? "horizontal";
    } else {
      al = align ?? "center";
      ax = axis ?? "horizontal";
    }
    this.constraints.push(new AlignConstraint({ target: other, align: al, axis: ax }));
    return this;
  }

  /**
   * Apply a flow layout engine or registered preset mode to child elements.
   * `engine` is a registered mode name (`"vertical"`, `"grid"`, ...), whose class is
   * constructed with `options`, or an engine object with `apply(group)`.
   */
  flow(engine: string | GroupLayoutEngine = "vertical", options: Record<string, unknown> = {}): this {
    if (typeof engine === "string") {
      this.layoutMode = engine;
      this.flowEngine = getGroupLayoutEngine(engine, options);
    } else {
      this.flowEngine = engine;
      this.layoutMode = engine.mode ?? "custom";
    }
    this.applyLayout();
    return this;
  }

  /** Apply vertical flow layout to child elements. */
  verticalFlow(margin?: number | { margin?: number; align?: string }, align?: string): this {
    let m: number;
    let a: string;
    if (typeof margin === "object" && margin !== null) {
      m = Number(margin.margin ?? 20.0);
      a = margin.align ?? align ?? "left";
    } else {
      m = Number(margin ?? 20.0);
      a = align ?? "left";
    }
    this.layoutMode = "vertical_flow";
    this.layoutMargin = m;
    this.layoutAlign = a;
    this.flowEngine = getGroupLayoutEngine("vertical_flow", { margin: this.layoutMargin, align: a });
    this.applyLayout();
    return this;
  }

  /** Apply horizontal flow layout to child elements. */
  horizontalFlow(margin?: number | { margin?: number; align?: string }, align?: string): this {
    let m: number;
    let a: string;
    if (typeof margin === "object" && margin !== null) {
      m = Number(margin.margin ?? 20.0);
      a = margin.align ?? align ?? "top";
    } else {
      m = Number(margin ?? 20.0);
      a = align ?? "top";
    }
    this.layoutMode = "horizontal_flow";
    this.layoutMargin = m;
    this.layoutAlign = a;
    this.flowEngine = getGroupLayoutEngine("horizontal_flow", { margin: this.layoutMargin, align: a });
    this.applyLayout();
    return this;
  }

  /** Apply grid layout to child elements. */
  grid(columns?: number | { columns?: number; marginX?: number; marginY?: number }, marginX?: number, marginY?: number): this {
    let c: number;
    let mx: number;
    let my: number;
    if (typeof columns === "object" && columns !== null) {
      c = columns.columns ?? 2;
      mx = columns.marginX ?? marginX ?? 20.0;
      my = columns.marginY ?? marginY ?? 20.0;
    } else {
      c = columns ?? 2;
      mx = marginX ?? 20.0;
      my = marginY ?? 20.0;
    }
    this.layoutMode = "grid";
    this.gridColumns = Math.max(1, Math.trunc(c));
    this.gridMarginX = Number(mx);
    this.gridMarginY = Number(my);
    this.flowEngine = getGroupLayoutEngine("grid", {
      columns: this.gridColumns,
      marginX: this.gridMarginX,
      marginY: this.gridMarginY,
    });
    this.applyLayout();
    return this;
  }

  /** Generate relative placement constraints for children according to the layout mode (Python `_apply_layout`). */
  applyLayout(): void {
    if (this.children.length === 0) return;

    if (this.flowEngine !== null) {
      this.flowEngine.apply(this);
    } else if (this.layoutMode !== null) {
      if (this.layoutMode === "grid") {
        this.flowEngine = getGroupLayoutEngine("grid", {
          columns: this.gridColumns,
          marginX: this.gridMarginX,
          marginY: this.gridMarginY,
        });
      } else {
        this.flowEngine = getGroupLayoutEngine(this.layoutMode, { margin: this.layoutMargin, align: this.layoutAlign });
      }
      this.flowEngine.apply(this);
    }
  }
}
