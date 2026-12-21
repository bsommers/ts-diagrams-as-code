/**
 * The declarative-spec MCP tools: `validate_spec`, `render_spec` and `lint_spec`.
 *
 * Split out of {@link ./mcp.ts}, which registers them in `TOOLS`. The shared helpers (`ToolError`,
 * path and sandbox handling) live in `mcp` and are imported lazily inside each function, so there
 * is no import cycle at load time.
 */
import { readFileSync, statSync } from "node:fs";
import { findingsJson } from "./agent_api.js";
import { type Limits, SandboxError, run as runSandboxed } from "./sandbox.js";

export type Args = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What a tool handler gets besides its arguments: the sandbox limits and the inline-text cap. */
export interface ToolContext {
  limits: Limits;
  maxInlineChars: number;
}

const STR = { type: "string" };

export const ISSUES = {
  type: "array",
  description: "invalid_spec only: every problem found",
  items: { type: "object", properties: { path: { ...STR, description: "JSON pointer into the spec" }, message: STR } },
};
export const SPEC = {
  type: ["object", "string"],
  description:
    "A declarative diagram spec (version 1): the JSON object itself, or its JSON text. Schema: docs/diagram-spec.schema.json. " +
    "It is data; nothing in it is executed. Give this or 'path'",
};
export const SPEC_PATH = { ...STR, description: "a .json spec file relative to the root, instead of 'spec'" };

/** The validated spec named by `spec` (object or JSON text) or `path` (a file). */
export async function loadSpecArg(root: string, args: Args): Promise<import("./spec/index.js").NormSpec> {
  const dspec = await import("./spec/index.js");
  const { ToolError, inside } = await import("./mcp.js");
  if (("spec" in args) === ("path" in args)) {
    throw new ToolError("give exactly one of 'spec' (the spec itself) or 'path' (a spec file)");
  }
  try {
    if ("path" in args) {
      const target = inside(root, args.path, "path");
      let st;
      try {
        st = statSync(target);
      } catch {
        st = null;
      }
      if (st === null || !st.isFile()) throw new ToolError(`${pyRepr(args.path)} is not a file`, "not_found");
      if (st.size > 4 * dspec.MAX_SPEC_CHARS) throw new ToolError(`${pyRepr(args.path)} is too large to be a spec`, "invalid_spec");
      return dspec.loadSpec(new Uint8Array(readFileSync(target)));
    }
    return dspec.loadSpec(args.spec);
  } catch (exc) {
    if (exc instanceof dspec.SpecError) throw new ToolError(exc.message, exc.code, exc.line, exc.issues);
    throw exc;
  }
}

function pyRepr(s: unknown): string {
  const t = String(s);
  const q = t.includes("'") && !t.includes('"') ? '"' : "'";
  return q + t.replace(/\\/g, "\\\\").split(q).join("\\" + q).replace(/\n/g, "\\n") + q;
}

function only(args: Args, keys: string[]): Args {
  return Object.fromEntries(Object.entries(args).filter(([k]) => keys.includes(k)));
}

export async function toolValidateSpec(root: string, args: Args, _ctx?: ToolContext): Promise<unknown> {
  const dspec = await import("./spec/index.js");
  const spec = await loadSpecArg(root, args);
  return { ...dspec.specSummary(spec), normalized: dspec.compact(spec as unknown as Record<string, unknown>) };
}

export async function toolRenderSpec(root: string, args: Args, ctx: ToolContext): Promise<unknown> {
  const { deliver, fromSandbox, renderPlan } = await import("./mcp.js");
  const spec = await loadSpecArg(root, only(args, ["spec", "path"]));
  const { formats, needed, theme, outDir, inline, name } = renderPlan(root, args);
  if (theme) spec.theme = theme;
  let result;
  try {
    result = await runSandboxed({ op: "render", spec, formats: needed, stem: name }, ctx.limits);
  } catch (exc) {
    if (exc instanceof SandboxError) throw fromSandbox(root, exc);
    throw exc;
  }
  return deliver(root, result, formats, outDir, inline, ctx.maxInlineChars);
}

export async function toolLintSpec(root: string, args: Args, ctx: ToolContext): Promise<unknown> {
  const { fromSandbox } = await import("./mcp.js");
  const spec = await loadSpecArg(root, only(args, ["spec", "path"]));
  const ignore = new Set<string>(args.ignore ?? []);
  let result;
  try {
    result = await runSandboxed({ op: "lint", spec, ignore: [...ignore].sort() }, ctx.limits);
  } catch (exc) {
    if (exc instanceof SandboxError) throw fromSandbox(root, exc);
    throw exc;
  }
  const findings = [...(result.findings ?? []), ...findingsJson([], result.warnings ?? [])];
  return { checked: 1, count: findings.length, findings };
}
