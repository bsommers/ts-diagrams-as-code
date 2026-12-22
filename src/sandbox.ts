/**
 * Run one diagram script in a resource-limited, confined child process.
 *
 * A diagram script is arbitrary JavaScript (or TypeScript). The MCP server runs it here instead of
 * in its own process, so a script that loops forever, allocates without bound, writes to file
 * descriptor 1 or reads stdin cannot hang, crash or corrupt the server.
 *
 * What this gives, like the Python reference: a wall-clock timeout (the whole process group is
 * killed), CPU-time and data-segment limits on POSIX (`ulimit -t`, `ulimit -d`) plus a V8 heap cap,
 * no stdin, stdout discarded, stderr capped, and a scrubbed environment. The child reports through
 * a result file, never through a pipe a script could write to.
 *
 * Beyond the Python reference, where Node supports it (`--permission`, Node 22.13+), the child is
 * confined by Node's permission model: it may read only the library's package directory, the
 * script's own directory and its scratch directory, write only the scratch directory, and may not
 * start child processes, load native addons or use the inspector. Node 25+ also denies network
 * access. {@link confinement} reports what the running Node enforces. Two limits remain:
 * - The permission model is a Node feature, not an OS sandbox. For scripts from people you do not
 *   trust, run the server in a container or as a separate low-privilege user as well.
 * - PNG output is rasterized by the server from the child's SVG (resvg or Inkscape/ImageMagick
 *   cannot run inside the confinement), as the Python reference rasterizes without file isolation.
 * When running from TypeScript source (tests, `tsx`), worker threads are allowed in the child
 * because tsx runs its loader in one; workers inherit the same permissions. The compiled package
 * does not allow them.
 *
 * The child is this same module, run as `node sandbox.js <job.json>`.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { scriptLine, scrub } from "./agent_api.js";

/** Bytes of a child's stderr kept for the error message. */
export const MAX_STDERR = 4096;

/** The script could not be run to completion within its limits. */
export class SandboxError extends Error {
  override name = "SandboxError";
  /** A stable name (see `ERROR_CODES`): `script_error`, `timeout`, `resource_limit`, `sandbox_failure`... */
  readonly code: string;
  /** The line in the user's script that raised, when known. */
  readonly line: number | null;

  constructor(message: string, code = "script_error", line: number | null = null) {
    super(message);
    this.code = code;
    this.line = line;
  }
}

/** Resource limits for one run. */
export class Limits {
  /** Wall-clock seconds. */
  readonly timeout: number;
  /** CPU seconds (POSIX). */
  readonly cpu: number;
  /** V8 heap cap in MiB; the data segment (POSIX) is capped at this plus a margin for code and buffers. */
  readonly memoryMb: number;

  constructor(options: { timeout?: number; cpu?: number; memoryMb?: number } = {}) {
    this.timeout = options.timeout ?? 60;
    this.cpu = options.cpu ?? 60;
    this.memoryMb = options.memoryMb ?? 2048;
  }
}

/** What to run. Name the script by `script` (a path) or give its text as `source`; or give a `spec`. */
export interface Job {
  /** `render` writes the formats to a scratch directory and returns them; `lint` returns findings. */
  op: "render" | "lint";
  script?: string;
  /** Script text (JavaScript, ES module); written to a file in the scratch directory. */
  source?: string;
  /** A validated declarative spec (a `NormSpec`); no user code runs, but its layout is still bounded. */
  spec?: unknown;
  formats?: readonly string[];
  theme?: string | null;
  stem?: string | null;
  ignore?: readonly string[];
}

/** The result of a successful run. */
export interface SandboxResult {
  stem?: string;
  /** format to `[file name, bytes]`, for a render. */
  files: Record<string, [string, Uint8Array]>;
  findings?: { kind: string; detail: string; ids: string[] }[];
  warnings?: string[];
}

interface WorkerJob extends Omit<Job, "spec" | "source"> {
  spec_file?: string;
  result: string;
  outdir: string;
}

/** Extra data-segment room above the heap cap: code, young generation, buffers. */
const DATA_MARGIN_MB = 512;

function fromTypeScript(): boolean {
  return import.meta.url.endsWith(".ts");
}

function libraryUrl(): string {
  return new URL(fromTypeScript() ? "./index.ts" : "./index.js", import.meta.url).href;
}

/** The library's package directory (the parent of `src/` or `dist/`). */
function packageRoot(): string {
  return dirname(dirname(fileURLToPath(import.meta.url)));
}

function tsxLoader(): string | null {
  try {
    const resolve = (import.meta as { resolve?: (s: string) => string }).resolve;
    if (typeof resolve === "function") return resolve("tsx");
  } catch {
    // fall through (vitest has no import.meta.resolve)
  }
  try {
    const loader = join(dirname(createRequire(import.meta.url).resolve("tsx/package.json")), "dist", "loader.mjs");
    return existsSync(loader) ? pathToFileURL(loader).href : null;
  } catch {
    return null;
  }
}

/** What Node's permission model can enforce in this Node: file and process confinement, and network. */
export function confinement(): { files: boolean; network: boolean } {
  const flags = process.allowedNodeEnvironmentFlags;
  const files = flags.has("--permission");
  return { files, network: files && flags.has("--allow-net") };
}

function scrubbedEnv(): Record<string, string> {
  const keep = ["PATH", "HOME", "LANG", "LC_ALL", "TMPDIR", "SYSTEMROOT"];
  const env: Record<string, string> = {};
  for (const k of keep) if (process.env[k] !== undefined) env[k] = process.env[k]!;
  return env;
}

/** tsx probes the working directory with its letter case inverted; that path does not exist. */
function invertCase(p: string): string {
  let out = "";
  for (const ch of p) {
    const up = ch.toUpperCase();
    out += ch === up ? ch.toLowerCase() : up;
  }
  return out;
}

/** The node arguments of the child: heap cap, confinement, loader, entry and job file. */
function nodeArgs(limits: Limits, tmp: string, readable: string[], jobFile: string): string[] {
  const args = [`--max-old-space-size=${Math.max(16, Math.floor(limits.memoryMb))}`];
  if (confinement().files) {
    args.push("--permission");
    for (const dir of [packageRoot(), tmp, ...readable]) args.push(`--allow-fs-read=${dir}`);
    args.push(`--allow-fs-write=${tmp}`);
  }
  if (fromTypeScript()) {
    const tsx = tsxLoader();
    if (tsx === null) throw new SandboxError("running from TypeScript source needs tsx installed", "sandbox_failure");
    if (confinement().files) args.push("--allow-worker", `--allow-fs-read=${invertCase(tmp)}`, "--no-warnings");
    args.push(`--import=${tsx}`);
  }
  args.push(fileURLToPath(import.meta.url), jobFile);
  return args;
}

/** The command line of the child: on POSIX through `sh` to set `ulimit`s, then `exec node`. */
function command(limits: Limits, args: string[]): [string, string[]] {
  if (process.platform === "win32") return [process.execPath, args];
  const cpu = Math.max(1, Math.ceil(limits.cpu));
  const dataKb = (Math.floor(limits.memoryMb) + DATA_MARGIN_MB) * 1024;
  const script = `ulimit -t ${cpu} 2>/dev/null; ulimit -d ${dataKb} 2>/dev/null; exec "$0" "$@"`;
  return ["/bin/sh", ["-c", script, process.execPath, ...args]];
}

/**
 * Run `job` in a child process and return its result. Throws {@link SandboxError} on a timeout, a
 * resource limit, a script error, or no result.
 */
export async function run(job: Job, limits: Limits = new Limits()): Promise<SandboxResult> {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), "dac-sandbox-")));
  const hide: Record<string, string> = { [tmp]: "<sandbox>" };
  const readable: string[] = [];
  try {
    const formats = job.formats ?? ["svg"];
    // PNG is rasterized here from the child's SVG: the confined child cannot run a rasterizer.
    const wantPng = job.op === "render" && formats.includes("png");
    const childFormats = wantPng ? [...new Set(["svg", ...formats.filter((f) => f !== "png")])] : formats;
    const wjob: WorkerJob = {
      op: job.op,
      formats: childFormats,
      theme: job.theme ?? null,
      stem: job.stem ?? null,
      ignore: job.ignore,
      script: job.script,
      result: join(tmp, "result.json"),
      outdir: join(tmp, "out"),
    };
    if (job.script !== undefined && existsSync(job.script)) {
      const real = realpathSync(job.script);
      wjob.script = real;
      readable.push(dirname(real));
    }
    if (job.source !== undefined) {
      // The script imports the library as "ts-diagrams-as-code": give it a resolvable copy.
      const pkg = join(tmp, "node_modules", "ts-diagrams-as-code");
      mkdirSync(pkg, { recursive: true });
      writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: "ts-diagrams-as-code", type: "module", exports: "./index.mjs" }));
      writeFileSync(join(pkg, "index.mjs"), `export * from ${JSON.stringify(libraryUrl())};\n`);
      const file = join(tmp, "script.mjs");
      writeFileSync(file, job.source, "utf8");
      wjob.script = file;
    }
    if (job.spec !== undefined) {
      const { dumps } = await import("./spec/index.js");
      const file = join(tmp, "spec.json");
      writeFileSync(file, dumps(job.spec), "utf8");
      wjob.spec_file = file;
    }
    mkdirSync(wjob.outdir);
    const jobFile = join(tmp, "job.json");
    writeFileSync(jobFile, JSON.stringify(wjob), "utf8");

    const [cmd, argv] = command(limits, nodeArgs(limits, tmp, readable, jobFile));
    const posix = process.platform !== "win32";
    const child = spawn(cmd, argv, { cwd: tmp, env: scrubbedEnv(), stdio: ["ignore", "ignore", "pipe"], detached: posix, windowsHide: true });
    let stderr = Buffer.alloc(0);
    child.stderr!.on("data", (chunk: Buffer) => {
      stderr = Buffer.concat([stderr, chunk]);
      if (stderr.length > 4 * MAX_STDERR) stderr = stderr.subarray(stderr.length - 4 * MAX_STDERR);
    });
    const kill = (): void => {
      try {
        if (posix && child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
        else child.kill("SIGKILL");
      } catch {
        // already gone
      }
    };
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, Math.max(0, limits.timeout * 1000));
    const [code, signal] = await new Promise<[number | null, NodeJS.Signals | null]>((resolve) => {
      child.once("error", () => resolve([null, null]));
      child.once("close", (c, s) => resolve([c, s]));
    });
    clearTimeout(timer);
    kill(); // any grandchildren left in the group

    const errText = stderr.toString("utf8");
    if (timedOut) throw new SandboxError(`script exceeded the ${limits.timeout}s time limit`, "timeout");
    if (signal === "SIGXCPU" || (signal === "SIGKILL" && !existsSync(wjob.result))) {
      throw new SandboxError(`script exceeded the ${limits.cpu}s CPU limit`, "resource_limit");
    }
    if (/heap out of memory|Failed to reserve|Allocation failed/i.test(errText) && !existsSync(wjob.result)) {
      throw new SandboxError(`script did not complete: out of memory (limit ${limits.memoryMb} MiB)`, "resource_limit");
    }
    if (!existsSync(wjob.result)) {
      const lines = errText.slice(-MAX_STDERR).trim().split("\n").map((l) => l.trim());
      // A JS stack starts with the message (unlike a Python traceback, which ends with it).
      let hint = lines.find((l) => /^[A-Za-z]*Error\b|^Error \[/.test(l)) ?? lines[lines.length - 1] ?? "";
      if (process.env.DAC_SANDBOX_DEBUG) process.stderr.write(`sandbox: exit ${code} ${signal ?? ""}\n${errText}\n`);
      if (!hint) hint = "no output";
      throw new SandboxError(`script did not complete: ${scrub(hint, hide)}`, "sandbox_failure");
    }
    const result = JSON.parse(readFileSync(wjob.result, "utf8")) as {
      error?: string;
      code?: string;
      line?: number | null;
      files?: Record<string, string>;
      stem?: string;
      findings?: SandboxResult["findings"];
      warnings?: string[];
    };
    if (result.error !== undefined) {
      throw new SandboxError(scrub(result.error, hide), result.code ?? "script_error", result.line ?? null);
    }
    // Collect output files (name -> bytes) before the scratch directory disappears.
    const files: SandboxResult["files"] = {};
    for (const [fmt, name] of Object.entries(result.files ?? {})) {
      const real = realpathSync(name);
      if (dirname(real) !== realpathSync(wjob.outdir)) throw new SandboxError("script output escaped the scratch directory", "sandbox_failure");
      files[fmt] = [basename(real), new Uint8Array(readFileSync(real))];
    }
    if (wantPng) {
      const svg = files.svg;
      if (svg === undefined) throw new SandboxError("script did not produce an SVG to rasterize", "sandbox_failure");
      const { svgToPng } = await import("./rasterize.js");
      const pngName = svg[0].replace(/\.svg$/, ".png");
      files.png = [pngName, svgToPng(new TextDecoder().decode(svg[1]), join(tmp, "png", pngName))];
      if (!formats.includes("svg")) delete files.svg;
      // Keep renderAll's format order.
      const ordered: SandboxResult["files"] = {};
      for (const f of ["svg", "png", "pdf", "bom"]) if (files[f] !== undefined) ordered[f] = files[f]!;
      for (const k of Object.keys(files)) delete files[k];
      Object.assign(files, ordered);
    }
    const out: SandboxResult = { files };
    if (result.stem !== undefined) out.stem = result.stem;
    if (result.findings !== undefined) out.findings = result.findings;
    if (result.warnings !== undefined) out.warnings = result.warnings;
    return out;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// --- child side ---------------------------------------------------------------------------------

async function work(job: WorkerJob): Promise<Record<string, unknown>> {
  await import("./output.js"); // installs the file readers
  const { setLayoutWarningHandler } = await import("./layout/base.js");
  const { auditFindings, findingsJson } = await import("./audit.js");
  let diag: import("./diagram.js").Diagram;
  let stem: string;
  if (job.spec_file !== undefined) {
    const { loadSpecFile, buildDiagram } = await import("./spec/index.js");
    diag = buildDiagram(loadSpecFile(job.spec_file));
    stem = "spec";
  } else {
    const { loadScript } = await import("./cli.js");
    [diag, stem] = await loadScript(job.script!);
  }
  if (job.op === "lint") {
    const ignore = new Set(job.ignore ?? []);
    const caught: string[] = [];
    const restore = setLayoutWarningHandler((w) => {
      caught.push(w.message);
    });
    try {
      const findings = findingsJson(auditFindings(diag).filter((f) => !ignore.has(f.kind)));
      return { findings, warnings: caught };
    } finally {
      restore();
    }
  }
  const { renderAll } = await import("./output.js");
  if (job.theme) diag.configure({ theme: job.theme });
  stem = job.stem || stem;
  if (!stem || stem.includes("/") || stem.includes("\\") || stem === "." || stem === "..") {
    throw new Error(`output name ${JSON.stringify(stem)} is not a plain file stem`);
  }
  const written = renderAll(diag, job.outdir, stem, job.formats ?? ["svg"]);
  return { stem, files: Object.fromEntries(written) };
}

async function childMain(job: WorkerJob): Promise<void> {
  let out: Record<string, unknown>;
  try {
    out = await work(job);
  } catch (exc) {
    const err = exc as { name?: string; message?: string; code?: unknown };
    if (job.spec_file !== undefined) {
      const badSpec = err?.code === "invalid_spec";
      out = {
        error: badSpec ? String(err.message) : `${err?.name ?? "Error"}: ${err?.message ?? String(exc)}`,
        code: badSpec ? "invalid_spec" : "internal_error",
      };
    } else {
      out = {
        error: `${err?.name ?? "Error"}: ${err?.message ?? String(exc)}`,
        code: "script_error",
        line: scriptLine(exc, job.script ?? ""),
      };
    }
  }
  writeFileSync(job.result, JSON.stringify(out), "utf8");
  process.exit(0);
}

// Run as `node sandbox.js <job.json>`: do the job. Imported: nothing happens.
const argv1 = process.argv[1];
if (argv1 !== undefined && process.argv.length === 3 && fileURLToPath(import.meta.url) === argv1) {
  void childMain(JSON.parse(readFileSync(process.argv[2]!, "utf8")) as WorkerJob);
}
