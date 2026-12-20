/**
 * Stage 2: decoded data to a normalized spec, or every problem found.
 *
 * The result is a fresh structure (never the caller's objects) with each default filled in, so
 * the build stage needs no checks of its own. Problems are collected rather than raised one at a
 * time, each with a JSON pointer, so a client can fix them all in one round. Validation also
 * checks what would otherwise only fail at render time: icon names, theme names and the math
 * markup in labels. Those three checks depend on modules ported later, so they are reached
 * through {@link setSpecHooks}.
 *
 * Normalized values: objects are plain objects with the Python key order; `width`, `height` and
 * `at` entries are {@link PyFloat}s (Python floats); `metadata` is a `Map` (key order, numeric-
 * looking keys). `dumps` of the result is byte-identical to Python's.
 */
import * as m from "./model.js";
import { type Issue, SpecError, issue } from "./model.js";
import {
  PyFloat,
  type PyValue,
  cpLen,
  cpSlice,
  dictEntries,
  dictGet,
  dictHas,
  dictLen,
  isDict,
  numKind,
  pyReprValue,
} from "./pyvalue.js";

/** Python's `OverflowError`, raised for an int too large for a float. */
export class OverflowError extends Error {
  override name = "OverflowError";
}

/** The three checks that need modules outside the spec package. */
export interface SpecHooks {
  /** `theme.list_themes()`. */
  themes(): readonly string[];
  /** `ShapeLibrary().has_icon(name)`. */
  iconOk(name: string): boolean;
  /** The message of the error `text.rich.layout(text)` raises for `text` (called only if it holds `$`), else null. */
  markupError(text: string): string | null;
}

const unset = (what: string) => (): never => {
  throw new Error(`spec hooks: ${what} is not configured; call setSpecHooks()`);
};
let hooks: SpecHooks = { themes: unset("themes"), iconOk: unset("iconOk"), markupError: unset("markupError") };

/** Install the theme list, icon lookup and label-markup check (later waves wire the real ones). */
export function setSpecHooks(next: Partial<SpecHooks>): void {
  hooks = { ...hooks, ...next };
}

/** The installed hooks (the schema builder reads the theme list here). */
export function getSpecHooks(): SpecHooks {
  return hooks;
}

type Dict = Map<string, PyValue> | { [k: string]: PyValue };

export interface NormGroup {
  id: string;
  label: string;
  parent?: string;
}
export interface NormNode {
  id: string;
  label: string;
  kind: string;
  icon?: string;
  group?: string;
  width: PyFloat;
  height: PyFloat;
  at?: [PyFloat, PyFloat];
  metadata?: Map<string, string>;
}
export interface NormEdge {
  from: string;
  to: string;
  label: string;
  style: string;
  arrow: string;
  color?: string;
  routing?: string;
}
export interface NormSpec {
  version: number;
  title: string;
  theme: string;
  layout: string;
  direction: string;
  caption?: string;
  groups: NormGroup[];
  nodes: NormNode[];
  edges: NormEdge[];
}

function markupError(text: string): string | null {
  if (!text.includes("$")) return null;
  const msg = hooks.markupError(text);
  return msg === null ? null : `bad label markup: ${msg}`;
}

/** `{value:g}` for the whole-number limits used in range messages. */
function fmtG(x: number): string {
  return String(x);
}

class Checker {
  issues: Issue[] = [];

  add(path: string, message: string): void {
    this.issues.push(issue(path, message));
  }

  keys(obj: Dict, allowed: readonly string[], path: string): void {
    for (const [key] of dictEntries(obj)) {
      if (!allowed.includes(key)) {
        const hint = key === "shape" || key === "type" ? " (use 'kind')" : "";
        this.add(`${path}/${esc(key)}`, `unknown key ${pyReprValue(key)}${hint}; allowed: ${allowed.join(", ")}`);
      }
    }
  }

  text(obj: Dict, key: string, path: string, limit: number, dflt: string | null = null): string | null {
    if (!dictHas(obj, key)) return dflt;
    const value = dictGet(obj, key);
    if (typeof value !== "string") {
      this.add(`${path}/${key}`, `must be a string, not ${typeName(value)}`);
      return dflt;
    }
    const n = cpLen(value);
    if (n > limit) {
      this.add(`${path}/${key}`, `is ${n} characters; the limit is ${limit}`);
      return dflt;
    }
    if (value.includes("\x00")) {
      this.add(`${path}/${key}`, "must not contain NUL characters");
      return dflt;
    }
    const bad = markupError(value);
    if (bad) this.add(`${path}/${key}`, bad);
    return value;
  }

  choice(obj: Dict, key: string, path: string, options: readonly string[], dflt: string | null): string | null {
    if (!dictHas(obj, key)) return dflt;
    const value = dictGet(obj, key);
    if (typeof value !== "string" || !options.includes(value)) {
      this.add(`${path}/${key}`, `${pyReprValue(value)} is not one of: ${options.join(", ")}`);
      return dflt;
    }
    return value;
  }

  ident(obj: Dict, key: string, path: string, required = true): string | null {
    if (!dictHas(obj, key)) {
      if (required) this.add(`${path}/${key}`, "is required");
      return null;
    }
    const value = dictGet(obj, key);
    if (typeof value !== "string" || !m.ID_RE.test(value)) {
      this.add(
        `${path}/${key}`,
        `${pyReprValue(value)} is not an id (letters, digits, '_' and '-', starting with a letter or '_', at most 64 characters)`,
      );
      return null;
    }
    return value;
  }

  number(value: PyValue | undefined, path: string, lo: number, hi: number): PyFloat | null {
    const kind = numKind(value);
    if (typeof value === "boolean" || kind === null) {
      this.add(path, `must be a number, not ${typeName(value)}`);
      return null;
    }
    const exact = value instanceof PyFloat ? value.value : (value as number | bigint);
    if (typeof exact === "bigint" && !Number.isFinite(Number(exact))) throw new OverflowError("int too large to convert to float");
    const asFloat = Number(exact);
    if (!Number.isFinite(asFloat) || !(lo <= exact && exact <= hi)) {
      this.add(path, `${pyReprValue(value)} is outside ${fmtG(lo)}..${fmtG(hi)}`);
      return null;
    }
    return new PyFloat(asFloat);
  }

  array(obj: Dict, key: string, path: string, limit: number): PyValue[] {
    if (!dictHas(obj, key)) return [];
    const value = dictGet(obj, key);
    if (!Array.isArray(value)) {
      this.add(`${path}/${key}`, `must be an array, not ${typeName(value)}`);
      return [];
    }
    if (value.length > limit) {
      this.add(`${path}/${key}`, `has ${value.length} items; the limit is ${limit}`);
      return [];
    }
    return value;
  }
}

/** `key` as one JSON-pointer segment (RFC 6901), cut to 64 characters. */
function esc(key: string): string {
  return cpSlice(key, 64).replace(/~/g, "~0").replace(/\//g, "~1");
}

function typeName(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean") return "a boolean";
  if (typeof value === "string") return "a string";
  if (numKind(value) !== null) return "a number";
  if (Array.isArray(value)) return "an array";
  if (isDict(value)) return "an object";
  return "a value";
}

/** Python `str.strip()` is empty: only Unicode whitespace. */
const PY_BLANK = /^[\t\n\v\f\r\x1c-\x1f \x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]*$/;

function items<T>(c: Checker, raw: PyValue[], path: string, fn: (c: Checker, d: Dict, path: string) => T | null): T[] {
  const out: T[] = [];
  raw.forEach((item, i) => {
    const where = `${path}/${i}`;
    if (!isDict(item)) {
      c.add(where, `must be an object, not ${typeName(item)}`);
      return;
    }
    const got = fn(c, item, where);
    if (got !== null) out.push(got);
  });
  return out;
}

function group(c: Checker, g: Dict, path: string): NormGroup | null {
  c.keys(g, m.GROUP_KEYS, path);
  const gid = c.ident(g, "id", path);
  const out: NormGroup = { id: gid as string, label: c.text(g, "label", path, m.MAX_LABEL_CHARS, gid) as string };
  const parent = c.ident(g, "parent", path, false);
  if (parent) out.parent = parent;
  return gid ? out : null;
}

function metadata(c: Checker, raw: PyValue, path: string): Map<string, string> | null {
  if (!isDict(raw)) {
    c.add(path, `must be an object, not ${typeName(raw)}`);
    return null;
  }
  if (dictLen(raw) > m.MAX_METADATA_ITEMS) {
    c.add(path, `has ${dictLen(raw)} entries; the limit is ${m.MAX_METADATA_ITEMS}`);
    return null;
  }
  const out = new Map<string, string>();
  for (const [key, value] of dictEntries(raw)) {
    if (cpLen(key) > m.MAX_METADATA_KEY_CHARS || PY_BLANK.test(key)) {
      c.add(`${path}/${esc(key)}`, `key must be 1..${m.MAX_METADATA_KEY_CHARS} characters`);
    } else if (typeof value !== "string" || cpLen(value) > m.MAX_METADATA_VALUE_CHARS) {
      c.add(`${path}/${esc(key)}`, `must be a string of at most ${m.MAX_METADATA_VALUE_CHARS} characters`);
    } else {
      out.set(key, value);
    }
  }
  return out;
}

function node(c: Checker, n: Dict, path: string): NormNode | null {
  c.keys(n, m.NODE_KEYS, path);
  const nid = c.ident(n, "id", path);
  const out = {
    id: nid as string,
    label: c.text(n, "label", path, m.MAX_LABEL_CHARS, nid) as string,
    kind: c.choice(n, "kind", path, m.KINDS, "box") as string,
  } as NormNode;
  if (dictHas(n, "icon")) {
    const icon = dictGet(n, "icon");
    if (typeof icon !== "string" || cpLen(icon) > 64 || !hooks.iconOk(icon)) {
      c.add(`${path}/icon`, `unknown icon ${pyReprValue(icon)}; list them with \`diagrams-as-code icons\` or the list_icons MCP tool`);
    } else {
      out.icon = icon;
    }
  }
  const grp = c.ident(n, "group", path, false);
  if (grp) out.group = grp;
  for (const [key, dflt] of [
    ["width", m.DEFAULT_NODE_WIDTH],
    ["height", m.DEFAULT_NODE_HEIGHT],
  ] as const) {
    const size = dictHas(n, key) ? c.number(dictGet(n, key), `${path}/${key}`, m.MIN_SIZE, m.MAX_SIZE) : null;
    out[key] = size === null ? new PyFloat(dflt) : size;
  }
  if (dictHas(n, "at")) {
    const at = dictGet(n, "at");
    if (!Array.isArray(at) || at.length !== 2) {
      c.add(`${path}/at`, "must be [x, y]");
    } else {
      const xy = at.map((v, i) => c.number(v, `${path}/at/${i}`, 0.0, m.MAX_COORD));
      if (!xy.includes(null)) out.at = xy as [PyFloat, PyFloat];
    }
  }
  if (dictHas(n, "metadata")) {
    const meta = metadata(c, dictGet(n, "metadata") as PyValue, `${path}/metadata`);
    if (meta && meta.size) out.metadata = meta;
  }
  return nid ? out : null;
}

function edge(c: Checker, e: Dict, path: string): NormEdge | null {
  c.keys(e, m.EDGE_KEYS, path);
  const out = {
    from: c.ident(e, "from", path),
    to: c.ident(e, "to", path),
    label: c.text(e, "label", path, m.MAX_LABEL_CHARS, ""),
    style: c.choice(e, "style", path, m.EDGE_STYLES, "solid"),
    arrow: c.choice(e, "arrow", path, m.ARROWS, "forward"),
  } as unknown as NormEdge;
  if (dictHas(e, "color")) {
    const color = dictGet(e, "color");
    if (typeof color !== "string" || !m.COLOR_RE.test(color)) {
      c.add(`${path}/color`, `${pyReprValue(color)} is not a colour (#rgb, #rrggbb or a CSS name)`);
    } else {
      out.color = color;
    }
  }
  const routing = c.choice(e, "routing", path, m.ROUTINGS, null);
  if (routing) out.routing = routing;
  return out.from && out.to ? out : null;
}

/** `gid`'s ancestors, nearest first; stops (without looping) at a cycle. */
function ancestors(gid: string, parents: Map<string, string | null | undefined>): string[] {
  const chain: string[] = [];
  let cur = parents.get(gid);
  while (cur !== null && cur !== undefined && !chain.includes(cur) && cur !== gid) {
    chain.push(cur);
    cur = parents.get(cur);
  }
  return chain;
}

/** Uniqueness, dangling references, cycles, empty groups and impossible edges. */
function references(c: Checker, spec: NormSpec): void {
  const seen = new Map<string, string>();
  for (const [kind, list] of [
    ["groups", spec.groups],
    ["nodes", spec.nodes],
  ] as const) {
    list.forEach((item, i) => {
      if (seen.has(item.id)) {
        c.add(`/${kind}/${i}/id`, `duplicate id ${pyReprValue(item.id)} (first used in ${seen.get(item.id)}); node and group ids share one namespace`);
      } else {
        seen.set(item.id, `/${kind}/${i}`);
      }
    });
  }
  const groups = new Map<string, NormGroup>();
  for (const g of spec.groups) groups.set(g.id, g);
  const parents = new Map<string, string | null | undefined>();
  for (const g of spec.groups) parents.set(g.id, g.parent ?? null);
  spec.groups.forEach((g, i) => {
    if (g.parent !== undefined && !groups.has(g.parent)) {
      c.add(`/groups/${i}/parent`, `no group has id ${pyReprValue(g.parent)}`);
      parents.set(g.id, null);
    }
  });
  spec.groups.forEach((g, i) => {
    let cur: string | null | undefined = g.id;
    const chain: string[] = [];
    while (cur !== null && cur !== undefined && !chain.includes(cur)) {
      chain.push(cur);
      cur = parents.get(cur);
    }
    if (cur !== null && cur !== undefined) {
      c.add(`/groups/${i}/parent`, `group ${pyReprValue(g.id)} is inside itself (a parent cycle)`);
      parents.set(g.id, null);
    } else if (chain.length > m.MAX_GROUP_DEPTH) {
      c.add(`/groups/${i}/parent`, `groups nest ${chain.length} deep; the limit is ${m.MAX_GROUP_DEPTH}`);
    }
  });
  const filled = new Set<string>();
  const nodes = new Set(spec.nodes.map((n) => n.id));
  spec.nodes.forEach((n, i) => {
    if (n.group !== undefined) {
      if (!groups.has(n.group)) {
        c.add(`/nodes/${i}/group`, `no group has id ${pyReprValue(n.group)}`);
      } else {
        filled.add(n.group);
        for (const a of ancestors(n.group, parents)) filled.add(a);
      }
    }
    if (spec.layout === "manual" && n.at === undefined) c.add(`/nodes/${i}/at`, "is required when layout is 'manual'");
  });
  spec.groups.forEach((g, i) => {
    if (!filled.has(g.id)) c.add(`/groups/${i}`, `group ${pyReprValue(g.id)} contains no nodes`);
  });
  const member = new Map<string, string | undefined>();
  for (const n of spec.nodes) member.set(n.id, n.group);
  spec.edges.forEach((e, i) => {
    for (const end of ["from", "to"] as const) {
      if (!nodes.has(e[end]) && !groups.has(e[end])) c.add(`/edges/${i}/${end}`, `no node or group has id ${pyReprValue(e[end])}`);
    }
    if (e.from === e.to) {
      c.add(`/edges/${i}`, `edge from ${pyReprValue(e.from)} to itself; self-loops are not supported`);
      return;
    }
    for (const [outer, inner] of [
      [e.from, e.to],
      [e.to, e.from],
    ] as const) {
      const home = nodes.has(inner) ? member.get(inner) : inner;
      if (groups.has(outer) && home !== undefined && home !== null && [home, ...ancestors(home, parents)].includes(outer)) {
        c.add(`/edges/${i}`, `edge joins group ${pyReprValue(outer)} to ${pyReprValue(inner)}, which is inside it`);
        break;
      }
    }
  });
}

/** Python `not isinstance(v, bool) and v == 1` for a decoded value. */
function isVersionOne(v: unknown): boolean {
  if (typeof v === "boolean" || typeof v === "bigint") return false;
  if (v instanceof PyFloat) return v.value === m.SPEC_VERSION;
  return typeof v === "number" && v === m.SPEC_VERSION;
}

/** Check decoded spec `data` and return it normalized. Throws {@link SpecError}. */
export function validateSpec(data: unknown): NormSpec {
  const c = new Checker();
  if (!isDict(data)) throw new SpecError([issue("", `a spec must be a JSON object, not ${typeName(data)}`)]);
  c.keys(data, m.ROOT_KEYS, "");
  const version = dictGet(data, "version");
  if (!dictHas(data, "version")) {
    c.add("/version", `is required; use ${m.SPEC_VERSION}`);
  } else if (!isVersionOne(version)) {
    c.add("/version", `${pyReprValue(version)} is not supported; this release reads version ${m.SPEC_VERSION}`);
  }
  if (dictHas(data, "$schema") && typeof dictGet(data, "$schema") !== "string") c.add("/$schema", "must be a string");
  const spec = {
    version: m.SPEC_VERSION,
    title: c.text(data, "title", "", m.MAX_TITLE_CHARS, m.ROOT_DEFAULTS.title),
    theme: c.choice(data, "theme", "", hooks.themes(), m.ROOT_DEFAULTS.theme),
    layout: c.choice(data, "layout", "", m.LAYOUTS, m.ROOT_DEFAULTS.layout),
    direction: c.choice(data, "direction", "", m.DIRECTIONS, m.ROOT_DEFAULTS.direction),
  } as unknown as NormSpec;
  const caption = c.text(data, "caption", "", m.MAX_CAPTION_CHARS);
  if (caption) spec.caption = caption;
  if (!dictHas(data, "nodes")) c.add("/nodes", "is required: a spec needs at least one node");
  const rawNodes = c.array(data, "nodes", "", m.MAX_NODES);
  const nodesValue = dictGet(data, "nodes");
  if (dictHas(data, "nodes") && Array.isArray(nodesValue) && nodesValue.length === 0) c.add("/nodes", "must hold at least one node");
  spec.groups = items(c, c.array(data, "groups", "", m.MAX_GROUPS), "/groups", group);
  spec.nodes = items(c, rawNodes, "/nodes", node);
  spec.edges = items(c, c.array(data, "edges", "", m.MAX_EDGES), "/edges", edge);
  if (!c.issues.length) references(c, spec);
  if (c.issues.length) throw new SpecError(c.issues);
  return spec;
}

