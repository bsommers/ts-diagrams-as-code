/**
 * Python value model for decoded JSON: what `json.loads` returns, with the
 * distinctions JavaScript cannot make (int vs float, dict key order) kept.
 *
 * - `null`, `boolean`, `string`: as is.
 * - Python `int`: a `number` holding a safe integer, or a `bigint` beyond that.
 * - Python `float`: a {@link PyFloat}. (A plain non-integer `number` is also read as a float,
 *   so hand-written dicts work.)
 * - `list`: an array.
 * - `dict`: a `Map<string, PyValue>` (insertion order, numeric-looking keys safe). A plain
 *   object is accepted as input and read as a dict in its own key order.
 */
import { pyRepr } from "../py/format.js";

/** A Python `float`: keeps `1.0` distinct from `1` when printed. */
export class PyFloat {
  constructor(readonly value: number) {}
  toString(): string {
    return pyRepr(this.value);
  }
}

export type PyValue = null | boolean | string | number | bigint | PyFloat | PyValue[] | Map<string, PyValue> | { [k: string]: PyValue };

/** `float(x)` as a {@link PyFloat}. */
export function pyfloat(x: number): PyFloat {
  return new PyFloat(x);
}

/** True for a Python `dict` stand-in: a Map or a plain object. */
export function isDict(v: unknown): v is Map<string, PyValue> | { [k: string]: PyValue } {
  if (v === null || typeof v !== "object") return false;
  if (v instanceof Map) return true;
  if (Array.isArray(v) || v instanceof PyFloat || v instanceof Uint8Array) return false;
  return true;
}

/** The entries of a dict stand-in, in order. */
export function dictEntries(v: Map<string, PyValue> | { [k: string]: PyValue }): [string, PyValue][] {
  return v instanceof Map ? [...v.entries()] : Object.entries(v);
}

export function dictHas(v: Map<string, PyValue> | { [k: string]: PyValue }, key: string): boolean {
  return v instanceof Map ? v.has(key) : Object.prototype.hasOwnProperty.call(v, key);
}

export function dictGet(v: Map<string, PyValue> | { [k: string]: PyValue }, key: string): PyValue | undefined {
  return v instanceof Map ? v.get(key) : Object.prototype.hasOwnProperty.call(v, key) ? v[key] : undefined;
}

export function dictLen(v: Map<string, PyValue> | { [k: string]: PyValue }): number {
  return v instanceof Map ? v.size : Object.keys(v).length;
}

/** "int" or "float" for a Python number value, else null. */
export function numKind(v: unknown): "int" | "float" | null {
  if (typeof v === "bigint") return "int";
  if (typeof v === "number") return Number.isInteger(v) ? "int" : "float";
  if (v instanceof PyFloat) return "float";
  return null;
}

/** Number of code points (Python `len(str)`). */
export function cpLen(s: string): number {
  let n = 0;
  for (const _ of s) n++;
  return n;
}

/** Python `s[:n]` on code points. */
export function cpSlice(s: string, n: number): string {
  let out = "";
  let i = 0;
  for (const ch of s) {
    if (i++ >= n) break;
    out += ch;
  }
  return out;
}

const NONPRINTABLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}]/u;

function hex(n: number, width: number): string {
  return n.toString(16).padStart(width, "0");
}

/** Python `repr(str)`. */
export function pyReprStr(s: string): string {
  const quote = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = quote;
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (ch === quote || ch === "\\") out += "\\" + ch;
    else if (ch === "\t") out += "\\t";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (cp < 0x20 || cp === 0x7f) out += "\\x" + hex(cp, 2);
    else if (cp < 0x7f) out += ch;
    else if (ch !== " " && NONPRINTABLE.test(ch)) {
      out += cp < 0x100 ? "\\x" + hex(cp, 2) : cp < 0x10000 ? "\\u" + hex(cp, 4) : "\\U" + hex(cp, 8);
    } else out += ch;
  }
  return out + quote;
}

/** Python `repr(value)` of a decoded JSON value. */
export function pyReprValue(v: unknown): string {
  if (v === null || v === undefined) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "string") return pyReprStr(v);
  if (typeof v === "bigint") return v.toString();
  if (typeof v === "number") return Number.isInteger(v) ? (Object.is(v, -0) ? "0" : String(BigInt(v))) : pyRepr(v);
  if (v instanceof PyFloat) return pyRepr(v.value);
  if (Array.isArray(v)) return "[" + v.map(pyReprValue).join(", ") + "]";
  if (isDict(v)) return "{" + dictEntries(v).map(([k, x]) => pyReprStr(k) + ": " + pyReprValue(x)).join(", ") + "}";
  throw new TypeError("pyReprValue: unsupported value");
}

/** `type(value).__name__` for a decoded JSON value. */
export function pyTypeName(v: unknown): string {
  if (v === null || v === undefined) return "NoneType";
  if (typeof v === "boolean") return "bool";
  if (typeof v === "string") return "str";
  if (typeof v === "bigint") return "int";
  if (typeof v === "number") return Number.isInteger(v) ? "int" : "float";
  if (v instanceof PyFloat) return "float";
  if (Array.isArray(v)) return "list";
  if (v instanceof Uint8Array) return "bytes";
  if (isDict(v)) return "dict";
  return "object";
}

function escapeJsonString(s: string): string {
  let out = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 0x22) out += '\\"';
    else if (c === 0x5c) out += "\\\\";
    else if (c === 0x0a) out += "\\n";
    else if (c === 0x0d) out += "\\r";
    else if (c === 0x09) out += "\\t";
    else if (c === 0x08) out += "\\b";
    else if (c === 0x0c) out += "\\f";
    else if (c < 0x20) out += "\\u" + hex(c, 4);
    else out += s[i];
  }
  return out + '"';
}

function encode(v: unknown, indent: number, level: number): string {
  if (v === null || v === undefined) return "null";
  if (v === true) return "true";
  if (v === false) return "false";
  if (typeof v === "string") return escapeJsonString(v);
  if (typeof v === "bigint") return v.toString();
  const kind = numKind(v);
  if (kind !== null) {
    const x = v instanceof PyFloat ? v.value : (v as number);
    if (kind === "int") return pyReprValue(v);
    if (Number.isNaN(x)) return "NaN";
    if (x === Infinity) return "Infinity";
    if (x === -Infinity) return "-Infinity";
    return pyRepr(x);
  }
  const pad = " ".repeat(indent * (level + 1));
  const end = " ".repeat(indent * level);
  if (Array.isArray(v)) {
    if (v.length === 0) return "[]";
    return "[\n" + pad + v.map((x) => encode(x, indent, level + 1)).join(",\n" + pad) + "\n" + end + "]";
  }
  if (isDict(v)) {
    const entries = dictEntries(v);
    if (entries.length === 0) return "{}";
    return "{\n" + pad + entries.map(([k, x]) => escapeJsonString(k) + ": " + encode(x, indent, level + 1)).join(",\n" + pad) + "\n" + end + "}";
  }
  throw new TypeError("dumps: unsupported value");
}

/** Python `json.dumps(value, indent=indent, ensure_ascii=False)`. */
export function jsonDumps(value: unknown, indent = 2): string {
  return encode(value, indent, 0);
}
