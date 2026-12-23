/**
 * Model Context Protocol server: drive ts-diagrams-as-code from an MCP client.
 *
 * A dependency-free JSON-RPC 2.0 server over stdio (newline-delimited, MCP revision 2025-06-18),
 * written by hand: there is no MCP SDK in the runtime dependencies. Start it with
 * `diagrams-as-code-ts mcp [--root DIR]`. It exposes the same operations as the CLI and the API:
 * `list_examples`, `render`, `lint`, `list_themes` and `list_icons`; and, so a client with no
 * file-write tool can still create a diagram, `render_source` and `lint_source` (script text in,
 * result out) plus the discovery tools `get_example`, `list_domains`, `describe_api` and
 * `capabilities`; and `validate_spec`, `render_spec` and `lint_spec`, which take a declarative JSON
 * diagram spec (data, not code).
 *
 * Rendering runs a diagram script, which is arbitrary code (this includes the `source` text given to
 * `render_source` / `lint_source`), so every script and output path is confined to `--root` (default:
 * the current directory), and each script runs in a resource-limited child process (see
 * {@link ./sandbox.ts}): a wall-clock timeout, CPU, heap and data limits, no stdin and no stdout, and
 * (Node 22.13+) Node's permission model, which confines its file access and denies child processes and
 * (Node 25+) the network. That is not an OS sandbox: for scripts you did not write, also run the
 * server in a container or as a separate low-privilege user.
 *
 * Failures are structured: a tool error result carries `{"error": {"code", "message", "line"?}}` as
 * both its text and its `structuredContent`. `code` is one of `ERROR_CODES`; `line` is the line of the
 * user's script that raised.
 */
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { fileURLToPath } from "node:url";
import {
  ERROR_CODES, LookupError, MAX_INLINE_CHARS, MAX_SOURCE_CHARS, PlainNameError, apiReference, capabilitiesSummary,
  domains, errorDict, findCapabilities, findExamplesDir, findingsJson, jsonText, plainName, readExample, scrub, toPlain,
} from "./agent_api.js";
import { DEFECTS } from "./audit.js";
import { discover } from "./cli.js";
import { ISSUES, SPEC, SPEC_PATH, type Args, type ToolContext, toolLintSpec, toolRenderSpec, toolValidateSpec } from "./mcp_spec.js";
import { FORMATS } from "./output.js";
import { Limits, SandboxError, type SandboxResult, confinement, run as runSandboxed, stopAll } from "./sandbox.js";
import { ShapeLibrary } from "./shapes.js";
import { listThemes } from "./theme.js";
import { ValueError } from "./errors.js";

export const PROTOCOL_VERSION = "2025-06-18";
/** Characters of one JSON-RPC message. */
export const MAX_LINE = 1 << 20;
export const MAX_RESULT_CHARS = 200_000;

function packageVersion(): string {
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    for (const cand of [join(here, "..", "package.json"), join(here, "package.json")]) {
      if (existsSync(cand)) return String((JSON.parse(readFileSync(cand, "utf8")) as { version?: string }).version ?? "unknown");
    }
  } catch {
    // fall through
  }
  return "unknown";
}

export const SERVER_INFO = { name: "diagrams-as-code-ts", version: packageVersion() };

/** A failure the client should see as a tool result with `isError` set. */
export class ToolError extends Error {
  override name = "ToolError";
  readonly code: string;
  readonly line: number | null;
  readonly issues: unknown[] | null;

  constructor(message: string, code = "invalid_argument", line: number | null = null, issues: unknown[] | null = null) {
    super(message);
    this.code = code;
    this.line = line;
    this.issues = issues;
  }
}

// --- Python-style repr, for messages that quote a value ---------------------------------------------

function reprStr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  return q + s.replace(/\\/g, "\\\\").split(q).join("\\" + q).replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t") + q;
}

function repr(v: unknown): string {
  if (typeof v === "string") return reprStr(v);
  if (v === null || v === undefined) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (Array.isArray(v)) return "[" + v.map(repr).join(", ") + "]";
  if (typeof v === "object") return "{" + Object.entries(v).map(([k, x]) => `${reprStr(k)}: ${repr(x)}`).join(", ") + "}";
  return String(v);
}

// --- paths -----------------------------------------------------------------------------------------

/** `realpath` of the longest existing prefix of `p`, with the rest appended (Python `Path.resolve()`). */
function resolveReal(p: string): string {
  const abs = resolve(p);
  try {
    return realpathSync(abs);
  } catch {
    const parent = dirname(abs);
    if (parent === abs) return abs;
    return join(resolveReal(parent), basename(abs));
  }
}

function within(root: string, path: string): boolean {
  return path === root || path.startsWith(root.endsWith(sep) ? root : root + sep);
}

/** `raw` resolved against `root`; `path_outside_root` if it leaves it. */
export function inside(root: string, raw: unknown, what: string): string {
  if (typeof raw !== "string") throw new ToolError(`${what} must be a string`);
  const path = resolveReal(resolve(root, raw));
  if (!within(root, path)) throw new ToolError(`${what} ${reprStr(raw)} is outside the server root`, "path_outside_root");
  return path;
}

function rel(root: string, path: string): string {
  return within(root, path) ? relative(root, path) || "." : basename(path); // never leak an absolute path outside the root
}

/** Drop the server root's absolute path from a message sent to the client. */
function clean(root: string, text: string): string {
  return scrub(text, { [root]: ".", [resolveReal(root)]: "." });
}

export function fromSandbox(root: string, exc: SandboxError): ToolError {
  return new ToolError(clean(root, exc.message), exc.code, exc.line);
}

function scripts(root: string, raw: string): string[] {
  const target = inside(root, raw, "path");
  if (!existsSync(target)) throw new ToolError(`${reprStr(raw)} does not exist`, "not_found");
  const errors: [string, Error][] = [];
  // A symlink inside root can point outside it: re-resolve every script found.
  const found = discover([target], errors).map(([s]) => s).filter((s) => within(root, resolveReal(s)));
  if (found.length === 0) throw new ToolError(`no diagram scripts found in ${reprStr(raw)}`, "no_scripts");
  return found;
}

const SUFFIXES = [".svg", ".png", ".pdf", "_README.md"];

/** Refuse a script-chosen stem or an existing symlink that would write outside root. */
function checkOutputs(root: string, dest: string, stem: string, _formats: readonly string[]): void {
  if (!stem || stem.includes("/") || stem.includes("\\") || stem === "." || stem === ".." || stem.split(/[\\/]/).includes("..")) {
    throw new ToolError(`output name ${reprStr(stem)} is not a plain file stem`, "output_error");
  }
  for (const suffix of SUFFIXES) {
    const target = join(dest, stem + suffix);
    let link = false;
    try {
      link = lstatSync(target).isSymbolicLink();
    } catch {
      // does not exist
    }
    if (link || !within(root, resolveReal(target))) {
      throw new ToolError(`refusing to write ${rel(root, target)}: it leaves the server root`, "output_error");
    }
  }
}

function isOsError(e: unknown): boolean {
  return typeof (e as { syscall?: unknown })?.syscall === "string";
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// --- tools -----------------------------------------------------------------------------------------

async function toolListExamples(root: string, args: Args, _ctx: ToolContext): Promise<unknown> {
  const base = inside(root, args.path ?? "examples", "path");
  if (!existsSync(base) || !statSync(base).isDirectory()) throw new ToolError(`${reprStr(args.path ?? "examples")} is not a directory`, "not_found");
  const domain = args.domain;
  const out: unknown[] = [];
  for (const [script, sub] of discover([base])) {
    if (domain && sub.split("/")[0] !== domain) continue;
    const svg = script.replace(/\.[cm]?[jt]s$/, "") + ".svg";
    out.push({ script: rel(root, script), domain: sub !== "." ? sub : "", rendered: existsSync(svg) ? rel(root, svg) : null });
  }
  return out;
}

async function toolRender(root: string, args: Args, ctx: ToolContext): Promise<unknown> {
  const formats: string[] = args.formats?.length ? args.formats : ["svg", "bom"];
  const bad = [...new Set(formats.filter((f) => !FORMATS.includes(f)))].sort();
  if (bad.length) throw new ToolError(`unknown format ${bad.join(", ")}; choose from ${FORMATS.join(", ")}`);
  const theme = args.theme;
  if (theme && !listThemes().includes(theme)) throw new ToolError(`unknown theme ${reprStr(theme)}; choose from ${[...listThemes()].join(", ")}`);
  const outDir = args.out ? inside(root, args.out, "out") : null;
  const written: { format: string; file: string }[] = [];
  const failed: Record<string, unknown>[] = [];
  for (const script of scripts(root, args.path)) {
    try {
      const result = await runSandboxed({ op: "render", script, formats, theme }, ctx.limits);
      const dest = outDir ?? dirname(script); // default: beside the script
      checkOutputs(root, dest, result.stem ?? "", formats);
      mkdirSync(dest, { recursive: true });
      for (const [fmt, [name, data]] of Object.entries(result.files)) {
        writeFileSync(join(dest, name), data);
        written.push({ format: fmt, file: rel(root, join(dest, name)) });
      }
    } catch (exc) {
      // one bad script must not hide the others
      if (!(exc instanceof SandboxError || exc instanceof ToolError || exc instanceof ValueError || isOsError(exc))) throw exc;
      const e = exc as { code?: unknown; line?: number | null };
      const code = typeof e.code === "string" && ERROR_CODES.includes(e.code) ? e.code : "output_error";
      failed.push({ script: rel(root, script), error: clean(root, messageOf(exc)), code, ...(e.line ? { line: e.line } : {}) });
    }
  }
  if (failed.length && !written.length) {
    throw new ToolError(failed.map((f) => `${f.script}: ${f.error}`).join("; "), failed[0]!.code as string, (failed[0]!.line as number | undefined) ?? null);
  }
  return { written, failed };
}

async function toolLint(root: string, args: Args, ctx: ToolContext): Promise<unknown> {
  const ignore = new Set<string>(args.ignore ?? []);
  const bad = [...ignore].filter((d) => !DEFECTS.includes(d)).sort();
  if (bad.length) throw new ToolError(`unknown defect kind ${bad.join(", ")}`);
  const findings: unknown[] = [];
  const failed: Record<string, unknown>[] = [];
  let checked = 0;
  for (const script of scripts(root, args.path)) {
    const name = rel(root, script);
    let result: SandboxResult;
    try {
      result = await runSandboxed({ op: "lint", script, ignore: [...ignore].sort() }, ctx.limits);
    } catch (exc) {
      if (!(exc instanceof SandboxError)) throw exc;
      failed.push({ script: name, error: clean(root, exc.message), code: exc.code, ...(exc.line ? { line: exc.line } : {}) });
      continue;
    }
    checked++;
    for (const f of [...(result.findings ?? []), ...findingsJson([], result.warnings ?? [])]) findings.push({ script: name, ...f });
  }
  return { checked, findings, failed };
}

async function toolListThemes(): Promise<unknown> {
  return [...listThemes()];
}

async function toolListIcons(_root: string, args: Args): Promise<unknown> {
  const domain = args.domain;
  return [...ShapeLibrary.ICON_CATALOG.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .filter(([, [d]]) => domain === undefined || d === domain)
    .map(([name, [d, description]]) => ({ name, domain: d, description }));
}

// --- tools that take script text (no file needed) --------------------------------------------------

function clip(text: string, max: number): [string, boolean] {
  return [text.slice(0, max), text.length > max];
}

function sourceArg(args: Args): string {
  const src = args.source;
  if (typeof src !== "string" || !src.trim()) throw new ToolError("source must be a non-empty string");
  if (src.length > MAX_SOURCE_CHARS) throw new ToolError(`source is ${src.length} characters; the limit is ${MAX_SOURCE_CHARS}`);
  return src;
}

export interface RenderPlan {
  formats: string[];
  needed: string[];
  theme: string | undefined;
  outDir: string | null;
  inline: boolean;
  name: string | undefined;
}

/** Check the output arguments of render_source / render_spec. */
export function renderPlan(root: string, args: Args): RenderPlan {
  const formats: string[] = args.formats?.length ? args.formats : ["svg"];
  const bad = [...new Set(formats.filter((f) => !FORMATS.includes(f)))].sort();
  if (bad.length) throw new ToolError(`unknown format ${bad.join(", ")}; choose from ${FORMATS.join(", ")}`);
  const theme = args.theme;
  if (theme && !listThemes().includes(theme)) throw new ToolError(`unknown theme ${reprStr(theme)}; choose from ${[...listThemes()].join(", ")}`);
  const outDir = args.out ? inside(root, args.out, "out") : null;
  const inline: boolean = args.inline ?? outDir === null;
  if (outDir === null && !inline) throw new ToolError("nothing to return: set inline=true or give an out directory");
  if (inline && !outDir && formats.some((f) => f === "png" || f === "pdf")) throw new ToolError("png and pdf are binary; give an out directory to write them");
  const name: string | undefined = args.name;
  if (name !== undefined) {
    try {
      plainName(name, "name");
    } catch (exc) {
      if (exc instanceof PlainNameError) throw new ToolError(exc.message);
      throw exc;
    }
  }
  const needed = FORMATS.filter((f) => formats.includes(f) || (inline && f === "svg"));
  return { formats, needed, theme, outDir, inline, name };
}

/** Write a sandbox render result under `outDir` and/or return its text inline. */
export function deliver(root: string, result: SandboxResult, formats: readonly string[], outDir: string | null, inline: boolean, maxInline: number = MAX_INLINE_CHARS): Record<string, unknown> {
  const stem = result.stem ?? "";
  const out: Record<string, unknown> = { stem, written: [] as unknown[] };
  if (outDir !== null) {
    checkOutputs(root, outDir, stem, formats);
    mkdirSync(outDir, { recursive: true });
    for (const fmt of FORMATS) {
      if (formats.includes(fmt) && fmt in result.files) {
        const [fname, data] = result.files[fmt]!;
        writeFileSync(join(outDir, fname), data);
        (out.written as unknown[]).push({ format: fmt, file: rel(root, join(outDir, fname)) });
      }
    }
  }
  if (inline) {
    for (const fmt of ["svg", "bom"]) {
      if (fmt in result.files && (fmt === "svg" || formats.includes(fmt))) {
        const text = new TextDecoder("utf-8").decode(result.files[fmt]![1]);
        const [clipped, cut] = clip(text, maxInline);
        out[fmt] = clipped;
        out[`${fmt}_truncated`] = cut;
        out[`${fmt}_chars`] = text.length;
      }
    }
  }
  return out;
}

async function toolRenderSource(root: string, args: Args, ctx: ToolContext): Promise<unknown> {
  const source = sourceArg(args);
  const { formats, needed, theme, outDir, inline, name } = renderPlan(root, args);
  let result: SandboxResult;
  try {
    result = await runSandboxed({ op: "render", source, formats: needed, theme, stem: name }, ctx.limits);
  } catch (exc) {
    if (exc instanceof SandboxError) throw fromSandbox(root, exc);
    throw exc;
  }
  return deliver(root, result, formats, outDir, inline, ctx.maxInlineChars);
}

async function toolLintSource(root: string, args: Args, ctx: ToolContext): Promise<unknown> {
  const source = sourceArg(args);
  const ignore = new Set<string>(args.ignore ?? []);
  const bad = [...ignore].filter((d) => !DEFECTS.includes(d)).sort();
  if (bad.length) throw new ToolError(`unknown defect kind ${bad.join(", ")}`);
  let result: SandboxResult;
  try {
    result = await runSandboxed({ op: "lint", source, ignore: [...ignore].sort() }, ctx.limits);
  } catch (exc) {
    if (exc instanceof SandboxError) throw fromSandbox(root, exc);
    throw exc;
  }
  const findings = [...(result.findings ?? []), ...findingsJson([], result.warnings ?? [])];
  return { checked: 1, count: findings.length, findings };
}

// --- discovery tools -------------------------------------------------------------------------------

function examplesDir(root: string): string {
  const found = findExamplesDir(root);
  if (found === null) throw new ToolError("no examples directory is available", "not_found");
  if (found === join(root, "examples")) inside(root, "examples", "path"); // may be a link that leaves the root
  return found;
}

async function toolGetExample(root: string, args: Args, ctx: ToolContext): Promise<unknown> {
  try {
    return readExample(examplesDir(root), args.domain, args.name, ctx.maxInlineChars);
  } catch (exc) {
    if (exc instanceof LookupError) throw new ToolError(exc.message, "not_found");
    if (exc instanceof PlainNameError) throw new ToolError(exc.message);
    throw exc;
  }
}

async function toolListDomains(root: string): Promise<unknown> {
  const doms = domains(examplesDir(root));
  return { total: doms.reduce((n, d) => n + d.count, 0), domains: doms };
}

async function toolDescribeApi(_root: string, args: Args): Promise<unknown> {
  const name: string | undefined = args.name;
  const ref = await apiReference(name);
  if (name && ref.entries.length === 0) throw new ToolError(`no public API name matches ${reprStr(name)}`, "not_found");
  return ref;
}

async function toolCapabilities(root: string, args: Args): Promise<unknown> {
  const path = findCapabilities(root);
  if (path === null) throw new ToolError("docs/capabilities.json is not available in this installation", "not_found");
  if (path === join(root, "docs", "capabilities.json")) inside(root, "docs/capabilities.json", "path"); // as above
  return capabilitiesSummary(path, args.category ?? null);
}

// --- schemas ---------------------------------------------------------------------------------------

type Schema = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function schema(props: Schema, required: string[] = []): Schema {
  return { type: "object", properties: props, required, additionalProperties: false };
}

const STR = { type: "string" };
const BOOL = { type: "boolean" };
const ERROR_SCHEMA = {
  type: "object",
  description: "Present only on failure.",
  properties: {
    code: { enum: [...ERROR_CODES] },
    message: STR,
    line: { type: "integer", description: "line of the script that raised, or of a JSON syntax error in a spec" },
    issues: ISSUES,
  },
  required: ["code", "message"],
};

/** An outputSchema. Nothing is `required` so an error's `{"error": ...}` also fits. */
function out(props: Schema): Schema {
  return { type: "object", properties: { ...props, error: ERROR_SCHEMA } };
}

const FORMATS_SCHEMA = {
  type: "array",
  items: { enum: [...FORMATS] },
  uniqueItems: true,
  description: "svg, png, pdf (binary: need out) and bom (a Markdown bill of materials)",
};
const THEME = { enum: [...listThemes()], description: "overrides the script's own theme" };
const IGNORE = { type: "array", items: { enum: [...DEFECTS] }, description: "defect kinds not to report" };
const SOURCE = {
  ...STR,
  description:
    "JavaScript or TypeScript module text exporting diagram() -> Diagram (see describe_api, get_example); at most " +
    `${MAX_SOURCE_CHARS} characters. It RUNS as arbitrary code in the resource-limited sandbox`,
};
const FINDING = {
  type: "object",
  properties: {
    kind: { enum: [...DEFECTS, "layout_warning"] },
    detail: STR,
    ids: { type: "array", items: STR, description: "ids of the elements involved, where known" },
  },
};
const ENTRY = {
  type: "object",
  properties: {
    name: STR,
    module: STR,
    kind: { enum: ["class", "function", "constant"] },
    signature: { type: ["string", "null"] },
    summary: STR,
    members: { type: "array", items: { type: "object" } },
  },
};
const WRITTEN = { type: "array", items: { type: "object", properties: { format: STR, file: STR } } };

export type ToolFn = (root: string, args: Args, ctx: ToolContext) => Promise<unknown>;

export interface Tool {
  description: string;
  inputSchema: Schema;
  outputSchema: Schema | null;
  fn: ToolFn;
}

const INLINE_HELP = { ...BOOL, description: "return the SVG (and bom) text; default true when 'out' is omitted, false otherwise" };
const OUT_HELP = { ...STR, description: "directory under the root to write files into" };

/** Tool name to its description, schemas and handler, in listing order. */
export const TOOLS: Record<string, Tool> = {
  list_examples: {
    description: "List diagram scripts under a directory, with the SVG rendered beside each.",
    inputSchema: schema({ path: { ...STR, description: "directory, default 'examples'" }, domain: { ...STR, description: "e.g. finance, physics, cad" } }),
    outputSchema: null,
    fn: toolListExamples,
  },
  render: {
    description:
      "Render a diagram script file (or every script in a directory) under the server root. Output goes beside the script " +
      "unless 'out' is given. To render script text you have no file for, use render_source.",
    inputSchema: schema(
      {
        path: { ...STR, description: "script or directory, relative to the root" },
        out: { ...STR, description: "output directory under the root" },
        formats: FORMATS_SCHEMA,
        theme: THEME,
      },
      ["path"],
    ),
    outputSchema: out({ written: WRITTEN, failed: { type: "array", items: { type: "object" } } }),
    fn: toolRender,
  },
  lint: {
    description:
      "Report visual defects (overlaps, clipped text, lines through nodes) in diagram script files. For script text, use lint_source.",
    inputSchema: schema({ path: { ...STR, description: "script or directory, relative to the root" }, ignore: IGNORE }, ["path"]),
    outputSchema: out({ checked: { type: "integer" }, findings: { type: "array", items: { type: "object" } }, failed: { type: "array", items: { type: "object" } } }),
    fn: toolLint,
  },
  render_source: {
    description:
      "Render diagram script TEXT (a module exporting diagram() -> Diagram) without any file. Returns the SVG inline (default when " +
      `'out' is omitted; cut at ${MAX_INLINE_CHARS} characters, see svg_truncated) and/or writes files under 'out' inside the ` +
      "server root. The source runs as arbitrary code in the sandbox (timeout, heap cap, no stdin/stdout); it is not file or " +
      "network isolation. Output is byte-identical to render of the same script.",
    inputSchema: schema(
      {
        source: SOURCE,
        formats: FORMATS_SCHEMA,
        theme: THEME,
        inline: INLINE_HELP,
        out: OUT_HELP,
        name: { ...STR, description: "output file stem; default the script's OUTPUT_STEM or 'script'" },
      },
      ["source"],
    ),
    outputSchema: out({
      stem: STR, written: WRITTEN, svg: STR, svg_truncated: BOOL, svg_chars: { type: "integer" }, bom: STR, bom_truncated: BOOL,
    }),
    fn: toolRenderSource,
  },
  lint_source: {
    description:
      "Lay out diagram script TEXT and report visual defects as structured findings (kind, detail, element ids). Same sandbox and " +
      "caveats as render_source. An empty findings list means no defect was detected.",
    inputSchema: schema({ source: SOURCE, ignore: IGNORE }, ["source"]),
    outputSchema: out({ checked: { type: "integer" }, count: { type: "integer" }, findings: { type: "array", items: FINDING } }),
    fn: toolLintSource,
  },
  validate_spec: {
    description:
      "Check a declarative JSON diagram spec without rendering it: every problem comes back at once as error.issues (JSON pointer " +
      "and message, code invalid_spec). On success, the counts and the normalized spec with defaults left out. Cheap; nothing runs.",
    inputSchema: schema({ spec: SPEC, path: SPEC_PATH }),
    outputSchema: out({
      valid: BOOL, version: { type: "integer" }, title: STR, theme: STR, layout: STR, direction: STR,
      nodes: { type: "integer" }, edges: { type: "integer" }, groups: { type: "integer" }, normalized: { type: "object" },
    }),
    fn: toolValidateSpec,
  },
  render_spec: {
    description:
      "Render a declarative JSON diagram spec (nodes, edges, groups: data, not code). The spec is validated first (errors as in " +
      "validate_spec); its layout runs under the same time and memory limits as render_source. Returns the SVG inline (default " +
      "when 'out' is omitted) and/or writes files under 'out'. Output is byte-identical to `diagrams-as-code-ts render-spec`.",
    inputSchema: schema({
      spec: SPEC, path: SPEC_PATH, formats: FORMATS_SCHEMA, theme: THEME, inline: INLINE_HELP, out: OUT_HELP,
      name: { ...STR, description: "output file stem; default 'spec'" },
    }),
    outputSchema: out({
      stem: STR, written: WRITTEN, svg: STR, svg_truncated: BOOL, svg_chars: { type: "integer" }, bom: STR, bom_truncated: BOOL,
    }),
    fn: toolRenderSpec,
  },
  lint_spec: {
    description:
      "Lay out a declarative JSON diagram spec and report visual defects as structured findings (kind, detail, element ids). " +
      "Validation errors as in validate_spec.",
    inputSchema: schema({ spec: SPEC, path: SPEC_PATH, ignore: IGNORE }),
    outputSchema: out({ checked: { type: "integer" }, count: { type: "integer" }, findings: { type: "array", items: FINDING } }),
    fn: toolLintSpec,
  },
  get_example: {
    description:
      "Return one gallery example's script text and its committed SVG: a working template to adapt for render_source. Find names with list_domains.",
    inputSchema: schema(
      {
        domain: { ...STR, description: "gallery domain, e.g. finance, cad, iiot ('root' for the top-level scripts)" },
        name: { ...STR, description: "script stem, e.g. 01_candlestick_chart; the numeric prefix may be omitted" },
      },
      ["domain", "name"],
    ),
    outputSchema: out({ domain: STR, name: STR, title: STR, script: STR, source: STR, source_truncated: BOOL, svg: STR, svg_truncated: BOOL }),
    fn: toolGetExample,
  },
  list_domains: {
    description: "List the example gallery's domains with the number and titles of the examples in each.",
    inputSchema: schema({}),
    outputSchema: out({
      total: { type: "integer" },
      domains: { type: "array", items: { type: "object", properties: { domain: STR, count: { type: "integer" }, titles: { type: "array", items: STR } } } },
    }),
    fn: toolListDomains,
  },
  describe_api: {
    description:
      "Structured reference of the public API a diagram script can use: every name the package exports plus the kit modules plot, " +
      "draft, sequence and gantt, each with kind, signature and a one-line summary, built by introspection. Pass 'name' (a class or " +
      "function, a kit module such as 'gantt', or a substring) to narrow it; one or a few matching classes also list their methods.",
    inputSchema: schema({ name: { ...STR, description: "exact name, kit module or substring, case-insensitive" } }),
    outputSchema: out({
      total: { type: "integer" }, returned: { type: "integer" }, truncated: BOOL, modules: { type: "array", items: STR },
      entries: { type: "array", items: ENTRY },
    }),
    fn: toolDescribeApi,
  },
  capabilities: {
    description:
      "Summary of docs/capabilities.json, the project's verified capability manifest: ids, titles, categories, status and the command that verifies each.",
    inputSchema: schema({ category: { ...STR, description: "only this category" } }),
    outputSchema: out({
      version: STR, total: { type: "integer" }, categories: { type: "array", items: STR },
      capabilities: { type: "array", items: { type: "object", properties: { id: STR, title: STR, category: STR, status: STR, verification: STR } } },
    }),
    fn: toolCapabilities,
  },
  list_themes: { description: "List built-in themes.", inputSchema: schema({}), outputSchema: null, fn: toolListThemes },
  list_icons: {
    description: "List built-in icons, optionally for one domain.",
    inputSchema: schema({ domain: STR }),
    outputSchema: null,
    fn: toolListIcons,
  },
};

// --- argument validation ---------------------------------------------------------------------------

function isKind(kind: string, v: unknown): boolean {
  switch (kind) {
    case "string": return typeof v === "string";
    case "boolean": return typeof v === "boolean";
    case "array": return Array.isArray(v);
    case "integer": return typeof v === "number" && Number.isInteger(v);
    case "object": return v !== null && typeof v === "object" && !Array.isArray(v);
    default: return true;
  }
}

/** Reject unknown keys, wrong types and values outside an enum, as `invalid_argument`. */
function validate(args: Args, sch: Schema): void {
  const props = sch.properties as Record<string, Schema>;
  for (const [key, value] of Object.entries(args)) {
    if (!(key in props)) throw new ToolError(`unknown argument ${reprStr(key)}; allowed: ${Object.keys(props).join(", ") || "none"}`);
    const spec = props[key]!;
    const kinds: string[] = spec.type === undefined ? [] : typeof spec.type === "string" ? [spec.type] : spec.type;
    const known = kinds.filter((k) => ["string", "boolean", "array", "integer", "object"].includes(k));
    if (known.length && !known.some((k) => isKind(k, value))) throw new ToolError(`${key} must be a ${kinds.join(" or ")}`);
    if (spec.enum && !spec.enum.includes(value)) throw new ToolError(`${key} ${repr(value)} is not one of: ${spec.enum.join(", ")}`);
    if (Array.isArray(value) && spec.items?.enum) {
      const badItems = value.filter((v) => !spec.items.enum.includes(v));
      if (badItems.length) throw new ToolError(`${key} has unknown value(s) ${repr(badItems)}; choose from ${spec.items.enum.join(", ")}`);
    }
  }
}

// --- the server ------------------------------------------------------------------------------------

/** Raised for a missing or malformed request parameter: answered with JSON-RPC -32602. */
class MissingParam extends Error {}

export interface ServerOptions {
  limits?: Limits;
  /** Longest tool result text, in characters (default {@link MAX_RESULT_CHARS}). */
  maxResultChars?: number;
  /** Longest inline SVG/BOM/source text, in characters (default `MAX_INLINE_CHARS`). */
  maxInlineChars?: number;
}

export type Reply = Record<string, unknown>;

export class Server {
  readonly root: string;
  readonly limits: Limits;
  readonly maxResultChars: number;
  readonly maxInlineChars: number;

  constructor(root: string, options: ServerOptions | Limits = {}) {
    const opts: ServerOptions = options instanceof Limits ? { limits: options } : options;
    this.root = resolveReal(root);
    this.limits = opts.limits ?? new Limits();
    this.maxResultChars = opts.maxResultChars ?? MAX_RESULT_CHARS;
    this.maxInlineChars = opts.maxInlineChars ?? MAX_INLINE_CHARS;
  }

  /** Reply to one JSON-RPC message; `null` for notifications. */
  async handle(msg: Record<string, unknown>): Promise<Reply | null> {
    const mid = msg.id;
    const method = msg.method;
    const params = msg.params ?? {};
    if (mid === undefined || mid === null) return null; // notification (e.g. notifications/initialized)
    const falsy = params === false || params === 0 || params === "" || (Array.isArray(params) && params.length === 0);
    const p: unknown = falsy ? {} : params;
    if (p === null || typeof p !== "object" || Array.isArray(p) || typeof method !== "string") {
      return { jsonrpc: "2.0", id: mid, error: { code: -32600, message: "invalid request" } };
    }
    let result: unknown;
    try {
      if (method === "initialize") {
        result = { protocolVersion: PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo: SERVER_INFO };
      } else if (method === "ping") {
        result = {};
      } else if (method === "tools/list") {
        result = {
          tools: Object.entries(TOOLS).map(([name, t]) => ({
            name, description: t.description, inputSchema: t.inputSchema, ...(t.outputSchema ? { outputSchema: t.outputSchema } : {}),
          })),
        };
      } else if (method === "tools/call") {
        result = await this.call(p as Record<string, unknown>);
      } else {
        return { jsonrpc: "2.0", id: mid, error: { code: -32601, message: `method not found: ${method}` } };
      }
    } catch (exc) {
      if (exc instanceof MissingParam) return { jsonrpc: "2.0", id: mid, error: { code: -32602, message: `invalid params: missing ${exc.message}` } };
      throw exc;
    }
    return { jsonrpc: "2.0", id: mid, result };
  }

  private async call(params: Record<string, unknown>): Promise<Reply> {
    const name = params.name;
    if (typeof name !== "string" || !Object.prototype.hasOwnProperty.call(TOOLS, name)) throw new MissingParam(reprStr(`tool ${repr(name)}`));
    const rawArgs = params.arguments ?? {};
    const emptyFalsy = rawArgs === false || rawArgs === 0 || rawArgs === "" || (Array.isArray(rawArgs) && rawArgs.length === 0);
    const args: unknown = emptyFalsy ? {} : rawArgs;
    if (args === null || typeof args !== "object" || Array.isArray(args)) throw new MissingParam(reprStr("arguments (an object)"));
    const tool = TOOLS[name]!;
    for (const required of tool.inputSchema.required as string[]) {
      if (!(required in (args as object))) throw new MissingParam(reprStr(required));
    }
    let error: Record<string, unknown> | null = null;
    let data: unknown = null;
    try {
      validate(args as Args, tool.inputSchema);
      data = await tool.fn(this.root, args as Args, { limits: this.limits, maxInlineChars: this.maxInlineChars });
    } catch (exc) {
      if (exc instanceof ToolError) {
        error = { ...errorDict(exc.code, clean(this.root, exc.message), exc.line) };
        if (exc.issues && exc.issues.length) error.issues = exc.issues;
      } else {
        const e = exc as Error;
        error = { ...errorDict("internal_error", clean(this.root, `${e?.name ?? "Error"}: ${e?.message ?? String(exc)}`)) };
      }
    }
    if (error !== null) data = { error };
    let text = typeof data === "string" ? data : jsonText(data, 2);
    if (text.length > this.maxResultChars) text = text.slice(0, this.maxResultChars) + "\n... [truncated]";
    const result: Reply = { content: [{ type: "text", text }], isError: error !== null };
    if (data !== null && typeof data === "object" && !Array.isArray(data)) result.structuredContent = toPlain(data);
    return result;
  }
}

function protocolError(code: number, message: string): Reply {
  return { jsonrpc: "2.0", id: null, error: { code, message } };
}

export interface ServeOptions {
  /** Wall-clock seconds for one script (default 60). */
  timeout?: number;
  /** Heap cap in MiB for one script (default 2048). */
  memoryMb?: number;
  /** Message source: default `process.stdin`. */
  input?: AsyncIterable<string | Uint8Array>;
  /** Message sink: default `process.stdout`. */
  output?: { write(text: string): unknown };
  /** Longest accepted message in characters (default {@link MAX_LINE}). */
  maxLine?: number;
}

function wire(reply: Reply): string {
  return JSON.stringify(reply).replace(/[\u0080-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n";
}

/**
 * Serve MCP over stdio until the input ends; resolves to the exit code (0). Messages are answered in
 * order, one at a time. One bad message never ends the session.
 */
export async function serve(root: string, options: ServeOptions = {}): Promise<number> {
  const timeout = options.timeout ?? 60;
  const limits = new Limits({ timeout, cpu: Math.max(1, Math.trunc(timeout)), memoryMb: options.memoryMb ?? 2048 });
  const server = new Server(root, { limits });
  // Ended by a signal, the server must not leave a script running or its scratch directory behind.
  const onSignal = (_name: string, number: number): void => {
    stopAll();
    process.exit(128 + number);
  };
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
  for (const name of signals) process.once(name, onSignal);
  const confined = confinement();
  if (!confined.files || !confined.network) {
    // stderr only: stdout is the protocol stream.
    process.stderr.write(
      `diagrams-as-code mcp: Node ${process.version} cannot confine scripts' ` +
        `${confined.files ? "network access" : "file, process and network access"} (needs Node ${confined.files ? "25" : "22.13"}+); ` +
        "run untrusted scripts in a container or as a low-privilege user\n",
    );
  }
  const input = options.input ?? (process.stdin as AsyncIterable<Uint8Array>);
  const output = options.output ?? process.stdout;
  const maxLine = options.maxLine ?? MAX_LINE;

  const send = (reply: Reply | null): void => {
    if (reply !== null) output.write(wire(reply));
  };
  const process1 = async (line: string): Promise<void> => {
    if (!line.trim()) return;
    let reply: Reply | null;
    let msg: unknown;
    try {
      msg = JSON.parse(line);
    } catch {
      send(protocolError(-32700, "parse error")); // bad JSON, or nesting too deep to read
      return;
    }
    try {
      reply = msg !== null && typeof msg === "object" && !Array.isArray(msg) ? await server.handle(msg as Record<string, unknown>) : protocolError(-32600, "invalid request");
    } catch {
      reply = protocolError(-32603, "internal error"); // one bad message must never end the session
    }
    send(reply);
  };

  const decoder = new StringDecoder("utf8");
  let buf = "";
  let skipping = false;
  const feed = async (text: string): Promise<void> => {
    let pos = 0;
    for (;;) {
      const idx = text.indexOf("\n", pos);
      if (idx < 0) {
        if (!skipping) {
          buf += text.slice(pos);
          if (buf.length > maxLine) {
            skipping = true; // discard the rest of the oversized message
            buf = "";
          }
        }
        return;
      }
      const piece = text.slice(pos, idx);
      pos = idx + 1;
      if (skipping) {
        skipping = false;
        send(protocolError(-32600, "message too large"));
      } else {
        const line = buf + piece;
        buf = "";
        if (line.length > maxLine) send(protocolError(-32600, "message too large"));
        else await process1(line);
      }
    }
  };
  for await (const chunk of input) await feed(typeof chunk === "string" ? chunk : decoder.write(Buffer.from(chunk)));
  await feed(decoder.end());
  if (skipping) send(protocolError(-32600, "message too large"));
  else if (buf) await process1(buf);
  for (const name of signals) process.removeListener(name, onSignal);
  return 0;
}
