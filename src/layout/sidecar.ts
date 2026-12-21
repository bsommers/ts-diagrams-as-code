/**
 * The editable layout file: absolute positions keyed by a stable name.
 *
 * A key is the element's explicit `id=` when one was given, else its label
 * path (ancestor group labels and its own label joined by `/`). Counter ids
 * such as `shape_3` are never used: adding a shape would renumber them.
 *
 * This module is pure: reading and writing the file is the caller's job.
 * {@link parseLayoutText} replaces `load_layout_file`, and {@link exportLayout}
 * returns the text `export_layout` writes.
 */
import { ValueError } from "../errors.js";
import { AbsoluteConstraint } from "../elements.js";
import type { Element } from "../elements.js";
import { Anchor, pyFloat, pyStrRepr } from "../geometry.js";
import { pyRepr } from "../py/format.js";
import { warnLayout } from "./base.js";

export const LAYOUT_FILE_VERSION = 1;

/** The layout-file key for `element`. */
export function elementKey(element: Element): string {
  if (element.explicitId) return element.id;
  const parts: string[] = [];
  let current: Element | null = element;
  while (current !== null) {
    parts.push(current.label);
    current = current.parent;
  }
  return parts.reverse().join("/");
}

/** Group elements by key; more than one element per key is ambiguous. */
export function keyedElements(elements: readonly Element[]): Map<string, Element[]> {
  const keyed = new Map<string, Element[]>();
  for (const el of elements) {
    if (!el.explicitId && !el.label && el.annotation) {
      // An unnamed drawing aid (a point, a bare bracket or outline) has no
      // stable name to file a position under; give it an id= to include it.
      continue;
    }
    const k = elementKey(el);
    const hit = keyed.get(k);
    if (hit === undefined) keyed.set(k, [el]);
    else hit.push(el);
  }
  return keyed;
}

/** Python `float(v)` for a JSON value; throws on anything Python would reject. */
function toFloat(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") return pyFloat(v);
  throw new TypeError("not a number");
}

const isDict = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

/** Python `repr` of a JSON value (`2.0` and `2` are not told apart: JSON.parse drops it). */
function versionRepr(v: unknown): string {
  if (v === undefined || v === null) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : pyRepr(v);
  if (typeof v === "string") return pyStrRepr(v);
  return JSON.stringify(v);
}

/**
 * Parse the text of a layout file; empty text is not special (pass `""` only for
 * an empty file). `source` names the file in error messages. A missing file means
 * no overrides: the caller then skips this and passes an empty map.
 */
export function parseLayoutText(text: string, source = "layout file"): Map<string, [number, number]> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (exc) {
    throw new ValueError(`${source}: invalid JSON: ${(exc as Error).message}`);
  }
  const version = isDict(data) ? data["version"] : undefined;
  if (version !== LAYOUT_FILE_VERSION) {
    throw new ValueError(
      `${source}: unsupported layout file version ${versionRepr(version)}; expected ${LAYOUT_FILE_VERSION}`,
    );
  }
  const d = data as Record<string, unknown>;
  const positions = "positions" in d ? d["positions"] : {};
  if (!isDict(positions)) throw new ValueError(`${source}: 'positions' must be an object`);
  const entries = new Map<string, [number, number]>();
  for (const [key, pos] of Object.entries(positions)) {
    let x: number;
    let y: number;
    try {
      if (!isDict(pos)) throw new TypeError("not a mapping");
      if (!("x" in pos) || !("y" in pos)) throw new Error("missing");
      x = toFloat(pos["x"]);
      y = toFloat(pos["y"]);
    } catch {
      throw new ValueError(`${source}: entry ${pyStrRepr(key)} needs numeric 'x' and 'y'`);
    }
    if (!(Number.isFinite(x) && Number.isFinite(y))) {
      throw new ValueError(`${source}: entry ${pyStrRepr(key)} has a non-finite coordinate (${pyRepr(x)}, ${pyRepr(y)})`);
    }
    entries.set(key, [x, y]);
  }
  return entries;
}

/**
 * Put each entry first in its element's constraints so it wins.
 *
 * Returns how many entries matched an element.
 */
export function applyEntries(
  elements: readonly Element[],
  entries: ReadonlyMap<string, readonly [number, number]>,
): number {
  const keyed = keyedElements(elements);
  let applied = 0;
  const keys = [...entries.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const key of keys) {
    const matches = keyed.get(key) ?? [];
    if (matches.length === 0) {
      warnLayout(`stale layout entry: ${pyStrRepr(key)} matches no element`);
      continue;
    }
    if (matches.length > 1) {
      throw new ValueError(
        `layout entry ${pyStrRepr(key)} matches ${matches.length} elements; give them explicit id= values`,
      );
    }
    const [x, y] = entries.get(key)!;
    matches[0]!.constraints.unshift(
      new AbsoluteConstraint({ x, y, anchor: Anchor.TOP_LEFT, layoutSource: "file" }),
    );
    applied += 1;
  }
  return applied;
}

/** What {@link exportLayout} needs of a diagram. */
export interface ExportableDiagram {
  /** Python `_is_solved`. */
  isSolved: boolean;
  solve(): void;
  allElements(): Element[];
}

/** Python `json.dumps` string with `ensure_ascii=True`. */
function jsonStr(s: string): string {
  let out = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const ch = s[i]!;
    if (ch === '"') out += '\\"';
    else if (ch === "\\") out += "\\\\";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (ch === "\b") out += "\\b";
    else if (ch === "\f") out += "\\f";
    else if (c < 0x20 || c > 0x7e && c !== 0x7f) out += "\\u" + c.toString(16).padStart(4, "0");
    else out += ch;
  }
  return out + '"';
}

/**
 * Layout-file text for already-solved elements: every element's top-left corner,
 * equal to Python's `json.dumps(..., indent=2, sort_keys=True) + "\n"`.
 * Throws `ValueError` when two elements share a key.
 */
export function layoutText(elements: readonly Element[]): string {
  const keyed = keyedElements(elements);
  const sortedKeys = [...keyed.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const dups = sortedKeys.filter((k) => keyed.get(k)!.length > 1);
  if (dups.length > 0) {
    const listed = dups
      .map((k) => `${pyStrRepr(k)} -> [${keyed.get(k)!.map((e) => pyStrRepr(e.id)).join(", ")}]`)
      .join("; ");
    throw new ValueError(`layout keys are ambiguous: ${listed}. Give these elements explicit id= values`);
  }
  let positions: string;
  if (sortedKeys.length === 0) {
    positions = "{}";
  } else {
    const rows = sortedKeys.map((k) => {
      const b = keyed.get(k)![0]!.bounds;
      return `    ${jsonStr(k)}: {\n      "x": ${pyRepr(b.x)},\n      "y": ${pyRepr(b.y)}\n    }`;
    });
    positions = `{\n${rows.join(",\n")}\n  }`;
  }
  return `{\n  "positions": ${positions},\n  "version": ${LAYOUT_FILE_VERSION}\n}\n`;
}

/**
 * Solve `diagram` if needed and return the layout file text (every element's
 * top-left corner). The caller writes it to disk.
 */
export function exportLayout(diagram: ExportableDiagram): string {
  if (!diagram.isSolved) diagram.solve();
  return layoutText(diagram.allElements());
}
