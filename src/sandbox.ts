/**
 * Run one diagram script in a resource-limited worker thread.
 *
 * A diagram script is arbitrary JavaScript (or TypeScript). The MCP server runs it here instead of
 * in its own thread, so a script that loops forever or allocates without bound cannot hang the
 * server or take it down with it.
 *
 * What this gives: a wall-clock timeout (the worker is terminated, which stops even a synchronous
 * infinite loop), a V8 heap cap (`resourceLimits`; an out-of-memory worker is killed and reported
 * as `resource_limit`), no stdin, stdout discarded, stderr capped, and a scrubbed environment. The
 * worker reports through a result file in a scratch directory, not through a message channel a
 * script could write to.
 *
 * What it does NOT give, unlike a child process: a worker thread is not a security boundary. It
 * shares the server's user, file system and network, a script can read and write any file the
 * server user can, and the heap cap does not cover `Buffer` / `ArrayBuffer` memory allocated
 * outside the V8 heap. `cpu` is accepted for symmetry with the Python limits, but only the
 * wall-clock timeout bounds CPU time. Confine the server with a container or a separate user when
 * the scripts are not yours.
 *
 * The worker is this same module: it is started with a bootstrap that imports it, and the
 * `workerData` marker below makes it run the job instead of exporting.
 */
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { scriptLine, scrub } from "./agent_api.js";

/** Bytes of a worker's stderr kept for the error message. */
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
  /** CPU seconds (accepted for parity with Python; the wall-clock timeout is what bounds a worker). */
  readonly cpu: number;
  /** V8 old-generation heap cap in MiB. */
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

const MARK = "__dacSandbox";

function entryUrl(): URL {
  return new URL(import.meta.url);
}

function fromTypeScript(): boolean {
  return import.meta.url.endsWith(".ts");
}

function libraryUrl(): string {
  return new URL(fromTypeScript() ? "./index.ts" : "./index.js", import.meta.url).href;
}

function tsxUrl(): string | null {
  try {
    // tsx's ESM API: the worker registers it itself (a worker does not inherit the main thread's hooks).
    const resolve = (import.meta as { resolve?: (s: string) => string }).resolve;
    if (typeof resolve === "function") return resolve("tsx/esm/api");
  } catch {
    // fall through
  }
  try {
    const pkg = createRequire(import.meta.url).resolve("tsx/package.json");
    return pathToFileURL(join(dirname(pkg), "dist", "esm", "api", "index.mjs")).href;
  } catch {
    return null;
  }
}

function scrubbedEnv(): Record<string, string> {
  const keep = ["PATH", "HOME", "LANG", "LC_ALL", "TMPDIR", "SYSTEMROOT"];
  const env: Record<string, string> = {};
  for (const k of keep) if (process.env[k] !== undefined) env[k] = process.env[k]!;
  return env;
}

const BOOTSTRAP = `
const { workerData, parentPort } = require("node:worker_threads");
(workerData.tsx ? import(workerData.tsx).then((api) => api.register()) : Promise.resolve())
  .then(() => import(workerData.entry))
  .catch((e) => {
  parentPort.postMessage({ fatal: String((e && e.stack) || e) });
  process.exit(1);
});
`;

/**
 * Run `job` in a worker and return its result. Throws {@link SandboxError} on a timeout, an
 * out-of-memory kill, a script error, or no result.
 */
export async function run(job: Job, limits: Limits = new Limits()): Promise<SandboxResult> {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), "dac-sandbox-")));
  const hide: Record<string, string> = { [tmp]: "<sandbox>" };
  let worker: Worker | null = null;
  let timer: NodeJS.Timeout | null = null;
  try {
    const wjob: WorkerJob = {
      op: job.op,
      formats: job.formats,
      theme: job.theme ?? null,
      stem: job.stem ?? null,
      ignore: job.ignore,
      script: job.script,
      result: join(tmp, "result.json"),
      outdir: join(tmp, "out"),
    };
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

    const tsx = fromTypeScript() ? tsxUrl() : null;
    worker = new Worker(BOOTSTRAP, {
      eval: true,
      workerData: { [MARK]: true, entry: entryUrl().href, tsx, job: wjob },
      resourceLimits: {
        maxOldGenerationSizeMb: limits.memoryMb,
        maxYoungGenerationSizeMb: Math.max(8, Math.min(256, limits.memoryMb >> 3)),
      },
      stdin: false,
      stdout: true,
      stderr: true,
      env: scrubbedEnv(),
    });
    worker.stdout.resume(); // discarded
    let stderr = Buffer.alloc(0);
    worker.stderr.on("data", (chunk: Buffer) => {
      stderr = Buffer.concat([stderr, chunk]);
      if (stderr.length > 4 * MAX_STDERR) stderr = stderr.subarray(stderr.length - 4 * MAX_STDERR);
    });
    let fatal: string | null = null;
    worker.on("message", (m: { fatal?: string }) => {
      if (m && typeof m.fatal === "string") fatal = m.fatal;
    });

    const w = worker;
    const outcome = await new Promise<"exit" | "timeout" | "oom" | "error">((resolve) => {
      let failure: Error | null = null;
      timer = setTimeout(() => {
        resolve("timeout");
        void w.terminate();
      }, Math.max(0, limits.timeout * 1000));
      w.once("error", (err: Error & { code?: string }) => {
        failure = err;
        if (err.code === "ERR_WORKER_OUT_OF_MEMORY") resolve("oom");
        else {
          if (!fatal) fatal = String(err.stack ?? err);
          resolve("error");
        }
      });
      w.once("exit", () => resolve(failure ? "error" : "exit"));
    });
    if (timer) clearTimeout(timer);
    timer = null;
    void worker.terminate();

    if (outcome === "timeout") {
      throw new SandboxError(`script exceeded the ${limits.timeout}s time limit`, "timeout");
    }
    if (outcome === "oom") {
      throw new SandboxError(`script did not complete: worker ran out of memory (limit ${limits.memoryMb} MiB)`, "resource_limit");
    }
    if (!existsSync(wjob.result)) {
      const tail = stderr.subarray(stderr.length - MAX_STDERR).toString("utf8").trim().split("\n");
      // A JS stack starts with the message (unlike a Python traceback, which ends with it).
      const fatalText = fatal as string | null;
      let hint = fatalText !== null ? (fatalText.trim().split("\n").find(Boolean) ?? "") : (tail[tail.length - 1] ?? "").trim();
      if (process.env.DAC_SANDBOX_DEBUG) process.stderr.write(`sandbox: ${fatalText ?? tail.join("\n")}\n`);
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
      files[fmt] = [basename(name), new Uint8Array(readFileSync(name))];
    }
    const out: SandboxResult = { files };
    if (result.stem !== undefined) out.stem = result.stem;
    if (result.findings !== undefined) out.findings = result.findings;
    if (result.warnings !== undefined) out.warnings = result.warnings;
    return out;
  } finally {
    if (timer) clearTimeout(timer);
    if (worker) void worker.terminate();
    rmSync(tmp, { recursive: true, force: true });
  }
}

// --- worker side ---------------------------------------------------------------------------------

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

async function workerMain(job: WorkerJob): Promise<void> {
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
  parentPort?.postMessage({ done: true });
  process.exit(0);
}

if (!isMainThread && (workerData as { [MARK]?: boolean } | null)?.[MARK] === true) {
  void workerMain((workerData as { job: WorkerJob }).job);
}
