/**
 * Diagram: the container, the builder API and the fluent edge syntax.
 *
 * Python's `with Diagram(...) as d:` becomes {@link Diagram.run} or
 * `new Diagram(...).build((d) => { ... })`, which make the diagram current for the
 * callback and solve it afterwards. `with d.group("X") as g:` becomes
 * `d.group("X", opts, (g) => { ... })`. `a >> d.edge(...) >> b` becomes
 * `d.connect(a, b, opts)` or `a.to(b, opts)`.
 *
 * This module has no `node:*` imports: files are written by `output.ts`.
 */
import { assertSync } from "./sync.js";
import { Edge, Port, Routing, objectId } from "./connections.js";
import type { EdgeOptions } from "./connections.js";
import * as context from "./context.js";
import { ConstraintSolver } from "./constraints.js";
import { AnchorRef, Element, Junction, Shape } from "./elements.js";
import type { Options, ShapeOptions } from "./elements.js";
import { TypeError_, ValueError } from "./errors.js";
import { Anchor, Point, RoutedPath, Size, UnitBasis, pyStrRepr, toPx } from "./geometry.js";
import { Group } from "./groups.js";
import type { GroupOptions } from "./groups.js";
import { DIRECTIONS } from "./layout/layered.js";
import { warnLayout } from "./layout/base.js";
import type { LayoutDiagram, LayoutState } from "./layout/base.js";
import "./layout/index.js"; // registers the group flow engines
import { runLayout } from "./layout/pipeline.js";
import { parseLayoutText } from "./layout/sidecar.js";
import { pyInt, pyRepr } from "./py/format.js";
import {
  Band,
  Bracket,
  Caption,
  Path as PathShape,
  Polygon,
  Polyline,
  SolidShape,
  Text,
} from "./primitives.js";
import type { BandOptions, PointLike } from "./primitives.js";
import { renderDiagramSvg } from "./renderer_svg.js";
import type { FontLoader, RenderDiagram } from "./renderer_svg.js";
import * as _solids from "./solids.js";
import type { Style } from "./style.js";
import { Theme, getTheme } from "./theme.js";
import type { ThemeOverrides } from "./theme.js";
import { BOMGenerator } from "./bom.js";
import { svgToPdf } from "./pdf.js";

/** Nominal canvas used while laying out an axis that is fitted to content afterwards. */
export const DEFAULT_WIDTH = 1200.0;
export const DEFAULT_HEIGHT = 800.0;

/** `Edge` options that `edge()` and `connect()` pass straight through. */
export const EDGE_OPTIONS: ReadonlySet<string> = new Set([
  "width", "head", "tail", "arrowSize", "twoWay", "via", "trunk", "ellipsis", "z",
]);

/** Python `type(x).__name__` for the values the messages name. */
function pyTypeName(x: unknown): string {
  if (x === null || x === undefined) return "NoneType";
  if (typeof x === "string") return "str";
  if (typeof x === "boolean") return "bool";
  if (typeof x === "number") return Number.isInteger(x) ? "int" : "float";
  if (Array.isArray(x)) return "list";
  if (x instanceof Map) return "dict";
  if (typeof x === "object") {
    const name = (x as { constructor?: { name?: string } }).constructor?.name;
    return name && name !== "Object" ? name : "dict";
  }
  return typeof x;
}

function isPlainOptions(v: unknown): v is Options {
  return typeof v === "object" && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
}

function tupleRepr(items: readonly string[]): string {
  return `(${items.map(pyStrRepr).join(", ")})`;
}

/** Read the private `_routing`, `_cornerRadius` and `_clearance` of an edge (Python `e._routing`). */
function edgePrivate(e: Edge): { routing: Routing | null; cornerRadius: number | null; clearance: number | null } {
  const p = e as unknown as { _routing: Routing | null; _cornerRadius: number | null; _clearance: number | null };
  return { routing: p._routing, cornerRadius: p._cornerRadius, clearance: p._clearance };
}

/** The options of {@link EdgeBuilder} and {@link Diagram.edge}. */
export interface EdgeBuilderOptions {
  label?: string;
  color?: string | null;
  style?: string;
  sourcePort?: Port | string | null;
  targetPort?: Port | string | null;
  arrowHead?: boolean;
  arrowTail?: boolean;
  routing?: Routing | string | null;
  cornerRadius?: number | null;
  arcRadius?: number | null;
  clearance?: number | null;
  metadata?: Record<string, unknown> | ReadonlyMap<string, unknown> | null;
  width?: number | string | null;
  head?: string;
  tail?: string;
  arrowSize?: number;
  twoWay?: boolean;
  via?: readonly unknown[] | null;
  trunk?: number | string | null;
  ellipsis?: boolean;
  z?: number;
}

/** `Diagram.connect` options: the builder's, plus the `Edge` options Python passes through `**options`. */
export interface ConnectOptions extends EdgeBuilderOptions {
  manualWaypoints?: EdgeOptions["manualWaypoints"];
}

const BUILDER_KEYS = new Set([
  "label", "color", "style", "sourcePort", "targetPort", "arrowHead", "arrowTail", "routing", "cornerRadius",
  "arcRadius", "clearance", "metadata",
]);

/**
 * Intermediate builder for the fluent edge syntax: Python's `s1 >> diag.edge(...) >> s2`.
 *
 * `builder.connect(s1, s2)` is the same as `builder.from(s1).to(s2)`.
 */
export class EdgeBuilder {
  readonly isEdgeBuilder = true;
  diagram: Diagram | null;
  /** Further `Edge` options: width, head, tail, arrowSize, twoWay, via, trunk, ellipsis, z. */
  options: Options;
  label: string;
  color: string | null;
  style: string;
  sourcePort: Port | string | null;
  targetPort: Port | string | null;
  arrowHead: boolean;
  arrowTail: boolean;
  routing: Routing | null;
  metadata: Map<string, unknown>;
  source: unknown = null;
  private _cornerRadius: number | null;
  private _clearance: number | null;

  constructor(diagram: Diagram | null = null, options: EdgeBuilderOptions = {}) {
    this.diagram = diagram;
    const rest: Options = {};
    for (const [name, value] of Object.entries(options)) {
      if (BUILDER_KEYS.has(name) || value === undefined) continue;
      if (!EDGE_OPTIONS.has(name)) {
        throw new TypeError_(`edge() got an unexpected keyword argument ${pyStrRepr(name)}`);
      }
      rest[name] = value;
    }
    this.options = rest;
    this.label = options.label ?? "";
    this.color = options.color ?? null;
    this.style = options.style ?? "solid";
    this.sourcePort = options.sourcePort ?? null;
    this.targetPort = options.targetPort ?? null;
    this.arrowHead = options.arrowHead ?? true;
    this.arrowTail = options.arrowTail ?? false;
    this.routing = coerceRouting(options.routing ?? null);
    const effectiveR = options.cornerRadius ?? options.arcRadius ?? null;
    this._cornerRadius = Edge.validateCornerRadius(effectiveR);
    this._clearance = options.clearance !== null && options.clearance !== undefined
      ? Edge.validateClearance(options.clearance)
      : null;
    this.metadata = new Map();
    if (options.metadata) {
      const md = options.metadata;
      for (const [k, v] of md instanceof Map ? md.entries() : Object.entries(md)) this.metadata.set(k, v);
    }
  }

  get cornerRadius(): number | null {
    return this._cornerRadius;
  }
  set cornerRadius(val: number | null) {
    this._cornerRadius = Edge.validateCornerRadius(val);
  }
  get arcRadius(): number | null {
    return this._cornerRadius;
  }
  set arcRadius(val: number | null) {
    this._cornerRadius = Edge.validateCornerRadius(val);
  }
  get clearance(): number | null {
    return this._clearance;
  }
  set clearance(val: number | null) {
    this._clearance = val !== null && val !== undefined ? Edge.validateClearance(val) : null;
  }

  /** A copy of this builder (Python `copy.copy`). */
  clone(): EdgeBuilder {
    const c = Object.create(EdgeBuilder.prototype) as EdgeBuilder;
    Object.assign(c, this);
    return c;
  }

  /**
   * Python `builder(source, target, clearance=..., ...)`: a copy with the given overrides;
   * when it has both a source and a target, the connection is made and `target` returned.
   */
  with(options: { source?: unknown; target?: unknown; clearance?: number | null; cornerRadius?: number | null; arcRadius?: number | null; routing?: Routing | string | null } = {}): unknown {
    for (const k of Object.keys(options)) {
      if (!["source", "target", "clearance", "cornerRadius", "arcRadius", "routing"].includes(k)) {
        throw new TypeError_(`_EdgeBuilder got unexpected keyword argument ${pyStrRepr(k)}`);
      }
    }
    const clone = this.clone();
    const callSource = options.source ?? null;
    const callTarget = options.target ?? null;
    if ("clearance" in options && options.clearance !== undefined) {
      clone.clearance = options.clearance;
    }
    const effectiveR = options.cornerRadius ?? options.arcRadius ?? null;
    if (effectiveR !== null || "cornerRadius" in options || "arcRadius" in options) {
      clone.cornerRadius = effectiveR;
    }
    if ("routing" in options) clone.routing = coerceRouting(options.routing ?? null);
    if (callSource !== null) clone.source = callSource;
    if (clone.source !== null && callTarget !== null) return clone.to(callTarget);
    return clone;
  }

  /** Python `source >> builder` (the fan-in operator): remember the source(s) and return this. */
  from(source: unknown): this {
    this.source = source;
    return this;
  }

  /** `from(source).to(target)`. */
  connect(source: unknown, target: unknown): unknown {
    return this.from(source).to(target);
  }

  /** Python `builder >> target`: create an Edge from every source to every target; returns `target`. */
  to(target: unknown): unknown {
    if (this.source === null || this.source === undefined) {
      throw new ValueError("EdgeBuilder requires a source before connecting to a target");
    }
    const isEnd = (x: unknown): boolean => x instanceof Element || x instanceof AnchorRef;
    let sources: unknown[];
    if (Array.isArray(this.source)) {
      for (const s of this.source) {
        if (!isEnd(s)) throw new TypeError_(`Expected Element in sources, got ${pyTypeName(s)}`);
      }
      sources = [...this.source];
    } else if (isEnd(this.source)) {
      sources = [this.source];
    } else {
      throw new TypeError_(`Expected Element or sequence of Elements as source, got ${pyTypeName(this.source)}`);
    }
    let targets: unknown[];
    if (Array.isArray(target)) {
      for (const t of target) {
        if (!isEnd(t)) throw new TypeError_(`Expected Element in targets, got ${pyTypeName(t)}`);
      }
      targets = [...target];
    } else if (isEnd(target)) {
      targets = [target];
    } else {
      throw new TypeError_(`Expected Element or sequence of Elements as target, got ${pyTypeName(target)}`);
    }

    let diag: Diagram | null = this.diagram;
    const owner = (end: unknown): Diagram | null => {
      const el = (end as { element?: unknown }).element ?? end;
      return ((el as { diagram?: Diagram | null }).diagram ?? null) as Diagram | null;
    };
    if (diag === null) diag = sources.map(owner).find((o) => o !== null) ?? null;
    if (diag === null) diag = targets.map(owner).find((o) => o !== null) ?? null;
    if (diag === null) diag = Diagram.getCurrent();

    for (const s of sources) {
      for (const t of targets) {
        const opts: EdgeBuilderOptions = {
          label: this.label,
          color: this.color,
          style: this.style,
          sourcePort: this.sourcePort,
          targetPort: this.targetPort,
          arrowHead: this.arrowHead,
          arrowTail: this.arrowTail,
          routing: this.routing,
          cornerRadius: this.cornerRadius,
          clearance: this.clearance,
          metadata: this.metadata,
          ...this.options,
        };
        if (diag !== null) diag.connect(s, t, opts);
        else new Edge(s, t, opts as EdgeOptions);
      }
    }
    this.source = null;
    return target;
  }
}

function coerceRouting(val: Routing | string | null): Routing | null {
  if (val === null || val === undefined) return null;
  // Same validation and messages as Edge: build a throw-away holder.
  const holder = Object.create(Edge.prototype) as Edge;
  (holder as unknown as { _routing: Routing | null })._routing = null;
  holder.routing = val;
  return (holder as unknown as { _routing: Routing | null })._routing;
}

type PlaceArgs<K extends keyof Group> = Group[K] extends (...a: infer A) => unknown ? A : never;

/**
 * Context for hierarchical groups with fluent configuration (Python `_GroupContext`).
 *
 * `enter()` and `exit()` are `__enter__` and `__exit__`; `run(body)` calls them around `body`.
 * The placement methods forward to the group and return this context.
 */
export class GroupContext {
  readonly diag: Diagram;
  readonly group: Group;
  private prevGroup: Group | null = null;

  constructor(diag: Diagram, group: Group) {
    this.diag = diag;
    this.group = group;
  }

  /** Make the group the diagram's active group (nested in the previous one) and return it. */
  enter(): Group {
    this.prevGroup = this.diag.activeGroup;
    if (this.prevGroup !== null) this.prevGroup.add(this.group);
    this.diag.activeGroup = this.group;
    return this.group;
  }

  /** Leave the group: restore the previous active group and fit the group to its children. */
  exit(): void {
    this.diag.activeGroup = this.prevGroup;
    if (this.group.isAutoSized && this.group.children.length > 0) this.group.calculateBounds();
  }

  /** Enter, run `body(group)`, exit (also if `body` throws); returns the group. */
  run(body: (group: Group) => void): Group {
    const g = this.enter();
    try {
      assertSync(body(g), "the group callback");
    } finally {
      this.exit();
    }
    return g;
  }

  at(...a: PlaceArgs<"at">): this {
    this.group.at(...a);
    return this;
  }
  rightOf(...a: PlaceArgs<"rightOf">): this {
    this.group.rightOf(...a);
    return this;
  }
  leftOf(...a: PlaceArgs<"leftOf">): this {
    this.group.leftOf(...a);
    return this;
  }
  below(...a: PlaceArgs<"below">): this {
    this.group.below(...a);
    return this;
  }
  above(...a: PlaceArgs<"above">): this {
    this.group.above(...a);
    return this;
  }
  moveTo(...a: PlaceArgs<"moveTo">): this {
    this.group.moveTo(...a);
    return this;
  }
  alignWith(...a: PlaceArgs<"alignWith">): this {
    this.group.alignWith(...a);
    return this;
  }
  flow(...a: PlaceArgs<"flow">): this {
    this.group.flow(...a);
    return this;
  }
  verticalFlow(...a: PlaceArgs<"verticalFlow">): this {
    this.group.verticalFlow(...a);
    return this;
  }
  horizontalFlow(...a: PlaceArgs<"horizontalFlow">): this {
    this.group.horizontalFlow(...a);
    return this;
  }
  grid(...a: PlaceArgs<"grid">): this {
    this.group.grid(...a);
    return this;
  }
  clearConstraints(): this {
    this.group.clearConstraints();
    return this;
  }
  add(...a: PlaceArgs<"add">): this {
    this.group.add(...a);
    return this;
  }
}

/** Options of {@link Diagram}. */
export interface DiagramOptions {
  width?: number | null;
  height?: number | null;
  theme?: Theme | string;
  themeOverrides?: ThemeOverrides | null;
  labelPosition?: string;
  layout?: string;
  direction?: string;
  layoutFile?: string | null;
  rankGap?: number;
  nodeGap?: number;
  interactive?: boolean;
  cornerRadius?: number | null;
  arcRadius?: number | null;
  clearance?: number | null;
  routing?: Routing | string | null;
  fitLabels?: boolean;
  precision?: number;
  pixelSnap?: boolean;
  shadow?: string | null;
  scale?: number | null;
  fontFamily?: string | null;
  fontFile?: string | null;
  grid?: number | string;
}

/** Options of {@link Diagram.configure}. */
export interface ConfigureOptions {
  layout?: string | null;
  direction?: string | null;
  theme?: Theme | string | null;
  layoutFile?: string | null;
  rankGap?: number | null;
  nodeGap?: number | null;
  interactive?: boolean | null;
  cornerRadius?: number | null;
  arcRadius?: number | null;
  clearance?: number | null;
  routing?: Routing | string | null;
  shadow?: string | null;
  scale?: number | null;
  fontFamily?: string | null;
  fontFile?: string | null;
}

/** Options of {@link Diagram.shape}: the size, kind, icon, id and metadata, then any {@link ShapeOptions}. */
export interface DiagramShapeOptions extends ShapeOptions {
  id?: string | null;
}

/** Options of {@link Diagram.group}. */
export interface DiagramGroupOptions extends GroupOptions {
  id?: string | null;
}

function takeId<T extends object>(options: T): [string | null, Omit<T, "id">] {
  const { id, ...rest } = options as Options;
  return [(id as string | null | undefined) ?? null, rest as Omit<T, "id">];
}

/**
 * File access the core cannot do itself (it has no `node:*` imports): `output.ts` installs
 * Node versions when it is imported. Browsers can install their own.
 * - `readText` returns `null` for a missing file.
 * - `writeBytes` writes a file, creating parent directories (Python's `mkdir(parents=True)`).
 * - `rasterize` turns SVG text into PNG bytes, writing them to `path` when one is given.
 */
export interface DiagramIO {
  readText: ((path: string) => string | null) | null;
  readBytes: FontLoader | null;
  writeBytes: ((path: string, data: Uint8Array) => void) | null;
  rasterize: ((svg: string, path: string) => Uint8Array) | null;
}

export const diagramIO: DiagramIO = {
  readText: null,
  readBytes: null,
  writeBytes: null,
  rasterize: null,
};

/** Install file access; fields left out keep their current value. */
export function setDiagramIO(io: Partial<DiagramIO>): void {
  if (io.readText !== undefined) diagramIO.readText = io.readText;
  if (io.readBytes !== undefined) diagramIO.readBytes = io.readBytes;
  if (io.writeBytes !== undefined) diagramIO.writeBytes = io.writeBytes;
  if (io.rasterize !== undefined) diagramIO.rasterize = io.rasterize;
}

/** Install file access only where none is installed yet, so the Node defaults never replace a caller's own. */
export function setDefaultDiagramIO(io: DiagramIO): void {
  diagramIO.readText ??= io.readText;
  diagramIO.readBytes ??= io.readBytes;
  diagramIO.writeBytes ??= io.writeBytes;
  diagramIO.rasterize ??= io.rasterize;
}

/** Fluent container for directed diagrams. */
export class Diagram implements LayoutDiagram, RenderDiagram {
  static readonly LAYOUT_MODES: readonly string[] = ["manual", "auto"];
  /** The `layoutFile` already reported as ignored for lack of a reader. */
  #unreadLayoutFile: string | null = null;

  /** Get the innermost active Diagram from the context stack. */
  static getCurrent(): Diagram | null {
    return context.current<Diagram>();
  }

  /**
   * Python `with Diagram(title, ...) as d:`. Makes the diagram current while `fn` runs,
   * then solves it (not if `fn` throws).
   */
  static run(title: string, options: DiagramOptions, fn: (d: Diagram) => void): Diagram;
  static run(title: string, fn: (d: Diagram) => void): Diagram;
  static run(title: string, a: DiagramOptions | ((d: Diagram) => void), b?: (d: Diagram) => void): Diagram {
    const d = typeof a === "function" ? new Diagram(title) : new Diagram(title, a);
    return d.build((typeof a === "function" ? a : b)!);
  }

  title: string;
  /** Snap every shape's top-left corner to multiples of this many pixels; 0 is off. */
  grid: number;
  /** Grow shapes whose inside label would otherwise spill out of them. */
  fitLabels: boolean;
  /** Decimal places kept in SVG coordinates. */
  precision: number;
  /** Round every position and size to whole pixels and draw odd-width strokes on pixel centres. */
  pixelSnap: boolean;
  /** An axis left as `null` is fitted to the content after layout; a given size is a minimum. */
  fitWidth: boolean;
  fitHeight: boolean;
  width: number;
  height: number;
  theme: Theme;
  labelPosition: string;
  interactive: boolean;
  shadow: string | null;
  scale: number | null;
  fontFamily: string | null;
  fontFile: string | null;
  shapes: Shape[] = [];
  groups: Group[] = [];
  edges: Edge[] = [];
  routes: Map<Edge, RoutedPath> = new Map();
  solver: ConstraintSolver = new ConstraintSolver();
  activeGroup: Group | null = null;
  counter = 0;
  isSolved = false;
  layout = "manual";
  direction = "LR";
  layoutFile: string | null = null;
  rankGap = 80.0;
  nodeGap = 40.0;
  /** Layout bookkeeping the layout pipeline keeps between solves (Python `_layout_state`). */
  layoutState: LayoutState | null = null;
  solvedSignature: string | null = null;
  private _cornerRadius: number | null;
  private _clearance: number | null;
  private _routing: Routing | null;

  constructor(title: string = "IIoT Architecture", options: DiagramOptions = {}) {
    const o = options;
    this.title = title;
    this.grid = toPx(o.grid ?? 0.0);
    this.fitLabels = Boolean(o.fitLabels ?? true);
    this.precision = pyInt(o.precision ?? 2);
    this.pixelSnap = Boolean(o.pixelSnap ?? false);
    this.fitWidth = o.width === null || o.width === undefined;
    this.fitHeight = o.height === null || o.height === undefined;
    this.width = o.width === null || o.width === undefined ? DEFAULT_WIDTH : Number(o.width);
    this.height = o.height === null || o.height === undefined ? DEFAULT_HEIGHT : Number(o.height);
    const baseT = getTheme(o.theme ?? "iiot_dark_gold");
    if (o.themeOverrides && Object.keys(o.themeOverrides).length > 0) {
      const known = new Set(Object.keys(baseT));
      for (const k of Object.keys(o.themeOverrides)) {
        if (!known.has(k) || k === "name") {
          throw new TypeError_(`Theme.__init__() got an unexpected keyword argument ${pyStrRepr(k)}`);
        }
      }
      this.theme = new Theme({ ...baseT, name: `${baseT.name}_custom`, ...o.themeOverrides });
    } else {
      this.theme = baseT;
    }
    this.labelPosition = o.labelPosition ?? "inside";
    this.interactive = Boolean(o.interactive ?? false);
    this.shadow = o.shadow ?? null;
    this.scale = o.scale ?? null;
    this.fontFamily = o.fontFamily ?? null;
    this.fontFile = o.fontFile !== null && o.fontFile !== undefined ? String(o.fontFile) : null;
    const effectiveR = o.cornerRadius ?? o.arcRadius ?? null;
    this._cornerRadius = Edge.validateCornerRadius(effectiveR);
    this._clearance = o.clearance !== null && o.clearance !== undefined ? Edge.validateClearance(o.clearance) : null;
    this._routing = coerceRouting(o.routing ?? null);
    this.configure({
      layout: o.layout ?? "manual",
      direction: o.direction ?? "LR",
      layoutFile: o.layoutFile ?? null,
      rankGap: o.rankGap ?? 80.0,
      nodeGap: o.nodeGap ?? 40.0,
      interactive: o.interactive ?? false,
      clearance: o.clearance ?? null,
      routing: o.routing ?? null,
    });
  }

  /** Default corner radius for orthogonal edge fillets in this diagram. */
  get cornerRadius(): number | null {
    return this._cornerRadius;
  }
  set cornerRadius(val: number | null) {
    this._cornerRadius = Edge.validateCornerRadius(val);
  }
  /** Backward-compatible alias for `cornerRadius`. */
  get arcRadius(): number | null {
    return this._cornerRadius;
  }
  set arcRadius(val: number | null) {
    this._cornerRadius = Edge.validateCornerRadius(val);
  }
  /** Default obstacle clearance buffer for edges in this diagram. */
  get clearance(): number | null {
    return this._clearance;
  }
  set clearance(val: number | null) {
    this._clearance = val !== null && val !== undefined ? Edge.validateClearance(val) : null;
  }
  /** Default routing strategy for edges in this diagram. */
  get routing(): Routing | null {
    return this._routing;
  }
  set routing(val: Routing | string | null) {
    this._routing = coerceRouting(val);
  }

  /** Change layout, theme or render-style settings; layout changes re-solve on next render. */
  configure(options: ConfigureOptions = {}): this {
    const { layout, direction, theme, layoutFile, rankGap, nodeGap, interactive, cornerRadius, arcRadius, clearance, routing, shadow, scale, fontFamily, fontFile } = options;
    if (shadow !== null && shadow !== undefined) this.shadow = shadow;
    if (scale !== null && scale !== undefined) this.scale = scale;
    if (fontFamily !== null && fontFamily !== undefined) this.fontFamily = fontFamily;
    if (fontFile !== null && fontFile !== undefined) this.fontFile = String(fontFile);
    if (interactive !== null && interactive !== undefined) this.interactive = Boolean(interactive);
    if (layout !== null && layout !== undefined && !Diagram.LAYOUT_MODES.includes(layout)) {
      throw new ValueError(`layout must be one of ${tupleRepr(Diagram.LAYOUT_MODES)}, got ${pyStrRepr(layout)}`);
    }
    if (direction !== null && direction !== undefined && !(DIRECTIONS as readonly string[]).includes(direction)) {
      throw new ValueError(`direction must be one of ${tupleRepr(DIRECTIONS)}, got ${pyStrRepr(direction)}`);
    }
    for (const [name, gap] of [["rank_gap", rankGap], ["node_gap", nodeGap]] as const) {
      if (gap !== null && gap !== undefined && gap < 0) {
        throw new ValueError(`${name} must be non-negative, got ${pyReprNum(gap)}`);
      }
    }
    if (theme !== null && theme !== undefined) this.theme = getTheme(theme);
    const effectiveR = cornerRadius ?? arcRadius ?? null;
    if (effectiveR !== null) {
      this.cornerRadius = Edge.validateCornerRadius(effectiveR);
      this.isSolved = false;
    }
    if (clearance !== null && clearance !== undefined) {
      this.clearance = clearance;
      this.isSolved = false;
    }
    if (routing !== null && routing !== undefined) {
      this.routing = routing;
      this.isSolved = false;
    }
    if (layout !== null && layout !== undefined) {
      this.layout = layout;
      this.isSolved = false;
    }
    if (direction !== null && direction !== undefined) {
      this.direction = direction;
      this.isSolved = false;
    }
    if (layoutFile !== null && layoutFile !== undefined) {
      this.layoutFile = String(layoutFile);
      this.isSolved = false;
    }
    if (rankGap !== null && rankGap !== undefined) {
      this.rankGap = Number(rankGap);
      this.isSolved = false;
    }
    if (nodeGap !== null && nodeGap !== undefined) {
      this.nodeGap = Number(nodeGap);
      this.isSolved = false;
    }
    return this;
  }

  /** Every shape and group, groups before their children, in declaration order. */
  allElements(): Element[] {
    return this.solver.allElements();
  }

  /** UnitBasis coordinate converter for this diagram canvas. */
  get unitBasis(): UnitBasis {
    return new UnitBasis(new Size(this.width, this.height));
  }

  /**
   * The parsed layout file (`null` when none is configured; a missing file or no installed
   * reader is an empty map). The layout pipeline reads this. The core does no file I/O: the
   * reader is installed by importing `output.ts` (`ts-diagrams-as-code/output`) or by
   * {@link setDiagramIO}; with the core alone, a configured `layoutFile` is ignored (size 0)
   * and a `LayoutWarning` says so, once per diagram and file.
   */
  get layoutEntries(): ReadonlyMap<string, readonly [number, number]> | null {
    if (this.layoutFile === null) return null;
    if (diagramIO.readText === null) {
      // Every solve reads this getter, so repeat the warning only when the file changes.
      if (this.#unreadLayoutFile !== this.layoutFile) {
        this.#unreadLayoutFile = this.layoutFile;
        warnLayout(
          `layoutFile ${pyStrRepr(this.layoutFile)} ignored: no file reader installed; ` +
            "import the package's output module or call setDiagramIO({ readText })",
        );
      }
      return new Map();
    }
    const text = diagramIO.readText(this.layoutFile);
    return text === null ? new Map() : parseLayoutText(text, this.layoutFile);
  }

  /** Python `__enter__`: make this the current diagram. Pair with {@link exit}. */
  enter(): this {
    context.push(this);
    return this;
  }

  /** Python `__exit__`: stop being current, and solve unless `failed`. */
  exit(failed = false): void {
    context.pop(this);
    if (!failed) this.solve();
  }

  /** Python `with diagram:`: run `fn(this)` with this diagram current, then solve (not if `fn` throws). */
  build(fn: (d: this) => void): this {
    this.enter();
    let failed = true;
    try {
      assertSync(fn(this), "the diagram callback");
      failed = false;
    } finally {
      this.exit(failed);
    }
    return this;
  }

  /** Create, track, and return a visual Shape node. */
  shape(label: string, options: DiagramShapeOptions = {}): Shape {
    const [id, rest] = takeId(options);
    this.counter += 1;
    let shapeId = id || `shape_${this.counter}`;
    while (this.shapes.some((s) => s.id === shapeId)) {
      this.counter += 1;
      shapeId = `shape_${this.counter}`;
    }
    const { width, height, kind, icon, metadata, ...kwargs } = rest as ShapeOptions;
    const s = new Shape(shapeId, label, width ?? 130.0, height ?? 60.0, {
      kind: kind ?? "box",
      icon: icon ?? null,
      metadata: metadata ?? null,
      ...kwargs,
    });
    s.diagram = this;
    s.explicitId = id !== null;
    this.shapes.push(s);
    this.solver.add(s);
    if (this.activeGroup !== null) this.activeGroup.add(s);
    return s;
  }

  /**
   * Create, track and enter a hierarchical Group (Python `with d.group(...) as g:`).
   *
   * With `body`, the group is the active group while `body(group)` runs and the
   * group is returned. Without it, a {@link GroupContext} is returned: place it
   * (`.rightOf(x)`) and call `.run(body)`.
   */
  group(label: string, options?: DiagramGroupOptions): GroupContext;
  group(label: string, body: (g: Group) => void): Group;
  group(label: string, options: DiagramGroupOptions, body: (g: Group) => void): Group;
  group(label: string, a?: DiagramGroupOptions | ((g: Group) => void), b?: (g: Group) => void): GroupContext | Group {
    const options = typeof a === "function" || a === undefined ? {} : a;
    const body = typeof a === "function" ? a : b;
    const [id, rest] = takeId(options);
    this.counter += 1;
    let groupId = id || `group_${this.counter}`;
    while (this.groups.some((g) => g.id === groupId)) {
      this.counter += 1;
      groupId = `group_${this.counter}`;
    }
    const g = new Group(groupId, label, rest as GroupOptions);
    g.diagram = this;
    g.explicitId = id !== null;
    this.groups.push(g);
    this.solver.add(g);
    const ctx = new GroupContext(this, g);
    return body ? ctx.run(body) : ctx;
  }

  /**
   * Return an edge builder (Python `diag.edge(...)`, used as `a >> diag.edge(...) >> b`).
   * `label` may be given first, or as `options.label`.
   */
  edge(labelOrOptions?: string | EdgeBuilderOptions, options: EdgeBuilderOptions = {}): EdgeBuilder {
    const o = typeof labelOrOptions === "string" ? { ...options, label: labelOrOptions } : { ...(labelOrOptions ?? {}), ...options };
    return new EdgeBuilder(this, o);
  }

  /**
   * Connect two ends with an Edge and record it.
   *
   * An end is an element, a point on one (`box.anchor("right", 0.25)`) or a bare
   * `[x, y]`. Further options are those of `Edge`.
   */
  connect(source: unknown, target: unknown, options: ConnectOptions = {}): Edge {
    const { cornerRadius, arcRadius, ...rest } = options;
    const effectiveR = cornerRadius ?? arcRadius ?? null;
    const e = new Edge(source, target, { ...rest, cornerRadius: effectiveR } as EdgeOptions);
    for (const end of [e.source, e.target]) {
      if (end instanceof Junction && end.diagram === null) this.adopt(end, null, "point");
    }
    this.edges.push(e);
    return e;
  }

  // ------------------------------------------------------- drawing primitives

  /** Give `element` an id unique in this diagram and register it. */
  adopt<T extends Shape>(element: T, id: string | null, prefix: string, group = false): T {
    this.counter += 1;
    let newId = id || `${prefix}_${this.counter}`;
    while (this.shapes.some((s) => s.id === newId)) {
      this.counter += 1;
      newId = `${prefix}_${this.counter}`;
    }
    element.id = newId;
    element.diagram = this;
    element.explicitId = id !== null;
    this.shapes.push(element);
    this.solver.add(element);
    if (group && this.activeGroup !== null) this.activeGroup.add(element);
    return element;
  }

  /** Free text with no box: a note, a heading, a formula. */
  text(text: string, options: ConstructorParameters<typeof Text>[2] & { id?: string | null } = {}): Text {
    const [id, rest] = takeId(options);
    return this.adopt(new Text("_", text, rest), id, "text", true);
  }

  /** A figure caption, centred under the drawing unless you position it. */
  caption(text: string, options: ConstructorParameters<typeof Caption>[2] & { id?: string | null } = {}): Caption {
    const [id, rest] = takeId(options);
    return this.adopt(new Caption("_", text, rest), id, "caption");
  }

  /** A brace or bracket; `.spanning(a, b)` runs it along two elements. */
  bracket(label = "", options: ConstructorParameters<typeof Bracket>[2] & { id?: string | null } = {}): Bracket {
    const [id, rest] = takeId(options);
    return this.adopt(new Bracket("_", label, rest), id, "bracket", true);
  }

  /** A closed, filled outline through `points`. */
  polygon(points: readonly PointLike[], label: string | (ConstructorParameters<typeof Polygon>[3] & { id?: string | null }) = "", options: ConstructorParameters<typeof Polygon>[3] & { id?: string | null } = {}): Polygon {
    const [lab, opts] = typeof label === "string" ? [label, options] : ["", label];
    const [id, rest] = takeId(opts);
    return this.adopt(new Polygon("_", points, lab, rest), id, "polygon", true);
  }

  /** An open line through `points`. */
  polyline(points: readonly PointLike[], options: ConstructorParameters<typeof Polyline>[3] & { id?: string | null } = {}): Polyline {
    const [id, rest] = takeId(options);
    return this.adopt(new Polyline("_", points, "", rest), id, "polyline", true);
  }

  /** A free shape from SVG path data. */
  path(d: string, label: string | (ConstructorParameters<typeof PathShape>[3] & { id?: string | null }) = "", options: ConstructorParameters<typeof PathShape>[3] & { id?: string | null } = {}): PathShape {
    const [lab, opts] = typeof label === "string" ? [label, options] : ["", label];
    const [id, rest] = takeId(opts);
    return this.adopt(new PathShape("_", d, lab, rest), id, "path", true);
  }

  /** A point for edges to meet at, drawn as a dot if `dot`. */
  point(x: number | string, y: number | string, options: ConstructorParameters<typeof Junction>[3] & { id?: string | null } = {}): Junction {
    const [id, rest] = takeId(options);
    return this.adopt(new Junction("_", x, y, rest), id, "point");
  }

  /** A solid in parallel projection, hidden edges dashed; a `Cut` has its caps hatched. */
  solid(solid: _solids.Solid | _solids.Cut, label: string | (ConstructorParameters<typeof SolidShape>[3] & { id?: string | null }) = "", options: ConstructorParameters<typeof SolidShape>[3] & { id?: string | null } = {}): SolidShape {
    const [lab, opts] = typeof label === "string" ? [label, options] : ["", label];
    const [id, rest] = takeId(opts);
    return this.adopt(new SolidShape("_", solid, lab, rest), id, "solid", true);
  }

  /** A box drawn in three dimensions; sizes are in pixels. */
  cuboid(label = "", options: (ConstructorParameters<typeof SolidShape>[3] & { id?: string | null; width?: number; height?: number; depth?: number }) = {}): SolidShape {
    const { width, height, depth, ...rest } = options as Options;
    return this.solid(_solids.Solid.box((width as number) ?? 80.0, (height as number) ?? 60.0, (depth as number) ?? 40.0), label, rest as never);
  }

  /** A layer band: a dashed frame with a bold title and optional side notes. */
  band(label: string, options?: BandOptions & { id?: string | null }): GroupContext;
  band(label: string, body: (g: Group) => void): Group;
  band(label: string, options: BandOptions & { id?: string | null }, body: (g: Group) => void): Group;
  band(label: string, a?: (BandOptions & { id?: string | null }) | ((g: Group) => void), b?: (g: Group) => void): GroupContext | Group {
    const options = typeof a === "function" || a === undefined ? {} : a;
    const body = typeof a === "function" ? a : b;
    const [id, rest] = takeId(options);
    this.counter += 1;
    let bandId = id || `band_${this.counter}`;
    while (this.groups.some((g) => g.id === bandId)) {
      this.counter += 1;
      bandId = `band_${this.counter}`;
    }
    const bd = new Band(bandId, label, rest as BandOptions);
    bd.diagram = this;
    bd.explicitId = id !== null;
    this.groups.push(bd);
    this.solver.add(bd);
    const ctx = new GroupContext(this, bd);
    return body ? ctx.run(body) : ctx;
  }

  /**
   * A note at `at` with a thin straight line to `target`.
   *
   * `target` is an element, an anchor on one, or a point. `head` puts an arrowhead or a
   * dot (`"circle"`) on the target end. Options: `anchor`, `head`, `width`, `id`, `edge`
   * (further edge options), the rest are text options.
   */
  leader(
    text: string,
    target: unknown,
    at: readonly number[],
    options: { anchor?: Anchor | string; head?: string; width?: number; id?: string | null; edge?: EdgeBuilderOptions; [textOption: string]: unknown } = {},
  ): Text {
    const { anchor, head, width, id, edge, ...textOptions } = options;
    const headV = head ?? "none";
    const textOpts: Options = { ...textOptions };
    if (textOpts["size"] === undefined) textOpts["size"] = 11.0;
    if (textOpts["padding"] === undefined) textOpts["padding"] = 3.0;
    const note = this.text(text, { ...textOpts, id: id ?? null }).at(at[0]!, at[1]!, anchor ?? Anchor.TOP_LEFT);
    const eopts: EdgeBuilderOptions = {
      routing: Routing.DIRECT,
      width: width ?? 0.75,
      head: headV,
      arrowHead: headV !== "none",
      ...(edge ?? {}),
    };
    this.connect(note, target, eopts);
    return note;
  }

  /**
   * Connect `source` to each target along one shared trunk that then splits.
   * `options.trunk` (default 30) is how far from the source the line runs before it splits.
   */
  fanOut(source: unknown, targets: readonly unknown[], options: EdgeBuilderOptions = {}): Edge[] {
    const { trunk, ...rest } = options;
    const tr = trunk ?? 30.0;
    return targets.map((t) => this.connect(source, t, { ...rest, trunk: tr }));
  }

  /** Connect each source to `target`, merging `options.trunk` (default 30) px before it. */
  fanIn(sources: readonly unknown[], target: unknown, options: EdgeBuilderOptions = {}): Edge[] {
    const { trunk, ...rest } = options;
    const tr = -Math.abs(toPx(trunk ?? 30.0));
    return sources.map((s) => this.connect(s, target, { ...rest, trunk: tr }));
  }

  /** Add pre-instantiated Shape(s), Group(s), or Edge(s) to the diagram. */
  add<T extends Element | Edge>(element: T): T;
  add(...elements: Array<Element | Edge | ReadonlyArray<Element | Edge>>): Element | Edge | Array<Element | Edge>;
  add(...elements: Array<Element | Edge | ReadonlyArray<Element | Edge>>): Element | Edge | Array<Element | Edge> {
    const flat: Array<Element | Edge> = [];
    for (const item of elements) {
      if (Array.isArray(item)) flat.push(...(item as Array<Element | Edge>));
      else if (item instanceof Element || item instanceof Edge) flat.push(item);
      else throw new TypeError_(`Expected Element, Edge, or sequence, got ${pyTypeName(item)}`);
    }

    const registerElement = (el: Element): void => {
      el.diagram = this;
      if (!this.solver.elements.some((existing) => existing.id === el.id)) this.solver.add(el);
      if (el instanceof Group) {
        if (!this.groups.includes(el)) this.groups.push(el);
        for (const child of el.children) registerElement(child);
      } else if (el instanceof Shape) {
        if (!this.shapes.includes(el)) this.shapes.push(el);
        if (this.activeGroup !== null && el.parent === null) this.activeGroup.add(el);
      }
    };

    for (const item of flat) {
      if (item instanceof Edge) {
        if (!this.edges.includes(item)) this.edges.push(item);
      } else if (item instanceof Element) {
        registerElement(item);
      }
    }
    return flat.length === 1 ? flat[0]! : flat;
  }

  /** Place every element: auto-layout, layout file, constraints, framing. */
  solve(): void {
    runLayout(this);
    this.isSolved = true;
    this.solvedSignature = this.signature();
  }

  /** Everything a solve depends on, so a stale solve can be detected. */
  signature(): string {
    const pt = (p: Point): string => `${p.x},${p.y}`;
    const elements = this.solver.allElements().map((el) =>
      [objectId(el), el.width, el.height, el.constraints.length, el.parent === null ? 0 : objectId(el.parent)].join(","),
    );
    const edges = this.edges.map((e) => {
      const p = edgePrivate(e);
      return [
        objectId(e), objectId(e.source), objectId(e.target), e.sourcePort, e.targetPort, p.routing, p.cornerRadius,
        p.clearance, e.label ? 1 : 0, e.manualWaypoints && e.manualWaypoints.length ? e.manualWaypoints.map(pt).join(";") : "-",
        e.sourceAnchor, e.targetAnchor, e.trunk, e.via && e.via.length ? e.via.map(pt).join(";") : "-",
      ].join(",");
    });
    return JSON.stringify([elements, edges, this.width, this.height, this.grid]);
  }

  /** Solve if never solved, or if the model changed since the last solve. */
  ensureSolved(): void {
    if (!this.isSolved || this.solvedSignature !== this.signature()) this.solve();
  }

  /** Render the diagram to an SVG string (`output.ts` writes files). */
  renderSvg(): string {
    this.ensureSolved();
    const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
    return renderDiagramSvg(this, { env, fontLoader: diagramIO.readBytes });
  }

  /**
   * Render to a PNG file through the installed rasterizer (`output.ts` installs
   * `rasterize.svgToPng`: resvg-js, Inkscape or ImageMagick) and return the bytes.
   */
  renderPng(path: string): Uint8Array {
    const svg = this.renderSvg();
    if (!diagramIO.rasterize) {
      throw new Error("renderPng: no rasterizer installed; import the package's output module or call setDiagramIO({ rasterize })");
    }
    return diagramIO.rasterize(svg, path);
  }

  /**
   * Render to a one-page vector PDF (0.75 pt per px) and return its bytes; write them
   * to `path` when one is given. Drawn from the SVG at scale 1 without the interactive overlay.
   */
  renderPdf(path: string | null = null): Uint8Array {
    this.ensureSolved();
    const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
    const svg = renderDiagramSvg(this, { scale: 1.0, interactive: false, env, fontLoader: diagramIO.readBytes });
    const data = svgToPdf(svg, { title: this.title || null });
    if (path !== null && path !== undefined) {
      if (!diagramIO.writeBytes) {
        throw new Error("renderPdf: no file writer installed; import the package's output module or call setDiagramIO({ writeBytes })");
      }
      diagramIO.writeBytes(path, data);
    }
    return data;
  }

  /** Bill of Materials generator for this diagram. */
  get bom(): BOMGenerator {
    return new BOMGenerator(this);
  }

  /** The living-documentation README text (graphic link and BOM tables); `output.ts` writes files. */
  generateReadme(imageFile: string, includeConnections = true): string {
    this.ensureSolved();
    return this.bom.generateReadme(imageFile, this.title, includeConnections);
  }
}

function pyReprNum(x: number): string {
  return Number.isInteger(x) ? String(x) : pyRepr(x);
}
