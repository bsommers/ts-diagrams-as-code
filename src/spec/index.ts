/**
 * Declarative diagram specs: describe a diagram as JSON data instead of code.
 *
 * A spec is a JSON object (version 1):
 *
 *     {"version": 1, "title": "Request path", "theme": "paper",
 *      "nodes": [{"id": "web", "label": "Web"}, {"id": "db", "kind": "database"}],
 *      "edges": [{"from": "web", "to": "db", "label": "SQL"}]}
 *
 * The pipeline is three small stages, each usable on its own:
 *
 * 1. `parseSpec` (parse): text to data, with size, depth, duplicate key and NaN checks.
 * 2. `validateSpec` (validate): data to a normalized spec, or a `SpecError` listing every problem
 *    with a JSON pointer.
 * 3. `buildDiagram` (build): normalized spec to `Diagram`.
 *
 * `loadDiagram` runs all three; `toSpec` goes back from a `Diagram`. Importing this module
 * wires the theme list, icon lookup and label-markup check that validation needs.
 */
import { diagramIO } from "../diagram.js";
import { auditFindings, findingsJson } from "../audit.js";
import { setLayoutWarningHandler } from "../layout/base.js";
import { buildDiagram } from "./build.js";
import { compact, toSpec } from "./export.js";
import type { Diagram } from "../diagram.js";
import { parseSpec } from "./parse.js";
import { type PyValue, isDict, jsonDumps } from "./pyvalue.js";
import { type NormSpec, validateSpec } from "./validate.js";

export * from "./model.js";
export { buildDiagram } from "./build.js";
export { compact, toSpec } from "./export.js";
export type { Dict as SpecDict } from "./export.js";
export { parseSpec } from "./parse.js";
export { specSchema, SCHEMA_ID } from "./schema.js";
export type { Obj as SpecObject } from "./schema.js";
export { OverflowError, type NormEdge, type NormGroup, type NormNode, type NormSpec, type SpecHooks, getSpecHooks, setSpecHooks, validateSpec } from "./validate.js";
export { PyFloat, type PyValue, jsonDumps, pyReprValue, pyfloat } from "./pyvalue.js";

export type SpecInput = string | Uint8Array | Map<string, PyValue> | { [k: string]: PyValue };

/** Parse (if text) and validate `source`; returns the normalized spec. */
export function loadSpec(source: SpecInput): NormSpec {
  const data = isDict(source) ? source : parseSpec(source as string | Uint8Array);
  return validateSpec(data);
}

/** Counts and settings of a normalized spec, for a validation report. */
export function specSummary(spec: NormSpec): Record<string, unknown> {
  return {
    valid: true,
    version: spec.version,
    title: spec.title,
    theme: spec.theme,
    layout: spec.layout,
    direction: spec.direction,
    nodes: spec.nodes.length,
    edges: spec.edges.length,
    groups: spec.groups.length,
  };
}

/** `spec` as indented JSON text, keys in their given order (Python `json.dumps(indent=2, ensure_ascii=False)` plus a newline). */
export function dumps(spec: unknown): string {
  return jsonDumps(spec, 2) + "\n";
}


/** The `Diagram` that spec `source` (JSON text, bytes or a decoded dict) describes; `SpecError` for a bad spec. */
export function loadDiagram(source: SpecInput): Diagram {
  return buildDiagram(loadSpec(source));
}

/** `loadSpec` on the bytes of the file at `path` (read through the installed `diagramIO`; `output.ts` installs one). */
export function loadSpecFile(path: string): NormSpec {
  if (diagramIO.readBytes === null) throw new Error("loadSpecFile: no file reader installed (import output.ts)");
  return loadSpec(diagramIO.readBytes(path));
}

/** Lay out a normalized spec and return `{findings, warnings}` (as `agent_api` dicts). */
export function lintDiagramSpec(
  spec: NormSpec,
  ignore: Iterable<string> = [],
): { findings: { kind: string; detail: string; ids: string[] }[]; warnings: string[] } {
  const skip = new Set(ignore);
  const caught: string[] = [];
  const restore = setLayoutWarningHandler((w) => {
    caught.push(w.message);
  });
  try {
    const diag = buildDiagram(spec);
    const findings = findingsJson(auditFindings(diag).filter((f) => !skip.has(f.kind)));
    return { findings, warnings: caught };
  } finally {
    restore();
  }
}
