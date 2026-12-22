/**
 * Diagram elements: the base {@link Element}, {@link Shape} and {@link Junction},
 * the typed placement constraints, and {@link AnchorRef}.
 *
 * ## Constructor and option conventions
 *
 * Constructors keep the Python positional parameters that people write
 * positionally (`id`, `label`, `width`, `height`); every other Python keyword
 * argument goes into one trailing options object with camelCase keys:
 *
 *     new Shape("db", "DB", 120, 60, { icon: "database", engine: "PostgreSQL" });
 *     new Shape("db", "DB", { width: 120, icon: "database" });   // width/height may sit in the options
 *
 * Python `Shape` and `Element` accept arbitrary extra keyword arguments as
 * metadata. Here, any option key that is not a known parameter goes into
 * `metadata` (a `Map`), keeping insertion order and the key verbatim (no
 * camel/snake conversion), after the keys of an explicit `metadata` option.
 * Options whose value is `undefined` are ignored.
 *
 * Placement methods (`at`, `rightOf`, `below`, `alignWith`, `moveTo`, ...) return
 * `this` for chaining and take their keyword arguments either positionally, as
 * in Python, or as a trailing options object: `rightOf(a, 30, "top")` and
 * `rightOf(a, { margin: 30, align: "top" })` are the same call.
 *
 * Python's `a >> b` becomes `a.to(b, options?)` and `[a, b] >> c` becomes
 * `c.from([a, b], options?)`; both go through `diagram.connect(source, target,
 * options)` on the active diagram, or the edge factory registered with
 * {@link setEdgeFactory} when there is none.
 */
import { Anchor, Point, Rect, pyStrRepr, toPx } from "./geometry.js";
import { KeyError, TypeError_, ValueError } from "./errors.js";
import { pyRepr } from "./py/format.js";
import * as context from "./context.js";
import type { Style } from "./style.js";
import { PathItem, ellipse } from "./drawing.js";
import type { DrawItem } from "./drawing.js";

// ---------------------------------------------------------------------------
// Small Python helpers
// ---------------------------------------------------------------------------

/** Python `type(x).__name__` for the values the validation messages name. */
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

/** Python `repr(x)` for the values the error messages quote. */
function reprOf(x: unknown): string {
  if (typeof x === "string") return pyStrRepr(x);
  if (typeof x === "number") return pyRepr(x);
  return String(x);
}

/**
 * `Anchor(value)` with the Python fallback `Anchor(value.lower())`.
 * Throws `ValueError("'x' is not a valid Anchor")` for unknown names.
 */
export function anchorFrom(value: unknown): Anchor {
  const valid = Object.values(Anchor) as string[];
  if (typeof value === "string" && valid.includes(value)) return value as Anchor;
  const lowered = typeof value === "string" ? value : String(value);
  const lower = lowered.toLowerCase();
  if (valid.includes(lower)) return lower as Anchor;
  throw new ValueError(`${reprOf(typeof value === "string" ? lower : value)} is not a valid Anchor`);
}

/** Extra option keys are plain values keyed by name. */
export type Options = Record<string, unknown>;

/** Metadata given as a plain object or a Map. */
export type MetadataInput = Record<string, unknown> | ReadonlyMap<string, unknown>;

function entriesOf(m: MetadataInput): Array<[string, unknown]> {
  return m instanceof Map ? [...m.entries()] : Object.entries(m);
}

/** True when `x` is a plain options object (not an array, Map, Element or null). */
function isOptions(x: unknown): x is Options {
  return typeof x === "object" && x !== null && !Array.isArray(x) && !(x instanceof Map) && Object.getPrototypeOf(x) === Object.prototype;
}

/** Python `float(x)` for the numbers placement calls accept. */
function num(x: unknown): number {
  return typeof x === "number" ? x : Number(x);
}

// ---------------------------------------------------------------------------
// Constraints
// ---------------------------------------------------------------------------

/** Keys every constraint carries beside its own fields. */
export interface ConstraintInit {
  type?: string;
  /** Who added the constraint (Python `_layout_source`; the dict key `_source` is an alias). */
  layoutSource?: string | null;
  /** True when a group flow layout added it, so it can be replaced on re-layout (Python `_auto_layout`). */
  autoLayout?: boolean;
  [extra: string]: unknown;
}

/** Dict key aliases: Python keys `_source` and `_layout_source` are one field. */
function isSourceKey(key: string): boolean {
  return key === "_source" || key === "_layout_source";
}

function isSet(v: unknown): boolean {
  return v !== null && v !== undefined;
}

/** Structural equality for the values constraints carry (primitives by value, the rest by identity). */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameValue(v, b[i]));
  if (a instanceof Map && b instanceof Map) {
    return a.size === b.size && [...a].every(([k, v]) => b.has(k) && sameValue(v, b.get(k)));
  }
  if (a instanceof Rect && b instanceof Rect) return a.equals(b);
  return false;
}

/**
 * Base class of element positioning constraints. It behaves like the Python
 * `MutableMapping`: use {@link get}, {@link has}, {@link getItem}, {@link setItem},
 * {@link delItem}, {@link keys} and {@link toDict}, with the Python dict keys
 * (`type`, `target`, `_layout_source`, `_source`, `_auto_layout`, ...).
 * The typed subclasses also expose their fields as camelCase properties; the
 * constructor takes one options object (`layoutSource`, `autoLayout`).
 * A field that is `null` counts as absent.
 */
export class Constraint {
  type: string;
  layoutSource: string | null;
  autoLayout: boolean;
  /** Attributes set beyond the typed fields (Python `setattr` on the instance), in insertion order. */
  readonly extras: Map<string, unknown> = new Map();

  /** The typed fields of the subclass, in declaration order (excluding `type`). */
  protected static readonly FIELDS: readonly string[] = [];

  constructor(init: ConstraintInit = {}) {
    this.type = init.type ?? "";
    this.layoutSource = init.layoutSource ?? null;
    this.autoLayout = init.autoLayout ?? false;
    for (const [k, v] of Object.entries(init)) {
      if (k === "type" || k === "layoutSource" || k === "autoLayout" || v === undefined) continue;
      this.setAttr(k, v);
    }
  }

  private fieldNames(): readonly string[] {
    return (this.constructor as typeof Constraint).FIELDS;
  }

  private setAttr(key: string, value: unknown): void {
    if (key === "type") this.type = value as string;
    else if (this.fieldNames().includes(key)) (this as unknown as Options)[key] = value;
    else this.extras.set(key, value);
  }

  private getAttr(key: string): unknown {
    if (key === "type") return this.type;
    if (this.fieldNames().includes(key)) return (this as unknown as Options)[key];
    return this.extras.get(key);
  }

  /** Alias of {@link layoutSource} (Python `_source`). */
  get source(): string | null {
    return this.layoutSource;
  }

  set source(val: string | null) {
    this.layoutSource = val;
  }

  /** The names of the fields that are set, sorted (Python `_present_fields`). */
  private presentFields(): string[] {
    const res = new Set<string>();
    if (isSet(this.type)) res.add("type");
    for (const f of this.fieldNames()) if (isSet((this as unknown as Options)[f])) res.add(f);
    for (const [k, v] of this.extras) if (isSet(v)) res.add(k);
    if (this.layoutSource !== null && this.layoutSource !== undefined) {
      res.add("_layout_source");
      res.add("_source");
    }
    if (this.autoLayout) res.add("_auto_layout");
    return [...res].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  }

  /** `constraint[key]`: throws `KeyError` when the field is not set. */
  getItem(key: string): unknown {
    if (!this.presentFields().includes(key)) throw new KeyError(pyStrRepr(key));
    return this.valueOf(key);
  }

  private valueOf(key: string): unknown {
    if (isSourceKey(key)) return this.layoutSource;
    if (key === "_auto_layout") return this.autoLayout;
    return this.getAttr(key);
  }

  /** `constraint[key] = value`. */
  setItem(key: string, value: unknown): void {
    if (isSourceKey(key)) this.layoutSource = value as string | null;
    else if (key === "_auto_layout") this.autoLayout = Boolean(value);
    else this.setAttr(key, value);
  }

  /** `del constraint[key]`: clears the field; throws `KeyError` when it is not set. */
  delItem(key: string): void {
    if (!this.presentFields().includes(key)) throw new KeyError(pyStrRepr(key));
    if (isSourceKey(key)) this.layoutSource = null;
    else if (key === "_auto_layout") this.autoLayout = false;
    else this.setAttr(key, null);
  }

  /** `key in constraint`. */
  has(key: string): boolean {
    return this.presentFields().includes(key);
  }

  /** The field `key` if it is set on this constraint, else `dflt`. */
  get(key: string, dflt: unknown = null): unknown {
    if (!this.presentFields().includes(key)) return dflt;
    return this.valueOf(key);
  }

  /** The names of the set fields, sorted. */
  keys(): string[] {
    return this.presentFields();
  }

  /** Number of set fields. */
  get size(): number {
    return this.presentFields().length;
  }

  /**
   * Python `==` against a mapping: true when `other` is a Constraint or a
   * Map or object with the same set fields (an `_source` entry is ignored when
   * `other` has `_layout_source`).
   */
  equals(other: unknown): boolean {
    let dOther: Map<string, unknown>;
    if (other instanceof Constraint) dOther = other.toDict();
    else if (other instanceof Map) dOther = new Map(other as Map<string, unknown>);
    else if (isOptions(other)) dOther = new Map(Object.entries(other));
    else return false;
    const dSelf = new Map<string, unknown>();
    for (const k of this.keys()) {
      if (k !== "_source" || !dOther.has("_layout_source")) dSelf.set(k, this.getItem(k));
    }
    return sameValue(dSelf, dOther);
  }

  /** A shallow copy of this constraint. */
  copy(): this {
    const c = Object.assign(Object.create(Object.getPrototypeOf(this) as object) as this, this);
    (c as { extras: Map<string, unknown> }).extras = new Map(this.extras);
    return c;
  }

  /** The set fields as a Map, keys sorted. */
  toDict(): Map<string, unknown> {
    return new Map(this.keys().map((k) => [k, this.getItem(k)] as [string, unknown]));
  }

  /** Rebuild the matching Constraint subclass from a dict produced by {@link toDict} (keyed by `type`). */
  static fromDict(data: MetadataInput): Constraint {
    const d = data instanceof Map ? (data as ReadonlyMap<string, unknown>) : new Map(Object.entries(data));
    const need = (k: string): unknown => {
      if (!d.has(k)) throw new KeyError(pyStrRepr(k));
      return d.get(k);
    };
    const opt = (k: string, dflt: unknown): unknown => (d.has(k) && d.get(k) !== undefined ? d.get(k) : dflt);
    const ctype = d.get("type") as string | null | undefined;
    const source = ((d.get("_layout_source") || d.get("_source")) as string | undefined) ?? null;
    const auto = Boolean(d.get("_auto_layout") ?? false);
    const common = { layoutSource: source, autoLayout: auto };
    if (ctype === "absolute") {
      return new AbsoluteConstraint({
        x: num(need("x")),
        y: num(need("y")),
        anchor: opt("anchor", Anchor.TOP_LEFT) as Anchor | string,
        type: "absolute",
        ...common,
      });
    } else if (ctype === "relative_dir") {
      return new RelativeConstraint({
        target: need("target"),
        direction: need("direction") as string,
        margin: num(opt("margin", 20.0)),
        align: opt("align", "center") as string,
        type: "relative_dir",
        ...common,
      });
    } else if (ctype === "align") {
      return new AlignConstraint({
        target: need("target"),
        align: opt("align", "center") as string,
        axis: opt("axis", "horizontal") as string,
        type: "align",
        ...common,
      });
    } else if (ctype === "inside") {
      return new InsideConstraint({
        target: need("target"),
        anchor: opt("anchor", Anchor.CENTER) as Anchor | string,
        dx: num(opt("dx", 0.0)),
        dy: num(opt("dy", 0.0)),
        type: "inside",
        ...common,
      });
    } else if (ctype === "span") {
      return new SpanConstraint({
        target: need("target"),
        other: d.get("other") ?? null,
        side: opt("side", "right") as string,
        gap: num(opt("gap", 8.0)),
        type: "span",
        ...common,
      });
    }
    const c = new Constraint({ type: ctype || "unknown", ...common });
    for (const [k, v] of d) {
      if (!["type", "_layout_source", "_source", "_auto_layout"].includes(k)) c.setItem(k, v);
    }
    return c;
  }
}

/** Options of {@link AbsoluteConstraint}. */
export interface AbsoluteConstraintInit extends ConstraintInit {
  x?: number;
  y?: number;
  anchor?: Anchor | string;
}

/** Position element absolutely with an anchor point. */
export class AbsoluteConstraint extends Constraint {
  protected static override readonly FIELDS: readonly string[] = ["x", "y", "anchor"];
  x: number;
  y: number;
  anchor: Anchor | string;

  constructor(init: AbsoluteConstraintInit = {}) {
    super({ type: "absolute", ...withoutKeys(init, ["x", "y", "anchor"]) });
    this.x = init.x ?? 0.0;
    this.y = init.y ?? 0.0;
    this.anchor = init.anchor ?? Anchor.TOP_LEFT;
  }
}

/** Options of {@link RelativeConstraint}. */
export interface RelativeConstraintInit extends ConstraintInit {
  target?: unknown;
  direction?: string;
  margin?: number;
  align?: string;
}

/** Position element relative to a target element in a specified direction. */
export class RelativeConstraint extends Constraint {
  protected static override readonly FIELDS: readonly string[] = ["target", "direction", "margin", "align"];
  target: unknown;
  direction: string;
  margin: number;
  align: string;

  constructor(init: RelativeConstraintInit = {}) {
    super({ type: "relative_dir", ...withoutKeys(init, ["target", "direction", "margin", "align"]) });
    this.target = init.target ?? null;
    this.direction = init.direction ?? "right";
    this.margin = init.margin ?? 20.0;
    this.align = init.align ?? "center";
  }
}

/** Options of {@link AlignConstraint}. */
export interface AlignConstraintInit extends ConstraintInit {
  target?: unknown;
  align?: string;
  axis?: string;
}

/** Align element relative to a target element along an axis. */
export class AlignConstraint extends Constraint {
  protected static override readonly FIELDS: readonly string[] = ["target", "align", "axis"];
  target: unknown;
  align: string;
  axis: string;

  constructor(init: AlignConstraintInit = {}) {
    super({ type: "align", ...withoutKeys(init, ["target", "align", "axis"]) });
    this.target = init.target ?? null;
    this.align = init.align ?? "center";
    this.axis = init.axis ?? "horizontal";
  }
}

/** Options of {@link InsideConstraint}. */
export interface InsideConstraintInit extends ConstraintInit {
  target?: unknown;
  anchor?: Anchor | string;
  dx?: number;
  dy?: number;
}

/** Pin an anchor of the element to the same anchor of `target`, plus an offset. */
export class InsideConstraint extends Constraint {
  protected static override readonly FIELDS: readonly string[] = ["target", "anchor", "dx", "dy"];
  target: unknown;
  anchor: Anchor | string;
  dx: number;
  dy: number;

  constructor(init: InsideConstraintInit = {}) {
    super({ type: "inside", ...withoutKeys(init, ["target", "anchor", "dx", "dy"]) });
    this.target = init.target ?? null;
    this.anchor = init.anchor ?? Anchor.CENTER;
    this.dx = init.dx ?? 0.0;
    this.dy = init.dy ?? 0.0;
  }
}

/** Options of {@link SpanConstraint}. */
export interface SpanConstraintInit extends ConstraintInit {
  target?: unknown;
  other?: unknown;
  side?: string;
  gap?: number;
}

/** Sit beside `target` .. `other` on `side`, as long as the pair is. */
export class SpanConstraint extends Constraint {
  protected static override readonly FIELDS: readonly string[] = ["target", "other", "side", "gap"];
  target: unknown;
  other: unknown;
  side: string;
  gap: number;

  constructor(init: SpanConstraintInit = {}) {
    super({ type: "span", ...withoutKeys(init, ["target", "other", "side", "gap"]) });
    this.target = init.target ?? null;
    this.other = init.other ?? null;
    this.side = init.side ?? "right";
    this.gap = init.gap ?? 8.0;
  }
}

/** `obj` without the listed keys (the typed fields a subclass assigns itself); unknown keys stay as extras. */
function withoutKeys(obj: Options, keys: readonly string[]): Options {
  const out: Options = {};
  for (const [k, v] of Object.entries(obj)) if (!keys.includes(k)) out[k] = v;
  return out;
}

/** Constraint types that place an element from the position of others. */
export const DEPENDENT_TYPES: readonly string[] = ["relative_dir", "align", "inside", "span"];

/** The elements a dependent constraint reads its position from. */
export function constraintTargets(c: Constraint): unknown[] {
  const out: unknown[] = [c.getItem("target")];
  if (c.getItem("type") === "span" && c.get("other") !== null && c.get("other") !== undefined) out.push(c.get("other"));
  return out;
}

const SIDES: ReadonlyMap<string, string> = new Map([
  ["right", "east"],
  ["left", "west"],
  ["top", "north"],
  ["bottom", "south"],
  ["east", "east"],
  ["west", "west"],
  ["north", "north"],
  ["south", "south"],
  ["e", "east"],
  ["w", "west"],
  ["n", "north"],
  ["s", "south"],
]);

/** `"north" | "south" | "east" | "west"` for a side given by any of its names. */
export function sideName(side: unknown): string {
  const key = String(side).toLowerCase();
  const name = SIDES.get(key);
  if (name === undefined) {
    throw new ValueError(`side must be one of left, right, top, bottom, got ${reprOf(side)}`);
  }
  return name;
}

/** Coerce a constraint dict or object into a typed Constraint. */
export function toConstraint(c: Constraint | MetadataInput): Constraint {
  if (c instanceof Constraint) return c;
  if (c instanceof Map || isOptions(c)) return Constraint.fromDict(c);
  throw new TypeError_(`Expected Constraint or dict, got ${pyTypeName(c)}`);
}

// ---------------------------------------------------------------------------
// Connecting (the Python `>>` operator)
// ---------------------------------------------------------------------------

/** What elements need of the active diagram: `connect(source, target, options)`. */
export interface DiagramLike {
  connect(source: unknown, target: unknown, options?: Options): unknown;
}

export type EdgeFactory = (source: unknown, target: unknown, options?: Options) => unknown;
let edgeFactory: EdgeFactory | null = null;

/**
 * Register what to call when `to`/`from` run with no active diagram (Python
 * constructs `connections.Edge(source, target)`). `connections.ts` registers it,
 * which keeps this module free of an import cycle.
 */
export function setEdgeFactory(factory: EdgeFactory | null): void {
  edgeFactory = factory;
}

function connectVia(diag: DiagramLike | null, source: unknown, target: unknown, options?: Options): void {
  if (diag !== null) {
    diag.connect(source, target, options);
  } else {
    if (edgeFactory === null) throw new Error("no active diagram and no edge factory registered");
    edgeFactory(source, target, options);
  }
}

/** A point on one side of an element: `box.anchor("right", 0.25)`. */
export class AnchorRef {
  readonly element: Element;
  readonly side: string;
  readonly fraction: number;

  /**
   * `fraction` runs from 0 to 1 along the side, top to bottom on the left and
   * right sides and left to right on the top and bottom. Use it as either end
   * of an edge. `side` accepts left/right/top/bottom, the compass names or n/e/s/w.
   */
  constructor(element: Element, side: string, fraction: number = 0.5) {
    this.element = element;
    this.side = sideName(side);
    this.fraction = fraction;
    if (!(0.0 <= num(fraction) && num(fraction) <= 1.0)) {
      throw new ValueError(`anchor fraction must be between 0 and 1, got ${reprOf(fraction)}`);
    }
    Object.freeze(this);
  }

  /** Where the anchor is, for the element's current bounds. */
  get point(): Point {
    const b = this.element.bounds;
    const f = num(this.fraction);
    if (this.side === "east") return new Point(b.right, b.top + f * b.height);
    if (this.side === "west") return new Point(b.left, b.top + f * b.height);
    if (this.side === "north") return new Point(b.left + f * b.width, b.top);
    return new Point(b.left + f * b.width, b.bottom);
  }

  /** Connect this anchor to each target (Python `anchor >> target`); returns `target`. */
  to<T extends unknown>(target: T, options?: Options): T {
    const diag = this.element.findDiagram();
    for (const t of Array.isArray(target) ? target : [target]) connectVia(diag, this, t, options);
    return target;
  }

  /** Connect each source to this anchor (Python `source >> anchor`); returns this. */
  from(source: unknown, options?: Options): this {
    const diag = this.element.findDiagram();
    for (const s of Array.isArray(source) ? source : [source]) connectVia(diag, s, this, options);
    return this;
  }
}

// ---------------------------------------------------------------------------
// Element
// ---------------------------------------------------------------------------

/** Options of {@link Element}; any other key is stored in `metadata`. */
export interface ElementOptions {
  width?: number | string;
  height?: number | string;
  metadata?: MetadataInput | null;
  style?: Style | null;
  /** Paint order. Below zero is drawn under the edges; otherwise higher is on top. */
  z?: number;
  /** Overrides the class default of {@link Element.obstacle}. */
  obstacle?: boolean | null;
  [extraMetadata: string]: unknown;
}

const ELEMENT_KEYS = ["width", "height", "metadata", "style", "z", "obstacle"] as const;

/** Resolve the `(widthOrOptions, height, options)` tail every sized constructor shares. */
function sizeArgs(
  w: number | string | Options | undefined | null,
  h: number | string | undefined | null,
  opts: Options | undefined,
  dw: number,
  dh: number,
): { width: number | string; height: number | string; options: Options } {
  let options: Options;
  let width: number | string | undefined | null;
  if (isOptions(w)) {
    options = w;
    width = undefined;
  } else {
    options = opts ?? {};
    width = w as number | string | undefined | null;
  }
  return {
    width: width ?? (options["width"] as number | string | undefined) ?? dw,
    height: h ?? (options["height"] as number | string | undefined) ?? dh,
    options,
  };
}

/** Base class for all diagram elements. */
export class Element {
  /** Edges route around it, and the audit counts lines and badges over it. Override with `static override obstacle`. */
  static obstacle = true;
  /** Drawing aid rather than a component: left out of the bill of materials. */
  static annotation = false;
  /** Placed by the layout after everything else (a caption), not by auto-layout. */
  static floating = false;
  /** Positions itself (a {@link Junction}); the layout leaves it where it is. */
  static selfPlaced = false;

  id: string;
  label: string;
  /** How this element is drawn, over the theme and enclosing groups. */
  style: Style | null;
  /** Paint order. Below zero is drawn under the edges; otherwise higher is on top. */
  z: number;
  obstacle: boolean;
  annotation: boolean;
  floating: boolean;
  selfPlaced: boolean;
  width: number;
  height: number;
  bounds: Rect;
  parent: Element | null = null;
  /** Free-form data; unknown constructor options land here, in insertion order. */
  metadata: Map<string, unknown>;
  constraints: Constraint[] = [];
  /** The diagram that owns this element (Python `_diagram`). */
  diagram: DiagramLike | null = null;
  explicitId = true;

  /**
   * @param id Unique id.
   * @param label Display label.
   * @param width Width in px or with a unit (`"4cm"`); may instead be the options object. Default 120.
   * @param height Height; default 60.
   * @param options See {@link ElementOptions}. Unknown keys become metadata.
   */
  constructor(
    id: string,
    label: string,
    width?: number | string | ElementOptions | null,
    height?: number | string | null,
    options?: ElementOptions,
  ) {
    const a = sizeArgs(width, height, options, 120.0, 60.0);
    const o = a.options;
    const cls = this.constructor as typeof Element;
    this.id = id;
    this.label = label;
    this.style = (o["style"] as Style | null | undefined) ?? null;
    this.z = num(o["z"] ?? 0.0);
    this.obstacle = cls.obstacle;
    this.annotation = cls.annotation;
    this.floating = cls.floating;
    this.selfPlaced = cls.selfPlaced;
    if (o["obstacle"] !== null && o["obstacle"] !== undefined) this.obstacle = Boolean(o["obstacle"]);
    this.width = toPx(a.width);
    this.height = toPx(a.height);
    this.bounds = new Rect(0.0, 0.0, this.width, this.height);
    this.metadata = new Map();
    const md = o["metadata"] as MetadataInput | null | undefined;
    if (md !== null && md !== undefined) for (const [k, v] of entriesOf(md)) this.metadata.set(k, v);
    for (const [k, v] of Object.entries(o)) {
      if ((ELEMENT_KEYS as readonly string[]).includes(k) || v === undefined) continue;
      this.metadata.set(k, v);
    }
  }

  /** A point `fraction` of the way along `side`, to attach an edge to. */
  anchor(side: string, fraction: number = 0.5): AnchorRef {
    return new AnchorRef(this, side, fraction);
  }

  /** Recompute any size the element derives from its own content. */
  prepare(): void {}

  /** Drawing items for an element that draws itself; `null` for ordinary shapes. */
  draw(_style: Style, _theme: unknown): DrawItem[] | null {
    return null;
  }

  /** Translate element bounds by delta (dx, dy). */
  translate(dx: number, dy: number): void {
    this.bounds = new Rect(this.bounds.x + num(dx), this.bounds.y + num(dy), this.bounds.width, this.bounds.height);
  }

  /** Clear all positioning constraints from this element. */
  clearConstraints(): this {
    this.constraints.length = 0;
    return this;
  }

  /** Find the active Diagram instance for this element (Python `_find_diagram`). */
  findDiagram(other: unknown = null): DiagramLike | null {
    if (this.diagram !== null && this.diagram !== undefined) return this.diagram;
    const od = (other as { diagram?: DiagramLike | null } | null)?.diagram;
    if (od !== null && od !== undefined) return od;
    return context.current<DiagramLike>();
  }

  /**
   * Connect this element to `target` (Python `self >> target`); `target` may be
   * an element, an {@link AnchorRef} or an array of elements. Returns `target`.
   * `options` are the edge options (label, style, ...), passed to `diagram.connect`.
   */
  to<T extends Element | AnchorRef | readonly Element[]>(target: T, options?: Options): T {
    const diag = this.findDiagram(target);
    if (Array.isArray(target)) {
      // Validate all targets before initiating connections.
      for (const t of target) {
        if (!(t instanceof Element)) throw new TypeError_(`Target must be Element, got ${pyTypeName(t)}`);
      }
      for (const t of target) connectVia(diag, this, t, options);
      return target;
    }
    if (target instanceof Element || target instanceof AnchorRef) {
      connectVia(diag, this, target, options);
      return target;
    }
    throw new TypeError_(`unsupported operand type(s) for >>: '${pyTypeName(this)}' and '${pyTypeName(target)}'`);
  }

  /** Fan-in (Python `[s1, s2] >> self`): connect each source to this element. Returns this. */
  from(source: Element | readonly Element[], options?: Options): this {
    if (Array.isArray(source)) {
      for (const s of source) {
        if (!(s instanceof Element)) throw new TypeError_(`Source must be Element, got ${pyTypeName(s)}`);
      }
      for (const s of source) connectVia(this.findDiagram(s), s, this, options);
      return this;
    }
    if (source instanceof Element) {
      connectVia(this.findDiagram(source), source, this, options);
      return this;
    }
    throw new TypeError_(`unsupported operand type(s) for >>: '${pyTypeName(source)}' and '${pyTypeName(this)}'`);
  }
}

// ---------------------------------------------------------------------------
// Shape
// ---------------------------------------------------------------------------

/** Options of {@link Shape}; unknown keys become metadata. */
export interface ShapeOptions extends ElementOptions {
  kind?: string;
  icon?: string | null;
  labelPosition?: string;
  /** Grow the shape when its inside label cannot fit. `null` follows the diagram's `fitLabels`; `false` keeps the size. */
  fitLabel?: boolean | null;
}

/** Keyword options of the relative placement methods. */
export interface PlaceOptions {
  margin?: number;
  align?: string;
}

/** Options of `alignWith`. */
export interface AlignOptions {
  align?: string;
  axis?: string;
}

const SHAPE_KEYS = ["kind", "icon", "labelPosition", "fitLabel"] as const;

function placeArgs(
  marginOrOpts: number | PlaceOptions | undefined,
  align: string | undefined,
  dm: number,
  da: string,
): [number, string] {
  if (isOptions(marginOrOpts)) {
    const o = marginOrOpts as PlaceOptions;
    return [num(o.margin ?? dm), o.align ?? align ?? da];
  }
  return [num(marginOrOpts ?? dm), align ?? da];
}

function alignArgs(alignOrOpts: string | AlignOptions | undefined, axis: string | undefined): [string, string] {
  if (isOptions(alignOrOpts)) {
    return [(alignOrOpts as AlignOptions).align ?? "center", (alignOrOpts as AlignOptions).axis ?? axis ?? "horizontal"];
  }
  return [(alignOrOpts as string | undefined) ?? "center", axis ?? "horizontal"];
}

function anchorArg(anchorOrOpts: Anchor | string | { anchor?: Anchor | string } | undefined): Anchor | string {
  if (isOptions(anchorOrOpts)) return (anchorOrOpts as { anchor?: Anchor | string }).anchor ?? Anchor.TOP_LEFT;
  return (anchorOrOpts as Anchor | string | undefined) ?? Anchor.TOP_LEFT;
}

/** Visual shape element with absolute or relative positioning constraints. */
export class Shape extends Element {
  kind: string;
  icon: string | null;
  labelPosition: string;
  /** Grow the shape when its inside label cannot fit. `null` follows the diagram's `fitLabels`; `false` keeps the size as given. */
  fitLabel: boolean | null;
  /** Shapes placed inside this one with `inside()`; they move with it. */
  children: Shape[] = [];

  /**
   * @param id Unique id.
   * @param label Display label.
   * @param width Width (default 120); may instead be the options object.
   * @param height Height (default 60).
   * @param options {@link ShapeOptions}. Keys other than the known ones (`kind`, `icon`,
   *   `labelPosition`, `fitLabel`, `metadata`, `style`, `z`, `obstacle`, `width`, `height`)
   *   are stored in `metadata` verbatim, in order, after the keys of `options.metadata`.
   */
  constructor(
    id: string,
    label: string,
    width?: number | string | ShapeOptions | null,
    height?: number | string | null,
    options?: ShapeOptions,
  ) {
    const a = sizeArgs(width, height, options, 120.0, 60.0);
    const rest = withoutKeys(a.options, SHAPE_KEYS);
    super(id, label, a.width, a.height, rest as ElementOptions);
    const o = a.options;
    this.kind = (o["kind"] as string | undefined) ?? "box";
    this.icon = (o["icon"] as string | null | undefined) ?? null;
    this.labelPosition = (o["labelPosition"] as string | undefined) ?? "auto";
    this.fitLabel = (o["fitLabel"] as boolean | null | undefined) ?? null;
  }

  /** Move this shape and all its children by (dx, dy) px. */
  override translate(dx: number, dy: number): void {
    super.translate(dx, dy);
    for (const child of this.children) child.translate(dx, dy);
  }

  /**
   * Nest this shape in `container`, pinning `anchor` of both together.
   *
   * `inside(box)` centres it; `inside(box, "top_left", 10, 10)` puts it
   * 10 px in from the corner. The shape then moves with its container and
   * edges to it may cross the container's outline.
   */
  inside(
    container: Shape,
    anchor: Anchor | string | { anchor?: Anchor | string; dx?: number | string; dy?: number | string } = Anchor.CENTER,
    dx: number | string = 0.0,
    dy: number | string = 0.0,
  ): this {
    if (isOptions(anchor)) {
      const o = anchor as { anchor?: Anchor | string; dx?: number | string; dy?: number | string };
      return this.inside(container, o.anchor ?? Anchor.CENTER, o.dx ?? dx, o.dy ?? dy);
    }
    if (container === this || ancestry(container).includes(this)) {
      throw new ValueError(`cannot nest '${this.id}' inside itself`);
    }
    if (!(container instanceof Shape)) {
      throw new TypeError_(`container must be a Shape, got ${pyTypeName(container)}`);
    }
    const old = this.parent as { children?: unknown[] } | null;
    if (old !== null && Array.isArray(old.children)) {
      const i = old.children.indexOf(this);
      if (i >= 0) old.children.splice(i, 1);
    }
    this.parent = container;
    container.children.push(this);
    this.constraints.push(new InsideConstraint({ target: container, anchor, dx: toPx(dx), dy: toPx(dy) }));
    return this;
  }

  /** Position element absolutely with an anchor point. `anchor` may be given as `{ anchor }`. */
  at(x: number | string, y: number | string, anchor?: Anchor | string | { anchor?: Anchor | string }): this {
    const anc = anchorArg(anchor);
    const px = toPx(x);
    const py = toPx(y);
    this.constraints.push(new AbsoluteConstraint({ x: px, y: py, anchor: anc }));
    const anchorEnum = typeof anc === "string" ? anchorFrom(anc) : anc;
    const offset = new Rect(0.0, 0.0, this.bounds.width, this.bounds.height).getAnchor(anchorEnum);
    this.translate(px - offset.x - this.bounds.x, py - offset.y - this.bounds.y);
    return this;
  }

  /** Position element to the right of another element. */
  rightOf(other: Element, margin?: number | PlaceOptions, align?: string): this {
    const [m, al] = placeArgs(margin, align, 20.0, "center");
    this.constraints.push(new RelativeConstraint({ target: other, direction: "right", margin: m, align: al }));
    return this;
  }

  /** Position element to the left of another element. */
  leftOf(other: Element, margin?: number | PlaceOptions, align?: string): this {
    const [m, al] = placeArgs(margin, align, 20.0, "center");
    this.constraints.push(new RelativeConstraint({ target: other, direction: "left", margin: m, align: al }));
    return this;
  }

  /** Position element below another element. */
  below(other: Element, margin?: number | PlaceOptions, align?: string): this {
    const [m, al] = placeArgs(margin, align, 20.0, "center");
    this.constraints.push(new RelativeConstraint({ target: other, direction: "below", margin: m, align: al }));
    return this;
  }

  /** Position element above another element. */
  above(other: Element, margin?: number | PlaceOptions, align?: string): this {
    const [m, al] = placeArgs(margin, align, 20.0, "center");
    this.constraints.push(new RelativeConstraint({ target: other, direction: "above", margin: m, align: al }));
    return this;
  }

  /** Align element relative to another element. */
  alignWith(other: Element, align?: string | AlignOptions, axis?: string): this {
    const [al, ax] = alignArgs(align, axis);
    this.constraints.push(new AlignConstraint({ target: other, align: al, axis: ax }));
    return this;
  }

  /** Clear existing constraints and relocate element absolutely. */
  moveTo(x: number | string, y: number | string, anchor?: Anchor | string | { anchor?: Anchor | string }): this {
    this.clearConstraints();
    return this.at(x, y, anchor);
  }

  /**
   * Stamp out an independent copy of this shape from a template. `newId` (or
   * `overrides.id`, else `"<id>_clone"`) names it. `overrides` may replace
   * `label`, `width`, `height`, `kind`, `icon`, `labelPosition`, `fitLabel`,
   * `style`, merge into `metadata`, and carry further options (`z`,
   * `obstacle`, extra metadata keys) to the new {@link Shape}.
   */
  clone(newId?: string | null, overrides: ShapeOptions & { id?: string; label?: string } = {}): Shape {
    const ov: Options = { ...overrides };
    const pop = (key: string, dflt: unknown): unknown => {
      const has = key in ov && ov[key] !== undefined;
      const v = has ? ov[key] : dflt;
      delete ov[key];
      return v;
    };
    // Python short-circuits: an `id` override survives (and then clashes with the
    // `id` keyword of the new Shape) when `newId` is given.
    if (newId && "id" in ov && ov["id"] !== undefined) {
      throw new TypeError_("Shape() got multiple values for keyword argument 'id'");
    }
    const popId = pop("id", null) as string | null;
    const cloneId = newId || popId || `${this.id}_clone`;
    const label = pop("label", this.label) as string;
    const width = pop("width", this.width) as number | string;
    const height = pop("height", this.height) as number | string;
    const kind = pop("kind", this.kind) as string;
    const icon = pop("icon", this.icon) as string | null;
    const metadata = new Map(this.metadata);
    const md = pop("metadata", null) as MetadataInput | null;
    if (md !== null) for (const [k, v] of entriesOf(md)) metadata.set(k, v);
    const labelPosition = pop("labelPosition", this.labelPosition) as string;
    const fitLabel = pop("fitLabel", this.fitLabel) as boolean | null;
    const style = pop("style", this.style) as Style | null;
    return new Shape(cloneId, label, width, height, {
      kind,
      icon,
      metadata,
      labelPosition,
      fitLabel,
      style,
      ...ov,
    });
  }
}

/** Enclosing elements of `element`, nearest first (stops at a cycle). */
export function ancestry(element: unknown): Element[] {
  const chain: Element[] = [];
  let cur = (element as { parent?: Element | null } | null)?.parent ?? null;
  while (cur !== null && !chain.includes(cur)) {
    chain.push(cur);
    cur = cur.parent ?? null;
  }
  return chain;
}

// ---------------------------------------------------------------------------
// Junction
// ---------------------------------------------------------------------------

/** Options of {@link Junction}; other keys are passed to {@link Shape}. */
export interface JunctionOptions extends ShapeOptions {
  dot?: boolean;
  radius?: number;
}

/** A point edges can start, end or meet at; optionally drawn as a dot. */
export class Junction extends Shape {
  static override obstacle = false;
  static override annotation = true;
  static override selfPlaced = true;

  dot: boolean;
  radius: number;

  constructor(id: string = "point", x: number | string = 0.0, y: number | string = 0.0, options: JunctionOptions = {}) {
    const rest = withoutKeys(options, ["dot", "radius", "kind", "fitLabel", "width", "height"]);
    super(id, "", 0.0, 0.0, { ...rest, kind: "point", fitLabel: false } as ShapeOptions);
    this.dot = Boolean(options.dot ?? false);
    this.radius = num(options.radius ?? 2.5);
    this.bounds = new Rect(toPx(x), toPx(y), 0.0, 0.0);
  }

  /** Draw the junction dot (nothing if `dot` is false), filled with its style fill or the theme edge colour. */
  override draw(_style: Style, theme: unknown): DrawItem[] {
    if (!this.dot) return [];
    const own: string | null = this.style !== null && this.style.fill ? this.style.fill : null;
    const color: string = own || (theme as { edgeColor: string }).edgeColor;
    return [new PathItem(ellipse(this.bounds.x, this.bounds.y, this.radius), { fill: color })];
  }
}
