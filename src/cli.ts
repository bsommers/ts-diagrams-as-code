#!/usr/bin/env node
/**
 * Command-line interface.
 *
 * `diagrams-as-code-ts render|lint|layout export|mcp|themes|icons|api|examples|source`, and
 * `render-spec|lint-spec|validate-spec` for declarative JSON specs ({@link ./cli_spec.ts}).
 *
 * A diagram script is a `.ts`, `.mts`, `.js` or `.mjs` module that exports `diagram()` (returning a
 * `Diagram`, or a promise of one) and may export `OUTPUT_STEM`. TypeScript scripts need a runtime
 * that can load them (Node 22.18+ with type stripping, or `tsx`).
 *
 * Exit codes: 0 success; 1 findings or failures (a script failed, lint found a defect, a spec is
 * invalid, a named example does not exist); 2 usage error. With `--json` (`render`, `lint`, the spec
 * commands, `themes`, `icons`, `api`, `examples`) stdout is exactly one JSON document and nothing
 * else; diagnostics always go to stderr.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isMainThread } from "node:worker_threads";
import {
  apiReference, errorDict, findingsJson, findExamplesDir, formatApi, isScriptName, exportsDiagram,
  jsonText, listExamples, domains, resolveExample, scriptLine, scriptStem, walkFiles,
} from "./agent_api.js";
import { DEFECTS, auditFindings } from "./audit.js";
import { ArgTypeError, HelpRequested, type CommandSpec, type OptionSpec, UsageError, parseArgs } from "./cli_args.js";
import * as cliSpec from "./cli_spec.js";
import { type Args, type CliContext, displayPath } from "./cli_spec.js";
import { Diagram } from "./diagram.js";
import { ValueError } from "./errors.js";
import { pyStrRepr } from "./geometry.js";
import { setLayoutWarningHandler } from "./layout/base.js";
import { DIRECTIONS } from "./layout/layered.js";
import { exportLayout } from "./layout/sidecar.js";
import { FORMATS, renderAll } from "./output.js";
import { SHADOWS } from "./renderer_svg.js";
import { ShapeLibrary } from "./shapes.js";
import { listThemes } from "./theme.js";

export const DEFAULT_FORMATS = "svg,bom";
export const PROG = "diagrams-as-code-ts";

/** Where the CLI reads and writes. */
export interface Io {
  out(text: string): void;
  err(text: string): void;
  readStdin(): Uint8Array;
}

/** The process's own streams. */
export function processIo(): Io {
  const write = process.stdout.write.bind(process.stdout);
  const writeErr = process.stderr.write.bind(process.stderr);
  return {
    out: (t) => void write(t),
    err: (t) => void writeErr(t),
    readStdin: () => new Uint8Array(readFileSync(0)),
  };
}

function split(value: string): string[] {
  return value.split(",").map((v) => v.trim()).filter((v) => v);
}

function sortedUnknown(chosen: string[], known: readonly string[]): string[] {
  return [...new Set(chosen.filter((c) => !known.includes(c)))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** `--format` value: a comma-separated list of output formats. */
export function formats(value: string): string[] {
  const chosen = split(value);
  if (sortedUnknown(chosen, FORMATS).length > 0 || chosen.length === 0) {
    throw new ArgTypeError(`choose from ${FORMATS.join(",")}; got ${pyStrRepr(value)}`);
  }
  return chosen;
}

/** `--ignore` value: a comma-separated list of defect kinds. */
export function defects(value: string): string[] {
  const chosen = split(value);
  const unknown = sortedUnknown(chosen, DEFECTS);
  if (unknown.length > 0) throw new ArgTypeError(`unknown defect kind ${unknown.join(", ")}`);
  return chosen;
}

function floatType(raw: string): number {
  const x = raw.trim() === "" ? NaN : Number(raw);
  if (Number.isNaN(x) && !/^[+-]?nan$/i.test(raw.trim())) throw new ArgTypeError(`invalid float value: ${pyStrRepr(raw)}`);
  return x;
}

function intType(raw: string): number {
  if (!/^\s*[+-]?\d+\s*$/.test(raw)) throw new ArgTypeError(`invalid int value: ${pyStrRepr(raw)}`);
  return Number(raw);
}

function jsonFlag(): OptionSpec {
  return { flags: ["--json"], dest: "json", action: "flag", help: "print one JSON document on stdout and nothing else (diagnostics on stderr)" };
}

function layoutFlags(): OptionSpec[] {
  return [
    { flags: ["--layout"], dest: "layout", choices: Diagram.LAYOUT_MODES, default: null },
    { flags: ["--direction"], dest: "direction", choices: DIRECTIONS, default: null },
    { flags: ["--layout-file"], dest: "layout_file", default: null },
    { flags: ["--debug"], dest: "debug", action: "flag", help: "show tracebacks" },
  ];
}

/** The command tree (without the spec commands, which {@link cliSpec.commands} adds). */
export function buildCommands(cli: CliContext): CommandSpec[] {
  return [
    {
      name: "render",
      help: "render scripts or directories of scripts",
      positionals: [{ dest: "paths", nargs: "+", metavar: "PATH" }],
      options: [
        { flags: ["--out"], dest: "out", default: null, help: "output directory (default: beside each script)" },
        { flags: ["--format"], dest: "format", type: formats, default: formats(DEFAULT_FORMATS), help: `comma-separated list from ${FORMATS.join(",")} (default: ${DEFAULT_FORMATS})` },
        { flags: ["--theme"], dest: "theme", choices: listThemes(), default: null },
        { flags: ["--interactive"], dest: "interactive", action: "flag", const: true, default: null, help: "emit interactive pan/zoom-enabled SVG output" },
        { flags: ["--no-interactive"], dest: "interactive", action: "flag", const: false, default: null, help: "disable interactive SVG output" },
        { flags: ["--shadow"], dest: "shadow", choices: SHADOWS, default: null, help: "node shadow style (default: none)" },
        { flags: ["--scale"], dest: "scale", type: floatType, default: null, help: "output size multiple of the viewBox (default: 1.5)" },
        { flags: ["--font"], dest: "font", default: null, help: "font-family stack" },
        { flags: ["--font-file"], dest: "font_file", default: null, help: "font file (.woff2/.woff/.ttf/.otf) to embed, or an http(s) URL" },
        ...layoutFlags(),
        jsonFlag(),
      ],
    },
    {
      name: "lint",
      help: "report visual defects in scripts or directories of scripts",
      description:
        "Lay out each diagram and report what a reader would see as a defect: a line through a node, labels on top of each other, " +
        "text spilling out of its box. Exits 1 if anything is found.",
      positionals: [{ dest: "paths", nargs: "+", metavar: "PATH" }],
      options: [
        { flags: ["--ignore"], dest: "ignore", type: defects, default: [], metavar: "KIND[,KIND]", help: "defect kinds not to report; choose from " + DEFECTS.join(", ") },
        { flags: ["--quiet"], dest: "quiet", action: "flag", help: "print findings only, no summary" },
        ...layoutFlags(),
        jsonFlag(),
      ],
    },
    {
      name: "layout",
      help: "layout file tools",
      subDest: "layout_command",
      commands: [
        {
          name: "export",
          help: "write a script's positions to a layout file",
          positionals: [{ dest: "script" }],
          options: [{ flags: ["-o", "--output"], dest: "output", default: null }, ...layoutFlags()],
        },
      ],
    },
    {
      name: "mcp",
      help: "serve render/lint/list tools over MCP (stdio)",
      options: [
        { flags: ["--root"], dest: "root", default: ".", help: "directory scripts and outputs are confined to (default: .)" },
        { flags: ["--timeout"], dest: "timeout", type: floatType, default: 60, metavar: "SECONDS", help: "wall-clock limit for one script (default: 60)" },
        { flags: ["--memory-mb"], dest: "memory_mb", type: intType, default: 2048, metavar: "MB", help: "heap limit for one script (default: 2048)" },
      ],
    },
    { name: "themes", help: "list built-in themes", options: [jsonFlag()] },
    { name: "icons", help: "list built-in icons", options: [{ flags: ["--domain"], dest: "domain", default: null }, jsonFlag()] },
    {
      name: "api",
      help: "reference of the public API (names, signatures, summaries)",
      description:
        "List every name the package exports and the plot, draft, sequence and gantt kits with kind, signature and a summary. " +
        "NAME narrows it (a class, function, kit module or substring); a class also lists its methods. Exits 1 if NAME matches nothing.",
      positionals: [{ dest: "name", nargs: "?", metavar: "NAME" }],
      options: [jsonFlag()],
    },
    {
      name: "examples",
      help: "list the example gallery, or its domains",
      description: "List example scripts as DOMAIN/NAME with a title. Without --domain, list domains with their counts instead.",
      options: [
        { flags: ["--domain"], dest: "domain", default: null, help: "only this domain (e.g. finance, cad)" },
        { flags: ["--dir"], dest: "dir", default: null, help: "examples directory (default: ./examples, else the checkout's)" },
        jsonFlag(),
      ],
    },
    {
      name: "source",
      help: "print an example's script",
      description:
        "Print the script of an example, DOMAIN/NAME (the numeric prefix of NAME is optional) or a NAME unique in the gallery. Exits 1 if there is no such example.",
      positionals: [{ dest: "example", metavar: "EXAMPLE" }],
      options: [{ flags: ["--dir"], dest: "dir", default: null, help: "examples directory (default: ./examples, else the checkout's)" }],
    },
    ...cliSpec.commands(cli),
  ];
}

// --- script discovery and loading ------------------------------------------------------------------

/** `[has_diagram, error]` for a candidate script found while scanning a directory. */
export function scan(path: string): [boolean, Error | null] {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (exc) {
    return [false, exc as Error];
  }
  return [exportsDiagram(text), null];
}

/**
 * Scripts to render, each with its output subdirectory.
 *
 * A directly named path is always included, unchecked (a load error there surfaces through the normal
 * load path). When scanning a directory, a script file that cannot be read is appended to `errors` as
 * `[path, error]` instead of being silently dropped; a file that defines no exported `diagram()` is
 * skipped without error, since that is how helper modules are excluded.
 */
export function discover(paths: string[], errors: [string, Error][] | null = null): [string, string][] {
  const found: [string, string][] = [];
  for (const path of paths) {
    if (existsSync(path) && statSync(path).isDirectory()) {
      for (const rel of walkFiles(path)) {
        if (!isScriptName(rel[rel.length - 1]!)) continue;
        const script = displayPath(join(path, ...rel));
        const [has, exc] = scan(script);
        if (exc !== null) {
          errors?.push([script, exc]);
          continue;
        }
        if (has) found.push([script, rel.length > 1 ? rel.slice(0, -1).join("/") : "."]);
      }
    } else found.push([displayPath(path), "."]);
  }
  return found;
}

let loaded = 0;

function typeName(v: unknown): string {
  if (v === null || v === undefined) return "NoneType";
  if (typeof v === "object") return (v as object).constructor?.name ?? "object";
  return typeof v;
}

/** Run a script and return `[diagram(), output stem]`. */
export async function loadScript(path: string): Promise<[Diagram, string]> {
  loaded++;
  const abs = resolve(path);
  const mod = (await import(/* @vite-ignore */ `${pathToFileURL(abs).href}?dac=${loaded}`)) as Record<string, unknown>;
  const build = mod.diagram;
  if (typeof build !== "function") throw new ValueError("defines no diagram() function");
  const diag: unknown = await (build as () => unknown)();
  if (!(diag instanceof Diagram)) throw new ValueError(`diagram() returned ${typeName(diag)}, not Diagram`);
  const stem = mod.OUTPUT_STEM !== undefined && mod.OUTPUT_STEM !== null ? String(mod.OUTPUT_STEM) : scriptStem(basename(path));
  return [diag, stem];
}

// --- the CLI proper ---------------------------------------------------------------------------------

function messageOf(exc: unknown): string {
  return exc instanceof Error ? exc.message : String(exc);
}

/** The context handed to the command handlers (and `cli_spec`) for one run. */
export function makeContext(io: Io): CliContext {
  const cli: CliContext = {
    io,
    emit: (doc) => io.out(jsonText(doc, 2) + "\n"),
    formats,
    defects,
    DEFAULT_FORMATS,
    listThemes: () => [...listThemes()],
    layoutFlags,
    jsonFlag,
    configure(diag, args, theme = null) {
      diag.configure({
        layout: args.layout ?? null,
        direction: args.direction ?? null,
        layoutFile: args.layout_file ?? null,
        theme,
        interactive: args.interactive ?? null,
        shadow: args.shadow ?? null,
        scale: args.scale ?? null,
        fontFamily: args.font ?? null,
        fontFile: args.font_file ?? null,
      });
    },
    missingLayoutFile(args) {
      const file = args.layout_file;
      if (file !== null && file !== undefined && !(existsSync(file) && statSync(file).isFile())) {
        io.err(`error: --layout-file: ${file} does not exist\n`);
        return true;
      }
      return false;
    },
  };
  return cli;
}

function report(io: Io, path: string, exc: unknown, debug: boolean): void {
  if (debug && exc instanceof Error) io.err((exc.stack ?? String(exc)) + "\n");
  io.err(`error: ${path}: ${messageOf(exc)}\n`);
}

function failure(path: string, exc: unknown, code = "script_error"): Record<string, unknown> {
  return { file: path, ...errorDict(code, messageOf(exc), scriptLine(exc, path)) };
}

async function renderCommand(args: Args, cli: CliContext): Promise<number> {
  const io = cli.io;
  if (args.out !== null && existsSync(args.out) && statSync(args.out).isFile()) {
    io.err(`error: --out: ${args.out} is an existing file, not a directory\n`);
    return 2;
  }
  if (cli.missingLayoutFile(args)) return 2;
  let status = 0;
  const writtenJson: Record<string, unknown>[] = [];
  const failedJson: Record<string, unknown>[] = [];
  const errors: [string, Error][] = [];
  const scripts = discover(args.paths, errors);
  for (const [script, exc] of errors) {
    report(io, script, exc, args.debug);
    failedJson.push(failure(script, exc));
    status = 1;
  }
  if (scripts.length === 0 && errors.length === 0) {
    const listed = (args.paths as string[]).join(", ");
    io.err(`error: no diagram scripts found in ${listed}\n`);
    if (args.json) cli.emit({ written: [], failed: [{ file: listed, ...errorDict("no_scripts", `no diagram scripts found in ${listed}`) }] });
    return 1;
  }
  const writtenBy = new Map<string, string>();
  for (const [script, subdir] of scripts) {
    try {
      const [diag, stem] = await loadScript(script);
      const outDir = args.out === null ? dirname(script) : join(args.out, subdir);
      const target = displayPath(join(outDir, stem));
      if (writtenBy.has(target)) {
        throw new ValueError(`output ${target}.* was already written by ${writtenBy.get(target)}; rename one script or set OUTPUT_STEM`);
      }
      writtenBy.set(target, script);
      cli.configure(diag, args, args.theme);
      for (const [fmt, written] of renderAll(diag, outDir, stem, args.format)) {
        if (args.json) writtenJson.push({ script, format: fmt, file: written });
        else io.out(`wrote ${written}\n`);
      }
    } catch (exc) {
      report(io, script, exc, args.debug); // report and continue with the next script
      failedJson.push(failure(script, exc));
      status = 1;
    }
  }
  if (args.json) cli.emit({ written: writtenJson, failed: failedJson });
  return status;
}

async function lintCommand(args: Args, cli: CliContext): Promise<number> {
  const io = cli.io;
  if (cli.missingLayoutFile(args)) return 2;
  const errors: [string, Error][] = [];
  const scripts = discover(args.paths, errors);
  let failed = errors.length;
  const failedJson = errors.map(([script, exc]) => failure(script, exc));
  const findingsOut: Record<string, unknown>[] = [];
  for (const [script, exc] of errors) report(io, script, exc, args.debug);
  if (scripts.length === 0 && errors.length === 0) {
    const listed = (args.paths as string[]).join(", ");
    io.err(`error: no diagram scripts found in ${listed}\n`);
    if (args.json) cli.emit({ checked: 0, findings: [], failed: [{ file: listed, ...errorDict("no_scripts", `no diagram scripts found in ${listed}`) }] });
    return 1;
  }
  let total = 0;
  const ignore = new Set<string>(args.ignore);
  for (const [script] of scripts) {
    const caught: string[] = [];
    let findings: ReturnType<typeof auditFindings>;
    const restore = setLayoutWarningHandler((w) => {
      caught.push(w.message);
    });
    try {
      const [diag] = await loadScript(script);
      cli.configure(diag, args);
      findings = auditFindings(diag).filter((f) => !ignore.has(f.kind));
    } catch (exc) {
      report(io, script, exc, args.debug);
      failedJson.push(failure(script, exc));
      failed++;
      continue;
    } finally {
      restore();
    }
    if (args.json) findingsOut.push(...findingsJson(findings, caught).map((f) => ({ file: script, ...f })));
    else {
      for (const f of findings) io.out(`${script}: ${f}\n`);
      for (const w of caught) io.out(`${script}: layout_warning: ${w}\n`);
    }
    total += findings.length + caught.length;
  }
  const checked = scripts.length - (failed - errors.length);
  if (args.json) cli.emit({ checked, findings: findingsOut, failed: failedJson });
  else if (!args.quiet) io.out(`${checked} diagram${checked !== 1 ? "s" : ""} checked, ${total} finding${total !== 1 ? "s" : ""}\n`);
  return total || failed ? 1 : 0;
}

async function layoutExportCommand(args: Args, cli: CliContext): Promise<number> {
  const io = cli.io;
  if (cli.missingLayoutFile(args)) return 2;
  const script: string = args.script;
  const target: string = args.output ?? script.slice(0, script.length - extname(script).length) + ".layout.json";
  if (existsSync(target) && statSync(target).isDirectory()) {
    io.err(`error: --output: ${target} is a directory, not a file\n`);
    return 2;
  }
  try {
    const [diag] = await loadScript(script);
    cli.configure(diag, args);
    const text = exportLayout(diag);
    mkdirSync(dirname(resolve(target)), { recursive: true });
    writeFileSync(target, text, "utf8");
    io.out(`wrote ${target}\n`);
    return 0;
  } catch (exc) {
    report(io, script, exc, args.debug);
    return 1;
  }
}

function iconsCommand(args: Args, cli: CliContext): number {
  const rows = [...ShapeLibrary.ICON_CATALOG.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .filter(([, [domain]]) => args.domain === null || domain === args.domain)
    .map(([name, [domain, description]]) => [name, domain, description] as const);
  if (args.json) cli.emit({ icons: rows.map(([name, domain, description]) => ({ name, domain, description })) });
  else for (const row of rows) cli.io.out(row.join("\t") + "\n");
  return 0;
}

async function apiCommand(args: Args, cli: CliContext): Promise<number> {
  const ref = await apiReference(args.name);
  if (args.json) cli.emit(ref);
  else if (ref.entries.length) cli.io.out(formatApi(ref) + "\n");
  if (ref.entries.length === 0) {
    cli.io.err(`error: no public API name matches ${pyStrRepr(args.name)}\n`);
    return 1;
  }
  return 0;
}

function examplesDir(args: Args, cli: CliContext): string | null {
  const found: string | null = args.dir !== null ? args.dir : findExamplesDir(".");
  if (found === null || !(existsSync(found) && statSync(found).isDirectory())) {
    cli.io.err("error: no examples directory found; pass --dir\n");
    return null;
  }
  return found;
}

function examplesCommand(args: Args, cli: CliContext): number {
  const base = examplesDir(args, cli);
  if (base === null) return 1;
  if (args.domain) {
    const items = listExamples(base, args.domain);
    if (args.json) cli.emit({ domain: args.domain, count: items.length, examples: items });
    else for (const ex of items) cli.io.out(`${ex.domain}/${ex.name}\t${ex.title}\n`);
    if (items.length === 0) cli.io.err(`error: no examples in domain ${pyStrRepr(args.domain)}\n`);
    return items.length ? 0 : 1;
  }
  const doms = domains(base);
  if (args.json) cli.emit({ total: doms.reduce((n, d) => n + d.count, 0), domains: doms });
  else for (const d of doms) cli.io.out(`${d.domain}\t${d.count}\n`);
  return 0;
}

function sourceCommand(args: Args, cli: CliContext): number {
  const base = examplesDir(args, cli);
  if (base === null) return 1;
  try {
    cli.io.out(resolveExample(base, args.example, 10 ** 9).source);
    return 0;
  } catch (exc) {
    cli.io.err(`error: ${messageOf(exc)}\n`);
    return 1;
  }
}

/** Run `fn` with anything the script writes to stdout sent to stderr instead (for `--json`). */
async function withStdoutToStderr<T>(io: Io, on: boolean, fn: () => Promise<T> | T): Promise<T> {
  if (!on) return fn();
  const original = process.stdout.write;
  process.stdout.write = ((chunk: string | Uint8Array): boolean => {
    io.err(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return true;
  }) as typeof process.stdout.write;
  try {
    return await fn();
  } finally {
    process.stdout.write = original;
  }
}

/** Run the CLI; returns the process exit code. */
export async function main(argv: readonly string[] = process.argv.slice(2), io: Io = processIo()): Promise<number> {
  const cli = makeContext(io);
  const root: CommandSpec = { name: PROG, commands: buildCommands(cli), subDest: "command" };
  let parsed;
  try {
    parsed = parseArgs(PROG, root, argv);
  } catch (exc) {
    if (exc instanceof HelpRequested) {
      io.out(exc.text);
      return 0;
    }
    if (exc instanceof UsageError) {
      if (exc.usage) io.err(exc.usage + "\n");
      io.err(`${PROG}: error: ${exc.message}\n`);
      return 2;
    }
    throw exc;
  }
  const args: Args = parsed.values;
  const [command, sub] = parsed.path;
  switch (command) {
    case "render":
    case "lint":
    case "render-spec":
    case "lint-spec":
    case "validate-spec": {
      const handlers: Record<string, (a: Args, c: CliContext) => Promise<number> | number> = {
        render: renderCommand,
        lint: lintCommand,
        "render-spec": cliSpec.renderSpec,
        "lint-spec": cliSpec.lintSpec,
        "validate-spec": cliSpec.validateSpec,
      };
      return withStdoutToStderr(io, Boolean(args.json), () => handlers[command]!(args, cli));
    }
    case "layout":
      if (sub === "export") return layoutExportCommand(args, cli);
      return 2;
    case "mcp": {
      const { serve } = await import("./mcp.js");
      return serve(resolve(args.root), { timeout: args.timeout, memoryMb: args.memory_mb });
    }
    case "themes":
      if (args.json) cli.emit({ themes: [...listThemes()] });
      else io.out([...listThemes()].join("\n") + "\n");
      return 0;
    case "api":
      return apiCommand(args, cli);
    case "examples":
      return examplesCommand(args, cli);
    case "source":
      return sourceCommand(args, cli);
    default:
      return iconsCommand(args, cli);
  }
}

function isEntryPoint(): boolean {
  if (!isMainThread || !process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  // The reader closed the pipe (`examples | head`): stop quietly, with the status a SIGPIPE death gives.
  process.stdout.on("error", (exc: NodeJS.ErrnoException) => {
    if (exc.code === "EPIPE") process.exit(141);
    throw exc;
  });
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (exc) => {
      process.stderr.write(`error: ${exc instanceof Error ? (exc.stack ?? exc.message) : String(exc)}\n`);
      process.exitCode = 1;
    },
  );
}

// Re-exported for tests and callers that build their own parsers.
export { parseArgs, UsageError, HelpRequested };
void readdirSync;
void relative;
