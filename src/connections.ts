/**
 * Connections between elements: `Edge`, its ports, routing strategies and arrow options.
 *
 * `new Edge(source, target, options)` takes the Python keyword arguments as one
 * trailing options object with camelCase keys (`label`, `color`, `style`,
 * `sourcePort`, `targetPort`, `arrowHead`, `arrowTail`, `routing`,
 * `cornerRadius`, `arcRadius`, `clearance`, `manualWaypoints`, `metadata`, `width`,
 * `head`, `tail`, `arrowSize`, `twoWay`, `via`, `trunk`, `ellipsis`, `z`). An unknown key
 * throws `TypeError`, as Python does.
 *
 * The layout state Python keeps in `_resolved_path`, `_resolved_style`,
 * `_label_anchor`, `_label_wrap` and `_label_owner` is public here, without the
 * underscore: `resolvedPath`, `resolvedStyle`, `labelAnchor`, `labelWrap`, `labelOwner`.
 */
import { ARROW_STYLES } from "./drawing.js";
import { AnchorRef, Element, Junction, setEdgeFactory } from "./elements.js";
import type { MetadataInput } from "./elements.js";
import { TypeError_, ValueError } from "./errors.js";
import { Anchor, PathKind, Point, RoutedPath, pyFloat, pyStrRepr, toPx } from "./geometry.js";
import { pyRepr } from "./py/format.js";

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

/** Python `repr(x)` for a value an error message quotes. A whole number prints as an int. */
function reprAny(x: unknown): string {
  if (x === null || x === undefined) return "None";
  if (typeof x === "boolean") return x ? "True" : "False";
  if (typeof x === "string") return pyStrRepr(x);
  if (typeof x === "number") return Number.isInteger(x) && !Object.is(x, -0) ? String(x) : pyRepr(x);
  if (Array.isArray(x)) return x.length === 1 ? `(${reprAny(x[0])},)` : `(${x.map(reprAny).join(", ")})`;
  return String(x);
}

/** Python `float(x)` for what a validator may be handed; throws `ValueError`/`TypeError` like Python. */
function pyFloatOf(x: unknown): number {
  if (typeof x === "number") return x;
  if (typeof x === "boolean") return x ? 1.0 : 0.0;
  if (typeof x === "string") return pyFloat(x);
  throw new TypeError_(`float() argument must be a string or a real number, not '${pyTypeName(x)}'`);
}

/** Connection port locations on an element's bounding box. */
export const Port = {
  NORTH: "north",
  SOUTH: "south",
  EAST: "east",
  WEST: "west",
} as const;
export type Port = (typeof Port)[keyof typeof Port];

/** Map a port location to the geometry anchor (Python `Port.to_anchor`). */
export function portToAnchor(port: Port): Anchor {
  const mapping: Record<Port, Anchor> = {
    north: Anchor.TOP_CENTER,
    south: Anchor.BOTTOM_CENTER,
    east: Anchor.RIGHT_CENTER,
    west: Anchor.LEFT_CENTER,
  };
  return mapping[port];
}

/** Routing strategy for edges. */
export const Routing = {
  DIRECT: "direct",
  ORTHOGONAL: "orthogonal",
  CURVE: "curve",
  /** A smooth curve through the edge's `via` points. */
  SPLINE: "spline",
} as const;
export type Routing = (typeof Routing)[keyof typeof Routing];

const ENUMS = { Port, Routing } as const;

/**
 * Coerce a string (or an enum value) to the expected enum value: exact match
 * first, then the lower-cased string, whose failure names the lower-cased text.
 */
function coerceEnum<K extends keyof typeof ENUMS>(
  val: unknown,
  enumName: K,
  name: string,
  allowNone: true,
): (typeof ENUMS)[K][keyof (typeof ENUMS)[K]] | null;
function coerceEnum<K extends keyof typeof ENUMS>(
  val: unknown,
  enumName: K,
  name: string,
  allowNone?: false,
): (typeof ENUMS)[K][keyof (typeof ENUMS)[K]];
function coerceEnum(val: unknown, enumName: keyof typeof ENUMS, name: string, allowNone = false): string | null {
  if (val === null || val === undefined) {
    if (allowNone) return null;
    throw new TypeError_(`${name} cannot be None`);
  }
  if (typeof val === "string") {
    const values = Object.values(ENUMS[enumName]) as string[];
    if (values.includes(val)) return val;
    const lower = val.toLowerCase();
    if (values.includes(lower)) return lower;
    throw new ValueError(`${pyStrRepr(lower)} is not a valid ${enumName}`);
  }
  throw new TypeError_(`${name} must be ${enumName} or str, got ${pyTypeName(val)}`);
}

/** Resolved edge style: effective routing strategy, corner radius and obstacle clearance (both in px). */
export class EdgeStyle {
  constructor(
    readonly routing: Routing,
    readonly cornerRadius: number,
    readonly clearance: number,
  ) {
    Object.freeze(this);
  }
}

function asPoint(value: unknown): Point | null {
  if (value instanceof Point) return value;
  if (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((v) => typeof v === "number" || typeof v === "string")
  ) {
    return new Point(toPx(value[0] as number | string), toPx(value[1] as number | string));
  }
  return null;
}

/**
 * An edge end as `[element, port, fraction along that side]`.
 *
 * An end may be an element, a point on its side (`box.anchor("right", 0.25)`)
 * or a bare point, which becomes an invisible `Junction`.
 */
function endpoint(value: unknown, name: string): [Element, Port | null, number | null] {
  if (value instanceof AnchorRef) {
    if (!(value.element instanceof Element)) throw new TypeError_(`${name} anchor must be on an Element`);
    return [value.element, coerceEnum(value.side, "Port", "port"), Number(value.fraction)];
  }
  const point = asPoint(value);
  if (point !== null) return [new Junction("point", point.x, point.y), null, null];
  if (!(value instanceof Element)) {
    throw new TypeError_(`${name} must be an Element instance, got ${pyTypeName(value)}`);
  }
  return [value, null, null];
}

/** Options of {@link Edge}. */
export interface EdgeOptions {
  label?: string;
  color?: string | null;
  /** Line style: `"solid"`, `"dashed"` and so on. */
  style?: string;
  sourcePort?: Port | string | null;
  targetPort?: Port | string | null;
  arrowHead?: boolean;
  arrowTail?: boolean;
  routing?: Routing | string | null;
  cornerRadius?: number | null;
  arcRadius?: number | null;
  clearance?: number | null;
  manualWaypoints?: readonly Point[] | null;
  metadata?: MetadataInput | null;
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

const EDGE_KEYS: readonly string[] = [
  "label", "color", "style", "sourcePort", "targetPort", "arrowHead", "arrowTail", "routing", "cornerRadius",
  "arcRadius", "clearance", "manualWaypoints", "metadata", "width", "head", "tail", "arrowSize", "twoWay", "via",
  "trunk", "ellipsis", "z",
];

/** Python truthiness of a value the options may hold. */
function truthy(v: unknown): boolean {
  if (v === null || v === undefined || v === false || v === 0 || v === "") return false;
  if (Array.isArray(v)) return v.length > 0;
  if (v instanceof Map) return v.size > 0;
  return true;
}

function tupleRepr(items: readonly string[]): string {
  return `(${items.map(pyStrRepr).join(", ")})`;
}

/** Connection between source and target elements with port anchors and routing style. */
export class Edge {
  source: Element;
  target: Element;
  label: string;
  color: string | null;
  /** Line style: `"solid"`, `"dashed"` and so on. */
  style: string;
  sourcePort: Port | null;
  targetPort: Port | null;
  /** Where along its side each end attaches, 0 to 1; `null` is the layout's choice. */
  sourceAnchor: number | null;
  targetAnchor: number | null;
  /** Stroke weight in pixels; `null` uses the theme's. */
  width: number | null;
  /** Arrowhead shape at the target end. */
  head: string;
  /** Arrowhead shape at the source end. */
  tail: string;
  /** Arrowhead size as a multiple of the default for the stroke weight. */
  arrowSize: number;
  /** Points the line passes through between its ends. */
  via: Point[] | null = null;
  /**
   * Distance from the source port (negative: from the target port) at which
   * the line turns, so edges from one source share a trunk up to there.
   */
  trunk: number | null;
  /** Draw the middle of the line as three dots, for "and so on". */
  ellipsis: boolean;
  /** Above zero the edge is painted over the nodes instead of under them. */
  z: number;
  arrowHead: boolean;
  arrowTail: boolean;
  metadata: Map<string, unknown>;
  manualWaypoints: Point[] | null;
  resolvedPath: RoutedPath | null = null;
  resolvedStyle: EdgeStyle | null = null;
  /** Centre of the label badge, chosen by the layout; `null` means the path midpoint. */
  labelAnchor: Point | null = null;
  /** Text width the badge is wrapped at, when it would not fit unwrapped. */
  labelWrap: number | null = null;
  /** Another edge whose identical badge, on a shared trunk, labels this edge too. */
  labelOwner: Edge | null = null;

  private _routing: Routing | null;
  private _cornerRadius: number | null;
  private _clearance: number | null;

  constructor(source: unknown, target: unknown, options: EdgeOptions = {}) {
    for (const k of Object.keys(options)) {
      if (!EDGE_KEYS.includes(k)) {
        throw new TypeError_(`Edge.__init__() got an unexpected keyword argument ${pyStrRepr(k)}`);
      }
    }
    let sourcePort: Port | string | null = options.sourcePort ?? null;
    let targetPort: Port | string | null = options.targetPort ?? null;
    const [src, srcPort, sourceAnchor] = endpoint(source, "source");
    if (srcPort !== null) sourcePort = srcPort;
    const [tgt, tgtPort, targetAnchor] = endpoint(target, "target");
    if (tgtPort !== null) targetPort = tgtPort;

    this.source = src;
    this.target = tgt;
    this.label = options.label ?? "";
    this.color = options.color ?? null;
    this.style = options.style ?? "solid";

    this.sourcePort = coerceEnum(sourcePort, "Port", "source_port", true);
    this.targetPort = coerceEnum(targetPort, "Port", "target_port", true);
    this.sourceAnchor = sourceAnchor;
    this.targetAnchor = targetAnchor;
    const width = options.width ?? null;
    if (width !== null) {
      const w = pyFloatOf(width);
      if (!(w > 0.0 && Number.isFinite(w))) {
        throw new ValueError(`width must be a positive finite number, got ${reprAny(width)}`);
      }
    }
    this.width = width === null ? null : toPx(width);
    const head = options.head ?? "triangle";
    const tail = options.tail ?? "triangle";
    for (const [name, value] of [["head", head], ["tail", tail]] as const) {
      if (!(ARROW_STYLES as readonly string[]).includes(value)) {
        throw new ValueError(`${name} must be one of ${tupleRepr(ARROW_STYLES)}, got ${pyStrRepr(value)}`);
      }
    }
    this.head = head;
    this.tail = tail;
    const arrowSize = options.arrowSize ?? 1.0;
    if (!(pyFloatOf(arrowSize) > 0.0 && Number.isFinite(pyFloatOf(arrowSize)))) {
      throw new ValueError(`arrow_size must be a positive finite number, got ${reprAny(arrowSize)}`);
    }
    this.arrowSize = pyFloatOf(arrowSize);
    if (truthy(options.via)) {
      this.via = [];
      for (const item of options.via!) {
        const point = asPoint(item);
        if (point === null) throw new TypeError_(`via must be a sequence of points, got ${reprAny(item)}`);
        this.via.push(point);
      }
    }
    this.trunk = options.trunk === null || options.trunk === undefined ? null : toPx(options.trunk);
    this.ellipsis = Boolean(options.ellipsis ?? false);
    this.z = pyFloatOf(options.z ?? 0.0);

    this._routing = coerceEnum(options.routing ?? null, "Routing", "routing", true);

    const effectiveR = options.cornerRadius ?? options.arcRadius ?? null;
    this._cornerRadius = Edge.validateCornerRadius(effectiveR);
    this._clearance = Edge.validateClearance(options.clearance ?? null);

    this.arrowHead = Boolean(options.arrowHead ?? true);
    this.arrowTail = Boolean(options.arrowTail ?? false) || Boolean(options.twoWay ?? false);
    this.metadata = new Map();
    if (truthy(options.metadata)) {
      const md = options.metadata!;
      for (const [k, v] of md instanceof Map ? md.entries() : Object.entries(md)) this.metadata.set(k, v);
    }
    this.manualWaypoints = truthy(options.manualWaypoints) ? [...options.manualWaypoints!] : null;
  }

  /** True when the line or its arrowheads differ from the theme's default. */
  get customArrows(): boolean {
    return (
      this.width !== null ||
      this.arrowSize !== 1.0 ||
      this.ellipsis ||
      (this.arrowHead && this.head !== "triangle") ||
      (this.arrowTail && this.tail !== "triangle")
    );
  }

  /** True when the author laid the line out, so the layout must not move it. */
  get fixedRoute(): boolean {
    return Boolean(truthy(this.manualWaypoints) || truthy(this.via) || this.trunk !== null);
  }

  /** Routing strategy for this edge. */
  get routing(): Routing {
    if (this._routing !== null) return this._routing;
    if (this.resolvedStyle !== null) return this.resolvedStyle.routing;
    if (this.resolvedPath !== null) {
      return this.resolvedPath.kind === PathKind.BEZIER_CHAIN ? Routing.CURVE : Routing.ORTHOGONAL;
    }
    return Routing.ORTHOGONAL;
  }

  /** Set this edge's routing strategy (`Routing` or its string value); `null` inherits the diagram default. */
  set routing(val: Routing | string | null) {
    this._routing = coerceEnum(val, "Routing", "routing", true);
  }

  /** Path waypoints, either from the resolved path or the manual waypoints. */
  get waypoints(): Point[] | null {
    if (this.resolvedPath !== null) return [...this.resolvedPath.points];
    if (this.manualWaypoints !== null) return [...this.manualWaypoints];
    return null;
  }

  /** Set manual waypoints (a point sequence, or `null` to clear) and drop any resolved path. */
  set waypoints(val: readonly Point[] | null) {
    this.manualWaypoints = val !== null ? [...val] : null;
    this.resolvedPath = null;
  }

  /** Validate and coerce a corner radius to a non-negative finite float. */
  static validateCornerRadius(val: unknown): number | null {
    if (val === null || val === undefined) return null;
    const bad = (): ValueError =>
      new ValueError(`corner_radius must be a non-negative finite float, got ${reprAny(val)}`);
    if (typeof val === "boolean" || typeof val === "string") throw bad();
    let r: number;
    try {
      r = pyFloatOf(val);
    } catch {
      throw bad();
    }
    if (r < 0.0 || Number.isNaN(r) || !Number.isFinite(r)) {
      throw new ValueError(`corner_radius must be a non-negative finite float, got ${pyRepr(r)}`);
    }
    return r;
  }

  /** Corner radius for rounded orthogonal fillet bends. */
  get cornerRadius(): number | null {
    if (this._cornerRadius !== null) return this._cornerRadius;
    if (this.resolvedPath !== null) return this.resolvedPath.cornerRadius;
    return null;
  }

  /** Set the corner radius in px; must be a non-negative finite number, `null` inherits. */
  set cornerRadius(val: number | null) {
    this._cornerRadius = Edge.validateCornerRadius(val);
  }

  /** Backward-compatible alias for `cornerRadius`. */
  get arcRadius(): number | null {
    return this.cornerRadius;
  }

  set arcRadius(val: number | null) {
    this._cornerRadius = Edge.validateCornerRadius(val);
  }

  /** Validate and coerce a clearance buffer to a non-negative finite float. */
  static validateClearance(val: unknown): number | null {
    if (val === null || val === undefined) return null;
    const bad = (): ValueError =>
      new ValueError(`clearance must be a non-negative finite float, got ${reprAny(val)}`);
    if (typeof val === "boolean" || typeof val === "string") throw bad();
    let c: number;
    try {
      c = pyFloatOf(val);
    } catch {
      throw bad();
    }
    if (c < 0.0 || Number.isNaN(c) || !Number.isFinite(c)) {
      throw new ValueError(`clearance must be a non-negative finite float, got ${pyRepr(c)}`);
    }
    return c;
  }

  /** Clearance buffer distance (in pixels) maintained from obstacles. */
  get clearance(): number {
    return this._clearance !== null ? this._clearance : 15.0;
  }

  /** Set the obstacle clearance in px; must be a non-negative finite number, `null` inherits. */
  set clearance(val: number | null) {
    this._clearance = Edge.validateClearance(val);
  }
}

// Without an active diagram, `a.to(b)` builds a bare Edge, as Python's `a >> b` does.
setEdgeFactory((source, target, options) => new Edge(source, target, options as EdgeOptions | undefined));

const ids = new WeakMap<object, number>();
let nextId = 1;

/** A stable integer identity for an object, standing in for Python's `id()`. */
export function objectId(obj: object): number {
  let n = ids.get(obj);
  if (n === undefined) {
    n = nextId++;
    ids.set(obj, n);
  }
  return n;
}

/** The `(id(source), id(target))` key of an edge, as a string, for the `links` set of {@link mayShareALine}. */
export function linkKey(source: object, target: object): string {
  return `${objectId(source)},${objectId(target)}`;
}

/**
 * True if drawing `e1` and `e2` along one line misleads nobody.
 *
 * That holds for a fan-out from one source, a fan-in to one target, and a bus
 * on which every source feeds every target, so that the merged line implies
 * only connections that exist. `links` is the set of {@link linkKey} strings
 * of every edge in the diagram.
 */
export function mayShareALine(
  e1: { source: object; target: object },
  e2: { source: object; target: object },
  links: ReadonlySet<string>,
): boolean {
  if (e1.source === e2.source || e1.target === e2.target) return true;
  return links.has(linkKey(e1.source, e2.target)) && links.has(linkKey(e2.source, e1.target));
}


