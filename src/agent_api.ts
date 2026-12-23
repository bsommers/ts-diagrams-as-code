/**
 * Machine-facing helpers shared by the CLI and the MCP server.
 *
 * Pure functions that turn the library's facts into plain JSON-able data: a reference of the
 * public API built by introspection of the package's runtime exports, the example gallery
 * (domains, titles, source), the capability manifest, structured lint findings and structured
 * errors. The CLI (`--json`, `api`, `examples`, `source`) and the MCP tools (`describe_api`,
 * `list_domains`, `get_example`, `capabilities`, ...) both call these, so the two surfaces
 * cannot drift apart.
 *
 * Nothing here runs a diagram script or touches the network. Only the example gallery and the
 * capability manifest read files (`node:fs`).
 *
 * Differences from the Python module, forced by the language: JavaScript keeps no docstrings or
 * type annotations at run time, so an API entry's `summary` is empty and its `signature` is the
 * parameter list as written in the source. Example scripts are `.ts`, `.mts`, `.js` or `.mjs`
 * files that export `diagram()`.
 */
import { readFileSync, readdirSync, existsSync, lstatSync, realpathSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { PyFloat, jsonDumps } from "./spec/pyvalue.js";

/** Stable machine-readable error codes. A client may switch on these. */
export const ERROR_CODES: readonly string[] = [
  "invalid_argument", // a missing, mistyped or out-of-range argument
  "invalid_spec", // a declarative diagram spec failed to parse or validate
  "path_outside_root", // a path resolves outside the server root
  "not_found", // a named path, example or capability does not exist
  "no_scripts", // a directory holds no diagram scripts
  "script_error", // the script raised, exited or defined no diagram()
  "timeout", // the script ran past the wall-clock limit
  "resource_limit", // the script was killed for CPU or memory
  "sandbox_failure", // the sandboxed process ended without a result
  "output_error", // a file could not be written or an output name is unsafe
  "internal_error", // a bug in the server, not in the request
];

/** Largest `source` accepted by render_source / lint_source. */
export const MAX_SOURCE_CHARS = 200_000;
/** Largest SVG/BOM/source text returned inline. */
export const MAX_INLINE_CHARS = 100_000;
/** Budget for one API reference document. */
export const MAX_API_CHARS = 60_000;
/** Methods listed for one class. */
export const MAX_MEMBERS = 80;

/** The package name that the module column of the API reference uses. */
export const PACKAGE = "ts-diagrams-as-code";
/** Kit modules documented beside the names the package exports. */
export const KIT_MODULES: readonly string[] = ["output", "plot", "draft", "sequence", "gantt"];

/** File extensions a diagram script may have. */
export const SCRIPT_EXTENSIONS: readonly string[] = [".ts", ".mts", ".js", ".mjs"];

const PLAIN = /^[A-Za-z0-9_][A-Za-z0-9_.\-]*\n?$/;

// --- errors ---------------------------------------------------------------------------------

/** The one shape every machine-readable error takes. */
export function errorDict(code: string, message: string, line: number | null = null): { code: string; message: string; line?: number } {
  const err: { code: string; message: string; line?: number } = { code, message };
  if (line !== null && line !== undefined) err.line = line;
  return err;
}

function realpath(p: string): string {
  try {
    return resolve(p);
  } catch {
    return p;
  }
}

/**
 * The line in the user's `script` that raised `exc`, from its stack: the innermost frame in
 * that file, or the position of a syntax error reported against it. `null` when unknown.
 */
export function scriptLine(exc: unknown, script: string): number | null {
  const stack = exc instanceof Error ? exc.stack : typeof exc === "string" ? exc : undefined;
  if (!stack) return null;
  const target = realpath(script);
  const asUrl = "file://" + target;
  for (const raw of stack.split("\n")) {
    const m = /(file:\/\/[^\s()]+?|(?:[A-Za-z]:)?[^\s()]+?):(\d+)(?::\d+)?\)?\s*$/.exec(raw.trim());
    if (!m) continue;
    let where = m[1]!;
    if (where.startsWith("file://")) {
      try {
        where = fileURLToPath(where.replace(/\?.*$/, ""));
      } catch {
        where = where.replace(/\?.*$/, "");
      }
    }
    where = where.replace(/\?.*$/, "");
    if (realpath(where) === target || where === asUrl) return Number(m[2]);
  }
  return null;
}

/** Replace each absolute path in `names` (path to placeholder) in `text`, longest path first. */
export function scrub(text: string, names: Record<string, string> | Map<string, string>): string {
  const pairs = names instanceof Map ? [...names.entries()] : Object.entries(names);
  pairs.sort((a, b) => b[0].length - a[0].length);
  for (const [path, placeholder] of pairs) {
    if (path) text = text.split(path).join(placeholder);
  }
  return text;
}

/** `value` if it is a plain file stem or name, else `ValueError`-style `Error`. */
export function plainName(value: unknown, what: string): string {
  if (typeof value !== "string" || !PLAIN.test(value) || value.includes("..")) {
    throw new PlainNameError(`${what} ${pyRepr(value)} is not a plain name`);
  }
  return value;
}

/** Raised by {@link plainName}; Python's `ValueError`. */
export class PlainNameError extends Error {
  override name = "ValueError";
}

function pyRepr(v: unknown): string {
  if (typeof v === "string") {
    const q = v.includes("'") && !v.includes('"') ? '"' : "'";
    return q + v.replace(/\\/g, "\\\\").replace(new RegExp(q, "g"), "\\" + q).replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t") + q;
  }
  if (v === null || v === undefined) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  return String(v);
}

// --- lint findings ----------------------------------------------------------------------------

export { findingsJson } from "./audit.js";

// --- public API reference ----------------------------------------------------------------------

/** One documented name. */
export interface ApiEntry {
  name: string;
  module: string;
  kind: "class" | "function" | "constant";
  signature: string | null;
  summary: string;
  members?: { name: string; kind: string; signature: string | null; summary: string }[];
}

/** The result of {@link apiReference}. */
export interface ApiReference {
  total: number;
  returned: number;
  truncated: boolean;
  entries: ApiEntry[];
  modules: string[];
}

function kindOf(obj: unknown): "class" | "function" | "constant" {
  if (typeof obj === "function") return /^class\b/.test(Function.prototype.toString.call(obj)) ? "class" : "function";
  return "constant";
}

/** The text between the matching parentheses that open at `from` in `src`, whitespace collapsed. */
function parenthesized(src: string, from: number): string | null {
  const open = src.indexOf("(", from);
  if (open < 0) return null;
  let depth = 0;
  let quote = "";
  for (let i = open; i < src.length; i++) {
    const c = src[i]!;
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = "";
      continue;
    }
    if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return src.slice(open, i + 1).replace(/\s+/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")");
  }
  return null;
}

/** `(a, b = 1)` for a function or the constructor of a class, as written in the source. */
export function signatureOf(obj: unknown): string | null {
  if (typeof obj !== "function") return null;
  let src: string;
  try {
    src = Function.prototype.toString.call(obj);
  } catch {
    return "(...)";
  }
  if (/^class\b/.test(src)) {
    const m = /\bconstructor\s*\(/.exec(src);
    return m ? (parenthesized(src, m.index) ?? "(...)") : "()";
  }
  if (/^\s*(?:async\s+)?[A-Za-z_$][\w$]*\s*=>/.test(src)) {
    const m = /^\s*(?:async\s+)?([A-Za-z_$][\w$]*)\s*=>/.exec(src)!;
    return `(${m[1]})`;
  }
  return parenthesized(src, 0) ?? "(...)";
}

function summaryOf(obj: unknown): string {
  if (typeof obj === "function") return "";
  if (obj === null) return "null instance";
  return `${typeof obj === "object" ? ((obj as object).constructor?.name ?? "object") : typeof obj} instance`;
}

function membersOf(cls: Function): NonNullable<ApiEntry["members"]> {
  const found = new Map<string, { name: string; kind: string; signature: string | null; summary: string }>();
  for (let proto = cls.prototype as object | null; proto && proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) {
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (name === "constructor" || name.startsWith("_") || name.startsWith("#") || found.has(name)) continue;
      const desc = Object.getOwnPropertyDescriptor(proto, name)!;
      if (desc.get || desc.set) found.set(name, { name, kind: "property", signature: null, summary: "" });
      else if (typeof desc.value === "function") found.set(name, { name, kind: "method", signature: signatureOf(desc.value), summary: "" });
    }
  }
  return [...found.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).slice(0, MAX_MEMBERS);
}

function isModuleNamespace(v: unknown): boolean {
  return v !== null && typeof v === "object" && (v as { [Symbol.toStringTag]?: string })[Symbol.toStringTag] === "Module";
}

/** Hook: the module namespaces the reference documents, `(module name, exports)`. Replaceable in tests. */
export const apiSources: { load: () => Promise<[string, Record<string, unknown>][]> } = {
  async load() {
    const out: [string, Record<string, unknown>][] = [];
    const top = (await import("./index.js")) as Record<string, unknown>;
    out.push([PACKAGE, top]);
    for (const kit of KIT_MODULES) {
      try {
        // A kit module that is not part of this build is skipped.
        const mod = (await import(/* @vite-ignore */ `./${kit}.js`)) as Record<string, unknown>;
        out.push([`${PACKAGE}/${kit}`, mod]);
      } catch (exc) {
        if ((exc as { code?: string }).code !== "ERR_MODULE_NOT_FOUND" && !/Cannot find module|Failed to load url|Failed to resolve/i.test(String((exc as Error)?.message))) throw exc;
      }
    }
    return out;
  },
};

function sortedNames(mod: Record<string, unknown>): string[] {
  return Object.keys(mod)
    .filter((n) => !n.startsWith("_") && n !== "default" && !isModuleNamespace(mod[n]))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Structured reference of the public API.
 *
 * `name` filters: an exact (case-insensitive) name, else a kit module (`plot`, `gantt`...), else a
 * substring. A match of up to three names lists each class's public methods. The result is cut to
 * `maxChars` of JSON (`truncated`).
 */
export async function apiReference(name: string | null | undefined = null, maxChars: number = MAX_API_CHARS): Promise<ApiReference> {
  const sources = await apiSources.load();
  const lookup = new Map<string, Record<string, unknown>>(sources);
  let pairs: [string, string][] = [];
  for (const [mod, ns] of sources) for (const n of sortedNames(ns)) pairs.push([mod, n]);
  if (name) {
    let key = name.trim().toLowerCase();
    for (const prefix of [`${PACKAGE}/`, `${PACKAGE}.`, "diagrams_as_code."]) if (key.startsWith(prefix)) key = key.slice(prefix.length);
    const exact = pairs.filter((p) => p[1].toLowerCase() === key);
    const kit = pairs.filter((p) => p[0].toLowerCase() === `${PACKAGE}/${key}`);
    pairs = exact.length ? exact : kit.length ? kit : pairs.filter((p) => p[1].toLowerCase().includes(key));
  }
  const detailed = Boolean(name) && pairs.length <= 3;
  const entries: ApiEntry[] = pairs.map(([mod, n]) => {
    const obj = lookup.get(mod)![n];
    const entry: ApiEntry = { name: n, module: mod, kind: kindOf(obj), signature: signatureOf(obj), summary: summaryOf(obj) };
    if (detailed && entry.kind === "class") entry.members = membersOf(obj as Function);
    return entry;
  });
  let size = 0;
  const kept: ApiEntry[] = [];
  for (const e of entries) {
    size += JSON.stringify(e).length;
    if (size > maxChars) break;
    kept.push(e);
  }
  return {
    total: entries.length,
    returned: kept.length,
    truncated: kept.length < entries.length,
    entries: kept,
    modules: [PACKAGE, ...KIT_MODULES.map((k) => `${PACKAGE}/${k}`)],
  };
}

/** Human-readable lines for {@link apiReference} (`api` without `--json`). */
export function formatApi(ref: ApiReference): string {
  const lines: string[] = [];
  for (const e of ref.entries) {
    lines.push(`${e.module}.${e.name}${e.signature ?? ""}  [${e.kind}]`);
    if (e.summary) lines.push(`    ${e.summary}`);
    for (const m of e.members ?? []) lines.push(`    .${m.name}${m.signature ?? ""}  ${m.summary}`.trimEnd());
  }
  if (ref.truncated) lines.push(`... ${ref.total - ref.returned} more; pass a NAME to narrow`);
  return lines.join("\n");
}

// --- diagram scripts ---------------------------------------------------------------------------

/** True if `name` is a file name a diagram script may have (not a `.d.ts` declaration file). */
export function isScriptName(name: string): boolean {
  if (/\.d\.[cm]?ts$/.test(name)) return false;
  return SCRIPT_EXTENSIONS.some((e) => name.endsWith(e));
}

/** The file name without its script extension. */
export function scriptStem(name: string): string {
  const ext = SCRIPT_EXTENSIONS.find((e) => name.endsWith(e));
  return ext ? name.slice(0, -ext.length) : name;
}

const DIAGRAM_EXPORT = [
  /^[ \t]*export\s+(?:default\s+)?(?:async\s+)?function\s*\*?\s*diagram\b/m,
  /^[ \t]*export\s+(?:const|let|var)\s+diagram\b/m,
  /^[ \t]*export\s*\{[^}]*\bdiagram\b[^}]*\}/m,
];

/** True if the source text of a script exports `diagram` (how helper modules are told apart). */
export function exportsDiagram(text: string): boolean {
  return DIAGRAM_EXPORT.some((re) => re.test(text));
}

// --- example gallery ---------------------------------------------------------------------------

/** Python `sorted(path.rglob(...))`: compare by path parts. */
function comparePaths(a: string[], b: string[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i]! < b[i]!) return -1;
    if (a[i]! > b[i]!) return 1;
  }
  return a.length - b.length;
}

/** Every file below `dir` (not following directory symlinks, skipping `node_modules`) as relative part lists, in path order. */
export function walkFiles(dir: string): string[][] {
  const out: string[][] = [];
  const visit = (parts: string[]): void => {
    for (const ent of readdirSync(join(dir, ...parts), { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (ent.name !== "node_modules") visit([...parts, ent.name]);
      } else if (ent.isFile() || ent.isSymbolicLink()) out.push([...parts, ent.name]);
    }
  };
  visit([]);
  return out.sort(comparePaths);
}

function here(): string {
  return dirname(fileURLToPath(import.meta.url));
}

/** `root/examples` if present, else the ones the package ships (`dist/examples`) or a source checkout's. */
export function findExamplesDir(root: string): string | null {
  for (const cand of [join(root, "examples"), join(here(), "examples"), resolve(here(), "..", "examples")]) {
    if (existsSync(cand) && statSync(cand).isDirectory()) return cand;
  }
  return null;
}

function titleOf(text: string, stem: string): string {
  const block = /^\s*(?:\/\/[^\n]*\n\s*)*\/\*\*?([\s\S]*?)\*\//.exec(text);
  const lead = block ? block[1]!.split("\n").map((l) => l.replace(/^\s*\*?\s?/, "").trim()).find((l) => l) : undefined;
  if (lead) return lead;
  const line = /^\s*\/\/\s*(.+)$/m.exec(text);
  if (line && text.trimStart().startsWith("//")) return line[1]!.trim();
  const bare = stem.replace(/^\d+_/, "").replace(/_/g, " ");
  return bare.charAt(0).toUpperCase() + bare.slice(1).toLowerCase();
}

/** One entry of the example gallery. */
export interface ExampleInfo {
  domain: string;
  name: string;
  title: string;
  script: string;
  svg: string | null;
}

/** Every example script: `{domain, name, title, script, svg}` (paths relative to `examples`). */
export function listExamples(examples: string, domain: string | null = null): ExampleInfo[] {
  const out: ExampleInfo[] = [];
  for (const rel of walkFiles(examples)) {
    const file = rel[rel.length - 1]!;
    if (!isScriptName(file)) continue;
    const dom = rel.length > 1 ? rel[0]! : "root";
    const full = join(examples, ...rel);
    if (lstatSync(full).isSymbolicLink() || (domain && dom !== domain)) continue;
    let text: string;
    try {
      text = readFileSync(full, "utf8");
    } catch {
      continue;
    }
    if (!exportsDiagram(text)) continue;
    const stem = scriptStem(file);
    const name = rel.length > 1 ? [...rel.slice(1, -1), stem].join("/") : stem;
    const svgRel = [...rel.slice(0, -1), stem + ".svg"];
    out.push({
      domain: dom,
      name,
      title: titleOf(text, stem),
      script: rel.join("/"),
      svg: existsSync(join(examples, ...svgRel)) ? svgRel.join("/") : null,
    });
  }
  return out;
}

/** `{domain, count, titles}` for every example domain, sorted by name. */
export function domains(examples: string): { domain: string; count: number; titles: string[] }[] {
  const grouped = new Map<string, string[]>();
  for (const ex of listExamples(examples)) {
    if (!grouped.has(ex.domain)) grouped.set(ex.domain, []);
    grouped.get(ex.domain)!.push(ex.title);
  }
  return [...grouped.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([domain, titles]) => ({ domain, count: titles.length, titles }));
}

function bare(name: string): string {
  return name.slice(name.lastIndexOf("/") + 1).replace(/^\d+_/, "");
}

/** Raised when an example does not exist or is ambiguous; Python's `LookupError`. */
export class LookupError extends Error {
  override name = "LookupError";
}

/** An example's source and committed SVG. */
export interface ExampleSource {
  domain: string;
  name: string;
  title: string;
  script: string;
  source: string;
  source_truncated: boolean;
  svg?: string;
  svg_truncated?: boolean;
}

/** Text of a file under `examples`; a symlink that leads out of it is treated as missing. */
function readInside(examples: string, path: string): string {
  const real = realpathSync(join(examples, ...path.split("/")));
  if (!real.startsWith(realpathSync(examples) + sep)) throw new LookupError(`example file ${pyRepr(path)} is outside the examples directory`);
  return readFileSync(real, "utf8");
}

/**
 * An example's source and committed SVG. `LookupError` if there is no match.
 *
 * `name` is the file stem (`01_candlestick_chart`); the numeric prefix may be left off if that is
 * unambiguous. `domain` and `name` must be plain names, so neither can point outside `examples`.
 */
export function readExample(examples: string, domain: string, name: string, limit: number = MAX_INLINE_CHARS): ExampleSource {
  plainName(domain, "domain");
  plainName(name.replace(/\//g, "_"), "name");
  const items = listExamples(examples, domain);
  if (items.length === 0) throw new LookupError(`no examples in domain ${pyRepr(domain)}`);
  for (const ext of SCRIPT_EXTENSIONS) if (name.endsWith(ext)) name = name.slice(0, -ext.length);
  let hit = items.filter((e) => e.name === name);
  if (hit.length === 0) hit = items.filter((e) => bare(e.name) === name);
  if (hit.length !== 1) throw new LookupError(`${hit.length ? "ambiguous" : "no"} example ${pyRepr(name)} in domain ${pyRepr(domain)}`);
  const ex = hit[0]!;
  const source = readInside(examples, ex.script);
  const out: ExampleSource = {
    domain: ex.domain,
    name: ex.name,
    title: ex.title,
    script: ex.script,
    source: source.slice(0, limit),
    source_truncated: source.length > limit,
  };
  if (ex.svg) {
    const svg = readInside(examples, ex.svg);
    out.svg = svg.slice(0, limit);
    out.svg_truncated = svg.length > limit;
  }
  return out;
}

/** Like {@link readExample} for `DOMAIN/NAME` or a bare `NAME` unique in the gallery. */
export function resolveExample(examples: string, ref: string, limit: number = MAX_INLINE_CHARS): ExampleSource {
  if (ref.includes("/")) {
    const i = ref.indexOf("/");
    return readExample(examples, ref.slice(0, i), ref.slice(i + 1), limit);
  }
  const hits = listExamples(examples).filter((e) => e.name === ref || bare(e.name) === ref);
  if (hits.length !== 1) throw new LookupError(`${hits.length ? "ambiguous" : "no"} example ${pyRepr(ref)}; use DOMAIN/NAME`);
  return readExample(examples, hits[0]!.domain, hits[0]!.name, limit);
}

// --- capability manifest -----------------------------------------------------------------------

/** `root/docs/capabilities.json` if present, else the one beside a source checkout. */
export function findCapabilities(root: string): string | null {
  for (const cand of [join(root, "docs", "capabilities.json"), resolve(here(), "..", "docs", "capabilities.json")]) {
    if (existsSync(cand) && statSync(cand).isFile()) return cand;
  }
  return null;
}

/** `{version, total, categories, capabilities:[{id,title,category,status,verification}]}`. */
export function capabilitiesSummary(path: string, category: string | null = null): Record<string, unknown> {
  const data = JSON.parse(readFileSync(path, "utf8")) as {
    version?: string;
    summary?: { categories?: string[] };
    capabilities?: { id: string; name?: string; category?: string; status?: string; verification?: string }[];
  };
  let caps = (data.capabilities ?? []).map((c) => ({
    id: c.id,
    title: c.name ?? "",
    category: c.category ?? "",
    status: c.status ?? "",
    verification: c.verification ?? "",
  }));
  if (category) caps = caps.filter((c) => c.category.toLowerCase() === category.toLowerCase());
  return { version: data.version ?? "", total: caps.length, categories: data.summary?.categories ?? [], capabilities: caps };
}

// --- JSON text ---------------------------------------------------------------------------------

/**
 * Python `json.dumps(value, indent=indent)` (`ensure_ascii` true by default): keys in insertion
 * order, `2.0` for a `PyFloat`, `\uXXXX` for every non-ASCII character. `value` may hold
 * `Map`s and `PyFloat`s (decoded specs).
 */
export function jsonText(value: unknown, indent = 2, ensureAscii = true): string {
  const text = jsonDumps(value, indent);
  return ensureAscii ? text.replace(/[\u0080-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) : text;
}

/** `value` with `Map`s turned into objects, `PyFloat`s and `bigint`s into numbers: what `JSON.stringify` expects. */
export function toPlain(value: unknown): unknown {
  if (value instanceof PyFloat) return value.value;
  if (typeof value === "bigint") return Number(value);
  if (Array.isArray(value)) return value.map(toPlain);
  if (value instanceof Map) return Object.fromEntries([...value.entries()].map(([k, v]) => [k, toPlain(v)]));
  if (value !== null && typeof value === "object" && !(value instanceof Uint8Array)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toPlain(v)]));
  }
  return value;
}
