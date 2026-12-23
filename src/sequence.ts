/**
 * UML sequence diagrams, laid out deterministically and drawn on a Diagram.
 *
 * `SequenceDiagram` records participants and events in time order, then lays
 * them out: one column per participant (in declaration order), one row per event
 * (in call order). Every label is measured with the engine's own text metrics, so
 * columns grow until no label clips or overlaps. The result is ordinary diagram
 * content (shapes, text, paths and edges), so themes, lint, SVG, PNG, PDF, the
 * CLI and the MCP server treat it like any other figure.
 *
 * ```ts
 * const seq = new SequenceDiagram("Checkout", { theme: "iiot_light" });
 * const web = seq.participant("Web");
 * const api = seq.participant("API");
 * const db = seq.participant("Orders DB", { kind: "database" });
 * seq.message(web, api, "POST /orders", { activate: true });
 * seq.loop("until committed", () => {
 *   seq.message(api, db, "INSERT order");
 *   seq.reply(db, api, "ok");
 * });
 * seq.alt("paid", (alt) => {
 *   seq.reply(api, web, "201 Created");
 *   alt.branch("declined");
 *   seq.reply(api, web, "402 Payment Required");
 * });
 * seq.note(api, "idempotent on the order key");
 * const diag = seq.build();   // a Diagram: renderSvg() ...
 * ```
 *
 * Messages: `message` (`style` "solid", "dashed" or "async"), `reply`
 * (dashed, open head; ends the sender's activation), self-calls (`message(a,
 * a, ...)`). Activations: `activate: true` / `deactivate: true` on a message,
 * or `activate(p)` / `deactivate(p)`; nested bars step right. Notes: `note(p,
 * text, {side: "right"|"left"|"over"})`, or over a pair `note([a, b], text)`.
 * Frames: `loop`, `opt`, `alt` (`branch()` starts the next operand),
 * `par`, `critical`, `break_` and the general `frame(kind, ...guards)`. Each
 * frame method takes an optional trailing body callback, the port of Python's
 * `with` block; without one, call `enter()` and `exit()` on the returned Frame.
 */
import { assertSync } from "./sync.js";
import { Diagram } from "./diagram.js";
import type { DiagramOptions } from "./diagram.js";
import { RuntimeError } from "./constraints.js";
import { Shape } from "./elements.js";
import { TypeError_, ValueError } from "./errors.js";
import { pyStrRepr } from "./geometry.js";
import { nodeLabel } from "./labels.js";
import { pyFormatFixed, pyMax, pyMin, pyRepr, pyRound, pySum } from "./py/format.js";
import { Style } from "./style.js";
import { TextStyle, measure } from "./text/rich.js";

/** Participant header kinds. */
export const KINDS: readonly string[] = ["participant", "actor", "database"];
/** Message line styles: solid with a filled head, dashed (a return), async (open head). */
export const MESSAGE_STYLES: readonly string[] = ["solid", "dashed", "async"];
export const NOTE_SIDES: readonly string[] = ["right", "left", "over"];
/** Combined-fragment operators; only `alt` and `par` have more than one operand. */
export const FRAME_KINDS: readonly string[] = ["loop", "alt", "opt", "par", "critical", "break"];
const BRANCHING: readonly string[] = ["alt", "par"];

const tupleRepr = (xs: readonly string[]): string => `(${xs.map(pyStrRepr).join(", ")})`;

// Geometry, in pixels.
export const MESSAGE_SIZE = 12.0; // message label font size
export const NOTE_SIZE = 12.0;
export const FRAME_SIZE = 11.0; // frame tag and guard font size
export const HEADER_MIN_W = 96.0;
export const HEADER_H = 44.0;
export const DATABASE_H = 68.0;
export const HEADER_GAP_X = 28.0; // between neighbouring header boxes
export const FIRST_GAP = 26.0; // header bottom to the first row
export const LABEL_GAP = 4.0; // message label bottom to its line
export const LABEL_MARGIN = 12.0; // message label to either end of its line
export const MIN_ARROW = 48.0;
export const ROW_GAP = 14.0; // between rows
export const SELF_W = 30.0; // self-call loop width
export const SELF_H = 22.0; // self-call loop height
export const BAR_W = 10.0; // activation bar width
export const BAR_STEP = 5.0; // nested bars step right by this much
export const MIN_BAR = 12.0;
export const NOTE_PAD = 7.0;
export const NOTE_FOLD = 9.0;
export const NOTE_GAP = 8.0; // note to the lifeline it hangs off
export const NOTE_WIDTH = 240.0; // notes wrap at this width unless told otherwise
export const FRAME_PAD = 12.0; // frame edge to its contents
export const FRAME_HEAD_GAP = 10.0; // under a frame's tag row and a branch guard
export const LIFELINE_CLEAR = 3.0; // lifelines stop this far short of text they would cross
export const ACTOR_H = 40.0; // stick figure height
export const MARGIN = 40.0; // canvas margin around a built diagram
export const LINE_W = 1.4; // message stroke width

/** A point in canvas pixels. */
export type Pt = readonly [number, number];

/** An axis-aligned rectangle in canvas pixels (left, top, right, bottom). */
export class Box {
  constructor(
    readonly left: number,
    readonly top: number,
    readonly right: number,
    readonly bottom: number,
  ) {}

  /** Width in px (right minus left). */
  get width(): number {
    return this.right - this.left;
  }

  /** Height in px (bottom minus top). */
  get height(): number {
    return this.bottom - this.top;
  }

  /** Return a copy shifted by (dx, dy) px. */
  moved(dx: number, dy: number): Box {
    return new Box(this.left + dx, this.top + dy, this.right + dx, this.bottom + dy);
  }

  /** True if the interiors of the two boxes intersect (touching edges do not count). */
  overlaps(other: Box): boolean {
    return this.left < other.right && other.left < this.right && this.top < other.bottom && other.top < this.bottom;
  }
}

function measureText(text: string, size: number, bold = false, maxWidth: number | null = null): [number, number] {
  if (!text) return [0.0, 0.0];
  return measure(text, new TextStyle({ size, bold }), maxWidth);
}

/** One column of a sequence diagram: a header and a lifeline. */
export class Participant {
  constructor(
    readonly name: string,
    readonly kind: string,
    readonly index: number,
    readonly icon: string | null = null,
    readonly _owner: unknown = null,
  ) {}
}

// ------------------------------------------------------------------ events
interface MessageEvent {
  ev: "message";
  src: number;
  dst: number;
  label: string;
  style: string;
  activate: boolean;
  deactivate: boolean;
}
interface ActivationEvent {
  ev: "activation";
  p: number;
  on: boolean;
}
interface NoteEvent {
  ev: "note";
  parts: number[];
  text: string;
  side: string;
  width: number;
}
interface FrameOpenEvent {
  ev: "open";
  frame: Frame;
}
interface FrameBranchEvent {
  ev: "branch";
  frame: Frame;
  guard: string;
}
interface FrameCloseEvent {
  ev: "close";
  frame: Frame;
}
interface SpaceEvent {
  ev: "space";
  height: number;
}
type SeqEvent = MessageEvent | ActivationEvent | NoteEvent | FrameOpenEvent | FrameBranchEvent | FrameCloseEvent | SpaceEvent;

/** A combined fragment (`loop`, `alt` ...); run a body in it, or `enter()` and `exit()` it. */
export class Frame {
  readonly kind: string;
  readonly guard: string;
  /** @internal */
  _seq: SequenceDiagram;
  /** @internal */
  _pending: string[];
  /** @internal */
  _state = "new";

  constructor(seq: SequenceDiagram, kind: string, guards: readonly string[]) {
    this._seq = seq;
    this.kind = kind;
    this.guard = guards.length ? guards[0]! : "";
    this._pending = guards.slice(1);
  }

  /** Python `__enter__`. */
  enter(): this {
    if (this._state !== "new") throw new RuntimeError(`a ${this.kind} frame can be entered only once`);
    this._seq._pushFrame(this);
    this._state = "open";
    return this;
  }

  /** Python `__exit__`. */
  exit(failed = false): void {
    this._seq._popFrame(this, failed);
    this._state = "closed";
  }

  /** Enter the frame, run `body`, and exit it (also when `body` throws). */
  run(body: (frame: this) => void): this {
    this.enter();
    let failed = true;
    try {
      assertSync(body(this), "the frame callback");
      failed = false;
    } finally {
      this.exit(failed);
    }
    return this;
  }

  /**
   * Start the next operand of an `alt` or `par` frame (a dashed divider).
   *
   * With no `guard`, the next guard given when the frame was made is used.
   */
  branch(guard: string | null = null): void {
    if (!BRANCHING.includes(this.kind)) throw new ValueError(`only alt and par frames have branches, not ${this.kind}`);
    if (this._state !== "open") throw new RuntimeError("branch() must be called inside the frame's with block");
    const frames = this._seq._frames;
    if (frames.length === 0 || frames[frames.length - 1] !== this) {
      throw new RuntimeError("branch() belongs to the innermost open frame; close inner frames first");
    }
    if (guard === null) guard = this._pending.length ? this._pending.shift()! : "";
    this._seq._events.push({ ev: "branch", frame: this, guard: String(guard) });
  }

  /** `alt.else_("error")` reads like the UML it draws. */
  else_(guard: string | null = null): void {
    this.branch(guard);
  }
}

// ------------------------------------------------------------------ layout result
/** Where one message was drawn: its line's points and its label's box. */
export interface MessageGeometry {
  readonly src: string;
  readonly dst: string;
  readonly label: string;
  readonly style: string;
  readonly points: readonly Pt[];
  readonly labelBox: Box | null;
}

/** The geometry `SequenceDiagram.layout()` computed, in local pixels. */
export interface SequenceLayout {
  readonly columns: readonly number[];
  readonly headers: readonly Box[];
  readonly footers: readonly Box[];
  readonly messages: readonly MessageGeometry[];
  readonly bars: readonly (readonly [number, Box])[];
  readonly notes: readonly Box[];
  readonly frames: readonly (readonly [string, Box])[];
  readonly texts: readonly (readonly [string, Box])[];
  readonly lifelines: readonly (readonly [number, number, number])[];
  readonly bounds: Box;
}

interface TextItem {
  text: string;
  box: Box;
  size: number;
  bold: boolean;
  italic: boolean;
  align: string;
  maxWidth: number | null;
}

interface TextExtra {
  bold?: boolean;
  italic?: boolean;
  align?: string;
  maxWidth?: number | null;
}

function mkText(text: string, box: Box, size: number, extra: TextExtra = {}): TextItem {
  return {
    text,
    box,
    size,
    bold: extra.bold ?? false,
    italic: extra.italic ?? false,
    align: extra.align ?? "center",
    maxWidth: extra.maxWidth ?? null,
  };
}

interface OpenFrame {
  frame: Frame;
  top: number;
  headW: number;
  tag: Box;
  tagText: TextItem;
  guardText: TextItem | null;
  xmin: number;
  xmax: number;
  branches: [number, TextItem | null][];
}

type PlannedMessage = [MessageEvent, Pt[], TextItem | null];

/** Everything to draw, in local coordinates. */
interface Plan {
  columns: number[];
  headers: Box[];
  footers: Box[];
  texts: TextItem[];
  messages: PlannedMessage[];
  bars: [number, number, Box][]; // (participant, depth, box)
  notes: [Box, TextItem][];
  frames: [string, Box, Box, number[]][]; // kind, box, tag, dividers
  lifelines: [number, number, number][]; // (x, y0, y1) segments
  headerLabels: (TextItem | null)[]; // actor names
  footerLabels: (TextItem | null)[];
}

function typeName(v: unknown): string {
  if (v === null || v === undefined) return "NoneType";
  if (typeof v === "number") return Number.isInteger(v) ? "int" : "float";
  if (typeof v === "boolean") return "bool";
  if (typeof v === "string") return "str";
  if (Array.isArray(v)) return "list";
  return "object";
}

/** Options of {@link SequenceDiagram}; any other key goes to the {@link Diagram}. */
export interface SequenceOptions extends DiagramOptions {
  theme?: string;
  mirror?: boolean;
  autonumber?: boolean;
}

/** Options of {@link SequenceDiagram.message}. */
export interface MessageOptions {
  style?: string;
  activate?: boolean;
  deactivate?: boolean;
}

/** Options of {@link SequenceDiagram.note}. */
export interface NoteOptions {
  side?: string;
  width?: number;
}

/**
 * A UML sequence diagram: participants, messages, activations, notes and frames.
 *
 * `build()` returns a {@link Diagram}; `draw(diagram, origin)` adds the
 * same content to an existing one. `mirror: true` repeats the headers under
 * the lifelines; `autonumber: true` numbers the messages.
 */
export class SequenceDiagram {
  title: string;
  theme: string;
  mirror: boolean;
  autonumber: boolean;
  diagramOptions: Record<string, unknown>;
  participants: Participant[] = [];
  /** @internal */
  _events: SeqEvent[] = [];
  /** @internal */
  _frames: Frame[] = [];
  private _depth: number[] = []; // activation depth while recording, for validation

  constructor(title = "Sequence diagram", options: SequenceOptions = {}) {
    const { theme, mirror, autonumber, ...rest } = options;
    this.title = title;
    this.theme = theme ?? "iiot_light";
    this.mirror = Boolean(mirror);
    this.autonumber = Boolean(autonumber);
    this.diagramOptions = { ...rest };
  }

  // ------------------------------------------------------------ recording
  /** Add a column. `kind` is "participant" (a box), "actor" (a stick figure) or "database". */
  participant(name: string, options: { kind?: string; icon?: string | null } = {}): Participant {
    const kind = options.kind ?? "participant";
    const icon = options.icon ?? null;
    if (!KINDS.includes(kind)) throw new ValueError(`kind must be one of ${tupleRepr(KINDS)}, got ${pyStrRepr(kind)}`);
    if (typeof name !== "string" || !name.trim()) throw new ValueError("a participant needs a non-empty name");
    if (this.participants.some((p) => p.name === name)) throw new ValueError(`participant ${pyStrRepr(name)} already exists`);
    const p = new Participant(name, kind, this.participants.length, icon, this);
    this.participants.push(p);
    this._depth.push(0);
    return p;
  }

  /** A participant drawn as a stick figure. */
  actor(name: string): Participant {
    return this.participant(name, { kind: "actor" });
  }

  private _index(p: Participant | string): number {
    if (p instanceof Participant) {
      if (p._owner !== this) throw new ValueError(`participant ${pyStrRepr(p.name)} belongs to another sequence diagram`);
      return p.index;
    }
    if (typeof p === "string") {
      for (const q of this.participants) if (q.name === p) return q.index;
      throw new ValueError(`no participant named ${pyStrRepr(p)}`);
    }
    throw new TypeError_(`expected a Participant or its name, got ${typeName(p)}`);
  }

  /**
   * A message from `src` to `dst` (the same participant for a self-call).
   *
   * `activate` starts an activation bar on `dst` where the message arrives;
   * `deactivate` ends `src`'s innermost bar where it leaves.
   */
  message(src: Participant | string, dst: Participant | string, label = "", options: MessageOptions = {}): void {
    const style = options.style ?? "solid";
    const activate = options.activate ?? false;
    const deactivate = options.deactivate ?? false;
    if (!MESSAGE_STYLES.includes(style)) {
      throw new ValueError(`style must be one of ${tupleRepr(MESSAGE_STYLES)}, got ${pyStrRepr(style)}`);
    }
    const s = this._index(src);
    const d = this._index(dst);
    if (deactivate && this._depth[s] === 0) {
      throw new ValueError(`${pyStrRepr(this.participants[s]!.name)} is not active, so it cannot be deactivated`);
    }
    if (deactivate) this._depth[s]! -= 1;
    if (activate) this._depth[d]! += 1;
    this._events.push({ ev: "message", src: s, dst: d, label: String(label), style, activate: Boolean(activate), deactivate: Boolean(deactivate) });
  }

  /** A return message (dashed, open head). It ends `src`'s activation if it has one. */
  reply(src: Participant | string, dst: Participant | string, label = "", options: { deactivate?: boolean | null } = {}): void {
    const s = this._index(src);
    let deactivate = options.deactivate ?? null;
    if (deactivate === null) deactivate = this._depth[s]! > 0;
    this.message(src, dst, label, { style: "dashed", deactivate });
  }

  /** Start an activation bar on `p` (at the message that just reached it, if any). */
  activate(p: Participant | string): void {
    const i = this._index(p);
    this._depth[i]! += 1;
    const last = this._events.length ? this._events[this._events.length - 1]! : null;
    if (last !== null && last.ev === "message" && last.dst === i && !last.activate && !(last.deactivate && last.src === i)) {
      last.activate = true;
    } else {
      this._events.push({ ev: "activation", p: i, on: true });
    }
  }

  /** End `p`'s innermost activation bar (at the message that just left it, if any). */
  deactivate(p: Participant | string): void {
    const i = this._index(p);
    if (this._depth[i] === 0) throw new ValueError(`${pyStrRepr(this.participants[i]!.name)} is not active, so it cannot be deactivated`);
    this._depth[i]! -= 1;
    const last = this._events.length ? this._events[this._events.length - 1]! : null;
    if (last !== null && last.ev === "message" && last.src === i && !last.deactivate && !(last.activate && last.dst === i)) {
      last.deactivate = true;
    } else {
      this._events.push({ ev: "activation", p: i, on: false });
    }
  }

  /** A note beside one lifeline (`side` right or left), over it, or over a pair. */
  note(over: Participant | string | readonly (Participant | string)[], text: string, options: NoteOptions = {}): void {
    let side = options.side ?? "right";
    const width = options.width ?? NOTE_WIDTH;
    if (!NOTE_SIDES.includes(side)) throw new ValueError(`side must be one of ${tupleRepr(NOTE_SIDES)}, got ${pyStrRepr(side)}`);
    if (!text) throw new ValueError("a note needs text");
    if (!(width > 0)) throw new ValueError(`width must be positive, got ${pyRepr(width)}`);
    const targets = Array.isArray(over) ? [...over] : [over as Participant | string];
    if (!(targets.length >= 1 && targets.length <= 2)) throw new ValueError("a note goes on one participant or spans two");
    const parts = targets.map((t) => this._index(t)).sort((a, b) => a - b);
    if (parts.length === 2) {
      if (side !== "right" && side !== "over") throw new ValueError("a note spanning two participants is drawn over them");
      side = "over";
    }
    this._events.push({ ev: "note", parts, text: String(text), side, width: Number(width) });
  }

  /** Extra empty time between rows. */
  space(height = 20.0): void {
    if (!(height >= 0)) throw new ValueError(`height must be >= 0, got ${pyRepr(height)}`);
    this._events.push({ ev: "space", height: Number(height) });
  }

  /**
   * A combined fragment: `seq.frame("loop", "every 5 s", () => { ... })`.
   * The trailing body callback is optional; without it, `enter()` and `exit()` the returned frame.
   */
  frame(kind: string, ...args: (string | ((f: Frame) => void))[]): Frame {
    const [guards, body] = splitBody(args);
    if (!FRAME_KINDS.includes(kind)) throw new ValueError(`kind must be one of ${tupleRepr(FRAME_KINDS)}, got ${pyStrRepr(kind)}`);
    if (guards.length > 1 && !BRANCHING.includes(kind)) {
      throw new ValueError(`a ${kind} frame has one guard, got ${guards.length}`);
    }
    const f = new Frame(this, kind, guards.map((g) => String(g)));
    return body ? f.run(body) : f;
  }

  /** Open a `loop` frame with an optional guard text. */
  loop(guard: string | ((f: Frame) => void) = "", body?: (f: Frame) => void): Frame {
    return typeof guard === "function" ? this.frame("loop", "", guard) : this.frame("loop", guard, ...(body ? [body] : []));
  }

  /** Open an `opt` frame with an optional guard text. */
  opt(guard: string | ((f: Frame) => void) = "", body?: (f: Frame) => void): Frame {
    return typeof guard === "function" ? this.frame("opt", "", guard) : this.frame("opt", guard, ...(body ? [body] : []));
  }

  /** Alternatives. `branch()` inside the block starts the next one. */
  alt(...args: (string | ((f: Frame) => void))[]): Frame {
    return this.frame("alt", ...args);
  }

  /** Open a `par` frame; `branch()` inside starts the next parallel lane. */
  par(...args: (string | ((f: Frame) => void))[]): Frame {
    return this.frame("par", ...args);
  }

  /** Open a `critical` frame with an optional guard text. */
  critical(guard: string | ((f: Frame) => void) = "", body?: (f: Frame) => void): Frame {
    return typeof guard === "function" ? this.frame("critical", "", guard) : this.frame("critical", guard, ...(body ? [body] : []));
  }

  /** Open a `break` frame with an optional guard text (trailing underscore, as in Python). */
  break_(guard: string | ((f: Frame) => void) = "", body?: (f: Frame) => void): Frame {
    return typeof guard === "function" ? this.frame("break", "", guard) : this.frame("break", guard, ...(body ? [body] : []));
  }

  /** @internal */
  _pushFrame(frame: Frame): void {
    this._frames.push(frame);
    this._events.push({ ev: "open", frame });
  }

  /** @internal */
  _popFrame(frame: Frame, _failed = false): void {
    if (this._frames.length === 0 || this._frames[this._frames.length - 1] !== frame) {
      throw new RuntimeError("frames must close in the order they were opened");
    }
    this._frames.pop();
    this._events.push({ ev: "close", frame });
  }

  // ------------------------------------------------------------ layout
  private _check(): void {
    if (this.participants.length === 0) throw new ValueError("a sequence diagram needs at least one participant");
    if (this._frames.length) throw new RuntimeError(`the ${this._frames[this._frames.length - 1]!.kind} frame is still open`);
  }

  private _headerSize(p: Participant): [number, number] {
    if (p.kind === "actor") {
      const [w, h] = measureText(p.name, 13.0);
      return [pyMax(40.0, w), ACTOR_H + 4.0 + h];
    }
    const kind = p.kind === "database" ? "database" : "box";
    const [tw] = measureText(p.name, 13.0, true);
    let w = pyMax(HEADER_MIN_W, tw + 28.0);
    let h = kind === "database" ? DATABASE_H : HEADER_H;
    if (kind === "database") w += 16.0;
    for (let k = 0; k < 8; k++) {
      const probe = new Shape("probe", p.name, w, h, { kind, icon: p.icon, labelPosition: "inside" });
      const nl = nodeLabel(probe);
      if (nl.fits) break;
      [w, h] = [pyMax(w, nl.neededWidth) + 4.0, pyMax(h, nl.neededHeight) + 4.0];
    }
    return [pyRound(w, 2), pyRound(h, 2)];
  }

  private _label(index: number, label: string): string {
    return this.autonumber && label ? `${index}. ${label}` : this.autonumber ? `${index}.` : label;
  }

  private _plan(): Plan {
    this._check();
    const n = this.participants.length;
    const sizes = this.participants.map((p) => this._headerSize(p));

    // ---- pass 1: activation depths at each message, from the events alone
    let depth: number[] = new Array<number>(n).fill(0);
    const msgDepths: [number, number, number][] = []; // (src depth, dst depth at arrival, depth after self-call)
    for (const ev of this._events) {
      if (ev.ev === "message") {
        const ds = depth[ev.src]!;
        if (ev.src === ev.dst) {
          const after = ds + (ev.activate ? 1 : 0);
          msgDepths.push([ds, after, after]);
          depth[ev.src] = after - (ev.deactivate ? 1 : 0);
          continue;
        }
        const dd = depth[ev.dst]! + (ev.activate ? 1 : 0);
        msgDepths.push([ds, dd, dd]);
        depth[ev.dst] = dd;
        if (ev.deactivate) depth[ev.src]! -= 1;
      } else if (ev.ev === "activation") {
        depth[ev.p] = ev.on ? depth[ev.p]! + 1 : pyMax(0, depth[ev.p]! - 1);
      }
    }

    const rightOff = (d: number): number => (d <= 0 ? 0.0 : (d - 1) * BAR_STEP + BAR_W / 2);
    const leftOff = (d: number): number => (d <= 0 ? 0.0 : (d - 1) * BAR_STEP - BAR_W / 2);

    // ---- pass 2: column gaps from header widths and label widths
    const need: [number, number, number][] = [];
    for (let i = 0; i < n - 1; i++) need.push([i, i + 1, sizes[i]![0] / 2 + sizes[i + 1]![0] / 2 + HEADER_GAP_X]);
    let k = 0;
    let number = 0;
    depth = new Array<number>(n).fill(0);
    let rightEdge = 0.0; // room needed right of the last lifeline
    let leftEdge = 0.0; // room needed left of the first lifeline
    for (const ev of this._events) {
      if (ev.ev === "message") {
        number += 1;
        const [ds, dd] = msgDepths[k]!;
        k += 1;
        const [lw] = measureText(this._label(number, ev.label), MESSAGE_SIZE);
        if (ev.src === ev.dst) {
          const reach = pyMax(rightOff(ds), rightOff(dd)) + SELF_W + 6.0 + lw + LABEL_MARGIN;
          if (ev.src < n - 1) need.push([ev.src, ev.src + 1, reach + BAR_W]);
          else rightEdge = pyMax(rightEdge, reach);
          depth[ev.src] = dd - (ev.deactivate ? 1 : 0);
          continue;
        }
        const [lo, hi] = ev.src < ev.dst ? [ev.src, ev.dst] : [ev.dst, ev.src];
        const [dLo, dHi] = ev.src < ev.dst ? [ds, dd] : [dd, ds];
        const span = lw ? lw + 2 * LABEL_MARGIN : MIN_ARROW;
        need.push([lo, hi, pyMax(MIN_ARROW, span) + rightOff(dLo) - leftOff(dHi)]);
        depth[ev.dst] = dd;
        if (ev.deactivate) depth[ev.src]! -= 1;
      } else if (ev.ev === "activation") {
        depth[ev.p] = ev.on ? depth[ev.p]! + 1 : pyMax(0, depth[ev.p]! - 1);
      } else if (ev.ev === "note" && ev.parts.length === 1) {
        const nw = measureText(ev.text, NOTE_SIZE, false, ev.width)[0] + 2 * NOTE_PAD + NOTE_FOLD;
        const i = ev.parts[0]!;
        if (ev.side === "right") {
          const reach = rightOff(depth[i]!) + NOTE_GAP + nw + LABEL_MARGIN;
          if (i < n - 1) need.push([i, i + 1, reach + BAR_W]);
          else rightEdge = pyMax(rightEdge, reach);
        } else if (ev.side === "left") {
          const reach = -leftOff(depth[i]!) + NOTE_GAP + nw + LABEL_MARGIN;
          if (i > 0) need.push([i - 1, i, reach + BAR_W]);
          else leftEdge = pyMax(leftEdge, reach);
        }
      }
    }
    void rightEdge;
    void leftEdge;
    const gaps: number[] = new Array<number>(Math.max(n - 1, 0)).fill(0.0);
    const ordered = need
      .map((c, idx) => ({ c, idx }))
      .sort((a, b) => a.c[1] - a.c[0] - (b.c[1] - b.c[0]) || a.c[0] - b.c[0] || a.c[1] - b.c[1] || a.idx - b.idx)
      .map((o) => o.c);
    for (const [lo, hi, want] of ordered) {
      const have = pySum(gaps.slice(lo, hi));
      if (have < want) {
        const extra = (want - have) / (hi - lo);
        for (let g = lo; g < hi; g++) gaps[g]! += extra;
      }
    }
    const xs: number[] = [0.0];
    for (const g of gaps) xs.push(pyRound(xs[xs.length - 1]! + g, 2));

    // ---- pass 3: rows
    const band = pyMax(...sizes.map(([, h]) => h));
    const headers = xs.map((x, i) => new Box(x - sizes[i]![0] / 2, band - sizes[i]![1], x + sizes[i]![0] / 2, band));
    const plan: Plan = {
      columns: xs,
      headers,
      footers: [],
      texts: [],
      messages: [],
      bars: [],
      notes: [],
      frames: [],
      lifelines: [],
      headerLabels: this.participants.map((p, i) => SequenceDiagram._actorLabel(p, headers[i]!)),
      footerLabels: [],
    };
    let cursor = band + FIRST_GAP;
    depth = new Array<number>(n).fill(0);
    const openBars: number[][] = Array.from({ length: n }, () => []);
    const frames: OpenFrame[] = [];
    number = 0;
    k = 0;

    const edgeX = (i: number, d: number, towardRight: boolean): number => {
      if (d <= 0) return xs[i]!;
      return xs[i]! + (towardRight ? rightOff(d) : leftOff(d));
    };

    const touch = (left: number, right: number): void => {
      for (const f of frames) {
        f.xmin = pyMin(f.xmin, left);
        f.xmax = pyMax(f.xmax, right);
      }
    };

    const touchBars = (i: number): void => {
      if (depth[i]! > 0) touch(xs[i]! - BAR_W / 2, xs[i]! + rightOff(depth[i]!));
    };

    const text = (body: string, box: Box, size: number, extra: TextExtra = {}): TextItem => {
      const t = mkText(body, box, size, extra);
      plan.texts.push(t);
      touch(box.left, box.right);
      return t;
    };

    const openBar = (i: number, y: number): void => {
      openBars[i]!.push(y);
      depth[i]! += 1;
    };

    const closeBar = (i: number, y: number): void => {
      if (openBars[i]!.length === 0) return;
      const d = depth[i]!;
      const y0 = openBars[i]!.pop()!;
      depth[i]! -= 1;
      const cx = xs[i]! + (d - 1) * BAR_STEP;
      const box = new Box(cx - BAR_W / 2, y0, cx + BAR_W / 2, pyMax(y, y0 + MIN_BAR));
      plan.bars.push([i, d, box]);
      touch(box.left, box.right);
    };

    let lastY = cursor;
    for (const ev of this._events) {
      if (ev.ev === "message") {
        number += 1;
        const [ds, dd] = msgDepths[k]!;
        k += 1;
        const body = this._label(number, ev.label);
        const [lw, lh] = measureText(body, MESSAGE_SIZE);
        if (ev.src === ev.dst) {
          const i = ev.src;
          const x0 = edgeX(i, ds, true);
          const y1 = cursor + pyMax(0.0, (lh - SELF_H) / 2);
          const y2 = y1 + SELF_H;
          const xBack = edgeX(i, dd, true);
          const xOut = pyMax(x0, xBack) + SELF_W;
          const pts: Pt[] = [[x0, y1], [xOut, y1], [xOut, y2], [xBack, y2]];
          touch(pyMin(x0, xBack), xOut);
          touchBars(i);
          let label: TextItem | null = null;
          if (body) {
            const mid = (y1 + y2) / 2;
            label = text(body, new Box(xOut + 6.0, mid - lh / 2, xOut + 6.0 + lw, mid + lh / 2), MESSAGE_SIZE, { align: "left" });
          }
          if (ev.activate) openBar(i, y2);
          if (ev.deactivate) closeBar(i, y2);
          plan.messages.push([ev, pts, label]);
          lastY = y2;
          cursor = pyMax(y2, label ? label.box.bottom : y2) + ROW_GAP;
          continue;
        }
        const y = cursor + (body ? lh + LABEL_GAP : 6.0);
        const toward = ev.dst > ev.src;
        const xa = edgeX(ev.src, ds, toward);
        if (ev.activate) openBar(ev.dst, y);
        const xb = edgeX(ev.dst, depth[ev.dst]!, !toward);
        let label: TextItem | null = null;
        if (body) {
          const mid = (xa + xb) / 2;
          label = text(body, new Box(mid - lw / 2, y - LABEL_GAP - lh, mid + lw / 2, y - LABEL_GAP), MESSAGE_SIZE);
        }
        touch(pyMin(xa, xb), pyMax(xa, xb));
        touchBars(ev.src);
        touchBars(ev.dst);
        if (ev.deactivate) closeBar(ev.src, y);
        plan.messages.push([ev, [[xa, y], [xb, y]], label]);
        lastY = y;
        cursor = y + ROW_GAP;
      } else if (ev.ev === "activation") {
        if (ev.on) {
          openBar(ev.p, cursor);
          touch(xs[ev.p]! - BAR_W, xs[ev.p]! + BAR_W);
        } else {
          closeBar(ev.p, lastY);
        }
      } else if (ev.ev === "note") {
        const [tw, th] = measureText(ev.text, NOTE_SIZE, false, ev.width);
        let w = tw + 2 * NOTE_PAD + NOTE_FOLD;
        const h = th + 2 * NOTE_PAD;
        const i = ev.parts[0]!;
        let left: number;
        if (ev.parts.length === 2) {
          const loX = xs[ev.parts[0]!]! - 24.0;
          const hiX = xs[ev.parts[1]!]! + 24.0;
          w = pyMax(w, hiX - loX);
          left = (loX + hiX) / 2 - w / 2;
        } else if (ev.side === "right") {
          left = edgeX(i, depth[i]!, true) + NOTE_GAP;
        } else if (ev.side === "left") {
          left = edgeX(i, depth[i]!, false) - NOTE_GAP - w;
        } else {
          w = pyMax(w, 60.0);
          left = xs[i]! - w / 2;
        }
        const box = new Box(left, cursor, left + w, cursor + h);
        const t = mkText(
          ev.text,
          new Box(left + NOTE_PAD, cursor + NOTE_PAD, left + NOTE_PAD + tw, cursor + NOTE_PAD + th),
          NOTE_SIZE,
          { align: "left", maxWidth: ev.width },
        );
        plan.texts.push(t);
        plan.notes.push([box, t]);
        touch(box.left, box.right);
        cursor = box.bottom + ROW_GAP;
      } else if (ev.ev === "space") {
        cursor += ev.height;
      } else if (ev.ev === "open") {
        const [kw, kh] = measureText(ev.frame.kind, FRAME_SIZE, true);
        const tag = new Box(0.0, cursor, kw + 2 * 6.0 + 6.0, cursor + kh + 6.0); // x set on close
        const tagText = mkText(ev.frame.kind, new Box(6.0, cursor + 3.0, 6.0 + kw, cursor + 3.0 + kh), FRAME_SIZE, {
          bold: true,
          align: "left",
        });
        let guardText: TextItem | null = null;
        let headW = tag.width;
        if (ev.frame.guard) {
          const [gw, gh] = measureText(`[${ev.frame.guard}]`, FRAME_SIZE);
          const gy = cursor + (tag.height - gh) / 2;
          guardText = mkText(`[${ev.frame.guard}]`, new Box(tag.right + 8.0, gy, tag.right + 8.0 + gw, gy + gh), FRAME_SIZE, {
            align: "left",
          });
          headW = tag.right + 8.0 + gw + 8.0;
        }
        frames.push({
          frame: ev.frame,
          top: cursor,
          headW,
          tag,
          tagText,
          guardText,
          xmin: Infinity,
          xmax: -Infinity,
          branches: [],
        });
        cursor = tag.bottom + FRAME_HEAD_GAP;
      } else if (ev.ev === "branch") {
        const f = frames[frames.length - 1]!;
        const sep = cursor - 4.0;
        let guard: TextItem | null = null;
        if (ev.guard) {
          const [gw, gh] = measureText(`[${ev.guard}]`, FRAME_SIZE);
          guard = mkText(`[${ev.guard}]`, new Box(8.0, sep + 4.0, 8.0 + gw, sep + 4.0 + gh), FRAME_SIZE, { align: "left" });
          cursor = guard.box.bottom + FRAME_HEAD_GAP;
        } else {
          cursor = sep + FRAME_HEAD_GAP;
        }
        f.branches.push([sep, guard]);
      } else if (ev.ev === "close") {
        const f = frames.pop()!;
        if (f.xmin > f.xmax) {
          // an empty frame spans every lifeline
          f.xmin = xs[0]! - 20.0;
          f.xmax = xs[xs.length - 1]! + 20.0;
        }
        const left = f.xmin - FRAME_PAD;
        const widest = pyMax(f.headW, ...f.branches.filter(([, g]) => g !== null).map(([, g]) => g!.box.right + 8.0));
        const right = pyMax(f.xmax + FRAME_PAD, left + widest);
        const bottom = cursor - ROW_GAP + 10.0;
        const box = new Box(left, f.top, right, bottom);
        const tag = f.tag.moved(left, 0.0);
        plan.texts.push(movedText(f.tagText, left));
        if (f.guardText !== null) plan.texts.push(movedText(f.guardText, left));
        for (const [, g] of f.branches) if (g !== null) plan.texts.push(movedText(g, left));
        plan.frames.push([f.frame.kind, box, tag, f.branches.map(([s]) => s)]);
        touch(box.left, box.right);
        cursor = bottom + ROW_GAP;
      }
    }
    const end = cursor + 6.0;
    for (let i = 0; i < n; i++) {
      while (openBars[i]!.length) closeBar(i, end - 6.0);
    }

    // ---- footers and lifelines
    if (this.mirror) {
      plan.footers = headers.map((b) => new Box(b.left, end, b.right, end + b.height));
      plan.footerLabels = this.participants.map((p, i) => SequenceDiagram._actorLabel(p, plan.footers[i]!));
    }
    const blockers = [...plan.texts.map((t) => t.box), ...plan.notes.map(([b]) => b), ...plan.frames.map((f) => f[2])];
    xs.forEach((x, i) => {
      const top = headers[i]!.bottom;
      for (const [a, b] of gapsOf(x, top, end, blockers)) plan.lifelines.push([x, a, b]);
    });
    return plan;
  }

  private static _actorLabel(p: Participant, header: Box): TextItem | null {
    if (p.kind !== "actor") return null;
    const [w, h] = measureText(p.name, 13.0);
    const cx = (header.left + header.right) / 2;
    return mkText(p.name, new Box(cx - w / 2, header.bottom - h, cx + w / 2, header.bottom), 13.0);
  }

  /** The geometry the diagram will be drawn with, in local pixels (top-left near 0, 0). */
  layout(): SequenceLayout {
    const plan = this._plan();
    const names = this.participants.map((p) => p.name);
    const boxes = allBoxes(plan);
    return {
      columns: [...plan.columns],
      headers: [...plan.headers],
      footers: [...plan.footers],
      messages: plan.messages.map(([m, pts, t]) => ({
        src: names[m.src]!,
        dst: names[m.dst]!,
        label: m.label,
        style: m.style,
        points: pts,
        labelBox: t ? t.box : null,
      })),
      bars: plan.bars.map(([i, , b]) => [i, b] as const),
      notes: plan.notes.map(([b]) => b),
      frames: plan.frames.map(([k, b]) => [k, b] as const),
      texts: plan.texts.map((t) => [t.text, t.box] as const),
      lifelines: plan.lifelines.map((l) => [...l] as [number, number, number]),
      bounds: new Box(
        pyMin(...boxes.map((b) => b.left)),
        pyMin(...boxes.map((b) => b.top)),
        pyMax(...boxes.map((b) => b.right)),
        pyMax(...boxes.map((b) => b.bottom)),
      ),
    };
  }

  // ------------------------------------------------------------ drawing
  /** A new Diagram holding this sequence diagram, with a margin around it. */
  build(): Diagram {
    const diag = new Diagram(this.title, { theme: this.theme, ...this.diagramOptions } as DiagramOptions);
    this.draw(diag, [MARGIN, MARGIN]);
    return diag;
  }

  /** Add the diagram to `diag` with its top-left at `origin`; returns the box it fills. */
  draw(diag: Diagram, origin: Pt = [MARGIN, MARGIN]): Box {
    const plan = this._plan();
    const boxes = allBoxes(plan);
    const dx = Number(origin[0]) - pyMin(...boxes.map((b) => b.left));
    const dy = Number(origin[1]) - pyMin(...boxes.map((b) => b.top));

    const pt = (p: Pt): Pt => [pyRound(p[0] + dx, 2), pyRound(p[1] + dy, 2)];
    const mv = (b: Box): Box => b.moved(dx, dy);

    const line = new Style({ fill: "none", strokeWidth: 1.0, dash: "5,4" });
    for (const [x, a, b] of plan.lifelines) {
      diag.polyline([pt([x, a]), pt([x, b])], { style: line, z: -3, obstacle: false });
    }
    for (const [, box, tag, dividers] of plan.frames) {
      const fb = mv(box);
      const tb = mv(tag);
      diag.polyline(ring(fb), { style: new Style({ fill: "none", strokeWidth: 1.2 }), z: -2, obstacle: false });
      const notch = 6.0;
      diag.polygon(
        [[tb.left, tb.top], [tb.right, tb.top], [tb.right, tb.bottom - notch], [tb.right - notch, tb.bottom], [tb.left, tb.bottom]],
        { style: new Style({ strokeWidth: 1.2 }), z: -0.5, obstacle: false },
      );
      for (const y of dividers) {
        const yy = pyRound(y + dy, 2);
        diag.polyline([[fb.left, yy], [fb.right, yy]], {
          style: new Style({ fill: "none", strokeWidth: 1.0, dash: "6,4" }),
          z: -2,
          obstacle: false,
        });
      }
    }
    for (const [box] of plan.notes) {
      const b = mv(box);
      const f = NOTE_FOLD;
      diag.polygon(
        [[b.left, b.top], [b.right - f, b.top], [b.right, b.top + f], [b.right, b.bottom], [b.left, b.bottom]],
        { style: new Style({ strokeWidth: 1.0 }), z: -1, obstacle: false },
      );
      diag.polyline([[b.right - f, b.top], [b.right - f, b.top + f], [b.right, b.top + f]], {
        style: new Style({ fill: "none", strokeWidth: 1.0 }),
        z: -1,
        obstacle: false,
      });
    }
    const bars = plan.bars
      .map((t, idx) => ({ t, idx }))
      .sort((a, b) => a.t[1] - b.t[1] || a.t[0] - b.t[0] || a.t[2].top - b.t[2].top || a.idx - b.idx)
      .map((o) => o.t);
    for (const [, , box] of bars) {
      const b = mv(box);
      diag.polygon([[b.left, b.top], [b.right, b.top], [b.right, b.bottom], [b.left, b.bottom]], {
        style: new Style({ strokeWidth: 1.2 }),
        z: -1,
        obstacle: false,
      });
    }
    for (const [row, labels] of [[plan.headers, plan.headerLabels], [plan.footers, plan.footerLabels]] as const) {
      this.participants.forEach((p, i) => {
        if (i >= row.length) return;
        this._drawHeader(diag, p, mv(row[i]!), labels[i] ?? null, dx, dy);
      });
    }
    for (const [m, pts] of plan.messages) {
      const dashed = m.style === "dashed";
      const head = m.style === "async" || m.style === "dashed" ? "open" : "triangle";
      const ends = pts.map(pt);
      const opts: Record<string, unknown> = { routing: "direct", width: LINE_W, head, arrowSize: 0.9 };
      if (ends.length > 2) {
        opts["via"] = ends.slice(1, -1);
        opts["cornerRadius"] = 0.0;
      }
      diag.connect(ends[0]!, ends[ends.length - 1]!, { style: dashed ? "dashed" : "solid", ...opts });
    }
    const barBoxes = plan.bars.map(([, , b]) => b);
    for (const t of plan.texts) {
      const b = mv(t.box);
      if (barBoxes.some((bar) => t.box.overlaps(bar))) {
        // A plate keeps the text readable where it crosses an activation bar.
        diag.polygon(ring(new Box(b.left - 3, b.top - 2, b.right + 3, b.bottom + 2)).slice(0, -1), {
          style: new Style({ stroke: "none" }),
          z: -0.5,
          obstacle: false,
        });
      }
      const el = diag.text(t.text, { size: t.size, bold: t.bold, italic: t.italic, align: t.align, maxWidth: t.maxWidth });
      el.at(pyRound(b.left, 2), pyRound(b.top, 2));
    }
    const out = boxes.map(mv);
    return new Box(
      pyMin(...out.map((b) => b.left)),
      pyMin(...out.map((b) => b.top)),
      pyMax(...out.map((b) => b.right)),
      pyMax(...out.map((b) => b.bottom)),
    );
  }

  private _drawHeader(diag: Diagram, p: Participant, box: Box, label: TextItem | null, dx: number, dy: number): void {
    if (p.kind === "actor") {
      const cx = (box.left + box.right) / 2;
      const top = box.top;
      const r = 7.0;
      const f2 = (v: number): string => pyFormatFixed(v, 2);
      const head =
        `M ${f2(cx - r)} ${f2(top + r)} a 7.0 7.0 0 1 0 14.0 0 a 7.0 7.0 0 1 0 -14.0 0 ` +
        `M ${f2(cx)} ${f2(top + 2 * r)} L ${f2(cx)} ${f2(top + 28)} ` +
        `M ${f2(cx - 12)} ${f2(top + 19)} L ${f2(cx + 12)} ${f2(top + 19)} ` +
        `M ${f2(cx)} ${f2(top + 28)} L ${f2(cx - 10)} ${f2(top + ACTOR_H)} ` +
        `M ${f2(cx)} ${f2(top + 28)} L ${f2(cx + 10)} ${f2(top + ACTOR_H)}`;
      diag.path(head, { style: new Style({ fill: "none", strokeWidth: 1.6 }), obstacle: false });
      if (label !== null) {
        const b = label.box.moved(dx, dy);
        diag.text(label.text, { size: label.size, align: "center" }).at(pyRound(b.left, 2), pyRound(b.top, 2));
      }
      return;
    }
    const kind = p.kind === "database" ? "database" : "box";
    diag
      .shape(p.name, { width: box.width, height: box.height, kind, icon: p.icon, labelPosition: "inside" })
      .at(pyRound(box.left, 2), pyRound(box.top, 2));
  }
}

function splitBody(args: (string | ((f: Frame) => void))[]): [string[], ((f: Frame) => void) | null] {
  const last = args[args.length - 1];
  if (typeof last === "function") return [args.slice(0, -1) as string[], last];
  return [args as string[], null];
}

function movedText(t: TextItem, dx: number): TextItem {
  return { ...t, box: t.box.moved(dx, 0.0) };
}

function ring(b: Box): Pt[] {
  return [[b.left, b.top], [b.right, b.top], [b.right, b.bottom], [b.left, b.bottom], [b.left, b.top]];
}

/** The runs of a vertical line at `x` from `top` to `bottom` that miss every blocker. */
function gapsOf(x: number, top: number, bottom: number, blockers: readonly Box[]): [number, number][] {
  const cuts = blockers
    .filter((b) => b.left - LIFELINE_CLEAR < x && x < b.right + LIFELINE_CLEAR)
    .map((b, idx) => ({ c: [b.top - LIFELINE_CLEAR, b.bottom + LIFELINE_CLEAR] as [number, number], idx }))
    .sort((a, b) => a.c[0] - b.c[0] || a.c[1] - b.c[1] || a.idx - b.idx)
    .map((o) => o.c);
  const runs: [number, number][] = [];
  let y = top;
  for (const [a, b] of cuts) {
    if (a > y + 1.0) runs.push([y, pyMin(a, bottom)]);
    y = pyMax(y, b);
    if (y >= bottom) break;
  }
  if (y < bottom - 1.0) runs.push([y, bottom]);
  return runs.filter(([a, b]) => b - a > 1.0);
}

function allBoxes(plan: Plan): Box[] {
  const boxes: Box[] = [...plan.headers, ...plan.footers];
  boxes.push(...plan.texts.map((t) => t.box));
  boxes.push(...plan.notes.map(([b]) => b), ...plan.frames.map(([, b]) => b), ...plan.bars.map(([, , b]) => b));
  for (const [, pts] of plan.messages) boxes.push(...pts.map(([x, y]) => new Box(x, y, x, y)));
  boxes.push(...plan.lifelines.map(([x, a, b]) => new Box(x, a, x, b)));
  return boxes;
}
