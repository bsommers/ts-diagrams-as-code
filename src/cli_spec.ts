/**
 * The CLI commands for declarative JSON specs: `render-spec`, `lint-spec`, `validate-spec`.
 *
 * Each takes spec files, directories of them (`*.json`, not `*.layout.json` or `*.schema.json`) or
 * `-` for standard input, and follows the same contract as `render` and `lint`: `--json` prints
 * exactly one JSON document; diagnostics go to stderr as `error: <file>: <problem>`; exit 0 ok, 1 an
 * invalid spec, a finding or a failure, 2 a usage error. A spec is data, so nothing is executed; an
 * invalid one reports every problem, each with a JSON pointer.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, normalize } from "node:path";
import { errorDict, findingsJson, plainName, walkFiles } from "./agent_api.js";
import { auditFindings } from "./audit.js";
import type { CommandSpec } from "./cli_args.js";
import type { Diagram } from "./diagram.js";
import { setLayoutWarningHandler } from "./layout/base.js";
import { renderAll } from "./output.js";
import * as dspec from "./spec/index.js";

/** Where a spec is read from when its path is `-`. */
export const STDIN = "-";

/** Parsed arguments of a command (option and positional values by `dest`). */
export type Args = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What the spec commands need of `cli.ts` (passed in, so the two modules do not import each other). */
export interface CliContext {
  io: { out(text: string): void; err(text: string): void; readStdin(): Uint8Array };
  emit(doc: unknown): void;
  formats: (raw: string) => unknown;
  defects: (raw: string) => unknown;
  DEFAULT_FORMATS: string;
  listThemes(): string[];
  layoutFlags(): CommandSpec["options"];
  jsonFlag(): NonNullable<CommandSpec["options"]>[number];
  configure(diag: Diagram, args: Args, theme?: string | null): void;
  missingLayoutFile(args: Args): boolean;
}

/** The three spec commands, for the CLI's command list (`cli` supplies the shared option types). */
export function commands(cli: CliContext): CommandSpec[] {
  const pathsHelp = "spec file (.json), directory of spec files, or - for stdin";
  const common = { dest: "paths", nargs: "+" as const, metavar: "SPEC", help: pathsHelp };
  return [
    {
      name: "render-spec",
      help: "render declarative JSON diagram specs",
      description:
        "Render diagram specs (JSON data describing nodes, edges and groups; schema: docs/diagram-spec.schema.json). " +
        "Output goes beside each file, or to the current directory for stdin, unless --out is given.",
      positionals: [common],
      options: [
        { flags: ["--out"], dest: "out", default: null, help: "output directory (default: beside each spec)" },
        { flags: ["--format"], dest: "format", type: cli.formats, default: cli.formats(cli.DEFAULT_FORMATS), help: `comma-separated list from svg,png,pdf,bom (default: ${cli.DEFAULT_FORMATS})` },
        { flags: ["--theme"], dest: "theme", choices: cli.listThemes(), default: null, help: "overrides the spec's theme" },
        { flags: ["--name"], dest: "name", metavar: "STEM", default: null, help: "output file stem (one spec only; default: the file's stem, 'spec' for stdin)" },
        { flags: ["--interactive"], dest: "interactive", action: "flag", const: true, default: null, help: "emit interactive pan/zoom-enabled SVG output" },
        { flags: ["--no-interactive"], dest: "interactive", action: "flag", const: false, default: null, help: "disable interactive SVG output" },
        ...cli.layoutFlags()!,
        cli.jsonFlag(),
      ],
    },
    {
      name: "lint-spec",
      help: "report visual defects in declarative JSON diagram specs",
      description: "Validate and lay out each spec and report visual defects, as lint does for scripts. Exits 1 if a spec is invalid or anything is found.",
      positionals: [common],
      options: [
        { flags: ["--ignore"], dest: "ignore", type: cli.defects, default: [], metavar: "KIND[,KIND]", help: "defect kinds not to report" },
        { flags: ["--quiet"], dest: "quiet", action: "flag", help: "print findings only, no summary" },
        ...cli.layoutFlags()!,
        cli.jsonFlag(),
      ],
    },
    {
      name: "validate-spec",
      help: "check declarative JSON diagram specs without rendering",
      description: "Parse and validate each spec and print every problem with a JSON pointer. Nothing is laid out, so this is fast. Exits 1 if any spec is invalid.",
      positionals: [common],
      options: [{ flags: ["--debug"], dest: "debug", action: "flag", help: "show tracebacks" }, cli.jsonFlag()],
    },
  ];
}

/** Python `Path(".")`-style display of a path: no leading `./`, no trailing slash. */
export function displayPath(p: string): string {
  let n = normalize(p);
  if (n.length > 1 && n.endsWith("/")) n = n.slice(0, -1);
  return n;
}

/** `[spec file, output subdirectory]` for each named file, directory entry or `-`. */
export function discover(paths: string[]): [string, string][] {
  const found: [string, string][] = [];
  for (const path of paths) {
    if (path !== STDIN && existsSync(path) && statSync(path).isDirectory()) {
      for (const rel of walkFiles(path)) {
        const name = rel[rel.length - 1]!;
        if (name.endsWith(".json") && !name.endsWith(".layout.json") && !name.endsWith(".schema.json")) {
          found.push([displayPath(join(path, ...rel)), rel.length > 1 ? rel.slice(0, -1).join("/") : "."]);
        }
      }
    } else found.push([path === STDIN ? path : displayPath(path), "."]);
  }
  return found;
}

function read(path: string, cli: CliContext): dspec.NormSpec {
  const limit = 4 * dspec.MAX_SPEC_CHARS;
  if (path === STDIN) return dspec.loadSpec(cli.io.readStdin().subarray(0, limit + 1));
  if (statSync(path).size > limit) throw new dspec.SpecError([{ path: "", message: "file is too large to be a spec" }]);
  return dspec.loadSpec(new Uint8Array(readFileSync(path)));
}

function nameOf(path: string): string {
  return path === STDIN ? "<stdin>" : path;
}

function isOsError(e: unknown): boolean {
  const err = e as { syscall?: unknown; code?: unknown };
  return typeof err?.syscall === "string" || (typeof err?.code === "string" && /^E[A-Z0-9]+$/.test(err.code));
}

/** Report `exc` on stderr; return its `--json` failure record. */
function fail(path: string, exc: unknown, debug: boolean, cli: CliContext): Record<string, unknown> {
  if (debug && exc instanceof Error) cli.io.err((exc.stack ?? String(exc)) + "\n");
  if (exc instanceof dspec.SpecError) {
    for (const item of exc.issues) cli.io.err(`error: ${nameOf(path)}: ${item.path || "/"}: ${item.message}\n`);
    return { file: nameOf(path), ...exc.toDict() };
  }
  const err = exc as { code?: unknown; message?: string };
  const code = isOsError(exc) ? (err.code === "ENOENT" ? "not_found" : "output_error") : "internal_error";
  const message = exc instanceof Error ? exc.message : String(exc);
  cli.io.err(`error: ${nameOf(path)}: ${message}\n`);
  return { file: nameOf(path), ...errorDict(code, message) };
}

function noSpecs(args: Args, cli: CliContext, empty: Record<string, unknown>): number {
  const listed = (args.paths as string[]).join(", ");
  cli.io.err(`error: no spec files found in ${listed}\n`);
  if (args.json) cli.emit({ ...empty, failed: [{ file: listed, ...errorDict("no_scripts", `no spec files found in ${listed}`) }] });
  return 1;
}

function build(path: string, args: Args, cli: CliContext, theme: string | null = null): Diagram {
  const diag = dspec.buildDiagram(read(path, cli));
  cli.configure(diag, args, theme);
  return diag;
}

/** Run `render-spec`; returns the exit code. */
export function renderSpec(args: Args, cli: CliContext): number {
  if (args.out !== null && existsSync(args.out) && statSync(args.out).isFile()) {
    cli.io.err(`error: --out: ${args.out} is an existing file, not a directory\n`);
    return 2;
  }
  if (cli.missingLayoutFile(args)) return 2;
  const specs = discover(args.paths);
  if (args.name !== null) {
    try {
      plainName(args.name, "--name");
    } catch (exc) {
      cli.io.err(`error: ${(exc as Error).message}\n`);
      return 2;
    }
    if (specs.length !== 1) {
      cli.io.err("error: --name needs exactly one spec\n");
      return 2;
    }
  }
  if (specs.length === 0) return noSpecs(args, cli, { written: [] });
  let status = 0;
  const written: Record<string, unknown>[] = [];
  const failed: Record<string, unknown>[] = [];
  const seen = new Map<string, string>();
  for (const [path, subdir] of specs) {
    try {
      const stem: string = args.name || (path === STDIN ? "spec" : basename(path).replace(/\.json$/, ""));
      const base = path === STDIN ? "." : dirname(path);
      const outDir = args.out === null ? base : join(args.out, subdir);
      const key = displayPath(join(outDir, stem));
      if (seen.has(key)) {
        throw new Error(`output ${key}.* was already written by ${nameOf(seen.get(key)!)}; rename one or use --out`);
      }
      seen.set(key, path);
      const diag = build(path, args, cli, args.theme);
      for (const [fmt, target] of renderAll(diag, outDir, stem, args.format)) {
        if (args.json) written.push({ spec: nameOf(path), format: fmt, file: target });
        else cli.io.out(`wrote ${target}\n`);
      }
    } catch (exc) {
      failed.push(fail(path, exc, args.debug, cli));
      status = 1;
    }
  }
  if (args.json) cli.emit({ written, failed });
  return status;
}

/** Run `lint-spec`; returns the exit code. */
export function lintSpec(args: Args, cli: CliContext): number {
  if (cli.missingLayoutFile(args)) return 2;
  const specs = discover(args.paths);
  if (specs.length === 0) return noSpecs(args, cli, { checked: 0, findings: [] });
  let checked = 0;
  let total = 0;
  const findingsOut: Record<string, unknown>[] = [];
  const failed: Record<string, unknown>[] = [];
  const ignore = new Set<string>(args.ignore);
  for (const [path] of specs) {
    const caught: string[] = [];
    let findings: ReturnType<typeof auditFindings>;
    const restore = setLayoutWarningHandler((w) => {
      caught.push(w.message);
    });
    try {
      const diag = build(path, args, cli);
      findings = auditFindings(diag).filter((f) => !ignore.has(f.kind));
    } catch (exc) {
      failed.push(fail(path, exc, args.debug, cli));
      continue;
    } finally {
      restore();
    }
    checked++;
    total += findings.length + caught.length;
    if (args.json) {
      findingsOut.push(...findingsJson(findings, caught).map((f) => ({ file: nameOf(path), ...f })));
    } else {
      for (const f of findings) cli.io.out(`${nameOf(path)}: ${f}\n`);
      for (const w of caught) cli.io.out(`${nameOf(path)}: layout_warning: ${w}\n`);
    }
  }
  if (args.json) cli.emit({ checked, findings: findingsOut, failed });
  else if (!args.quiet) cli.io.out(`${checked} spec${checked !== 1 ? "s" : ""} checked, ${total} finding${total !== 1 ? "s" : ""}\n`);
  return total || failed.length ? 1 : 0;
}

/** Run `validate-spec`; returns the exit code. */
export function validateSpec(args: Args, cli: CliContext): number {
  const specs = discover(args.paths);
  if (specs.length === 0) return noSpecs(args, cli, { specs: [] });
  const results: Record<string, unknown>[] = [];
  const failed: Record<string, unknown>[] = [];
  for (const [path] of specs) {
    let spec: dspec.NormSpec;
    try {
      spec = read(path, cli);
    } catch (exc) {
      failed.push(fail(path, exc, args.debug, cli));
      continue;
    }
    const summary = dspec.specSummary(spec);
    results.push({ file: nameOf(path), ...summary });
    if (!args.json) cli.io.out(`${nameOf(path)}: valid (${summary.nodes} nodes, ${summary.edges} edges, ${summary.groups} groups)\n`);
  }
  if (args.json) cli.emit({ specs: results, failed });
  return failed.length ? 1 : 0;
}


