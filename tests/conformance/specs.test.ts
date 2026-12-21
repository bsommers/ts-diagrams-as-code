/**
 * Spec conformance: every spec case of the corpus (`conformance/specs/*` and the examples that have a
 * `spec.json`) is loaded with `loadDiagram`, solved, and compared with what Python produced:
 * `model.json`, `out.svg`, `bom.json`, `README.md`, `lint.json` and `layout_warnings.json`.
 * A summary of exact / near / fail per artifact is printed at the end.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { setLayoutWarningHandler } from "../../src/layout/base.js";
import { loadDiagram } from "../../src/spec/index.js";
import { compareText } from "./compare.js";
import { type Json, type Verdict, compareJson, outputs } from "./model.js";

const ROOT = new URL("../../conformance/", import.meta.url).pathname;
const ARTIFACTS = ["model.json", "out.svg", "bom.json", "README.md", "lint.json", "layout_warnings.json"] as const;

interface Case {
  name: string;
  dir: string;
  stem: string;
}

function cases(): Case[] {
  const out: Case[] = [];
  for (const name of readdirSync(join(ROOT, "specs")).sort()) {
    const dir = join(ROOT, "specs", name);
    if (existsSync(join(dir, "spec.json"))) out.push({ name: `specs/${name}`, dir, stem: name });
  }
  for (const domain of readdirSync(join(ROOT, "examples")).sort()) {
    const dd = join(ROOT, "examples", domain);
    if (!statSync(dd).isDirectory()) continue;
    for (const stem of readdirSync(dd).sort()) {
      const dir = join(dd, stem);
      if (existsSync(join(dir, "spec.json"))) out.push({ name: `examples/${domain}/${stem}`, dir, stem });
    }
  }
  return out;
}

/**
 * Cases whose recorded artifacts do not come from the spec: an example's `spec.json` cannot say rank_gap, node_gap or
 * styles (so Python's own `load_diagram(spec.json)` differs from the example's `out.svg`), and for some manual-layout
 * examples `to_spec` writes a spec its own validator rejects. `units_export.py` records what Python makes of each such
 * spec (`rebuild`); these cases are checked against that and counted as "known", never as exact.
 */
const REBUILD: Record<string, { error?: string; files?: Record<string, Json> }> = (
  JSON.parse(readFileSync(join(ROOT, "units", "export.json"), "utf8")) as { rebuild: Record<string, { error?: string; files?: Record<string, Json> }> }
).rebuild;

const tally: Record<string, { exact: number; near: number; fail: number; known: number }> = Object.fromEntries(
  ARTIFACTS.map((a) => [a, { exact: 0, near: 0, fail: 0, known: 0 }]),
);
const nearList: string[] = [];

function compare(artifact: string, actual: Json, expected: Json): Verdict {
  if (artifact === "out.svg") return compareText(actual as string, expected as string);
  if (artifact === "README.md") return actual === expected ? { status: "exact" } : { status: "fail", detail: "text differs" };
  return compareJson(actual, expected);
}

afterAll(() => {
  const rows = ARTIFACTS.map((a) => {
    const t = tally[a]!;
    return `${a.padEnd(22)} exact ${String(t.exact).padStart(3)}  near ${String(t.near).padStart(3)}  fail ${String(t.fail).padStart(3)}  known ${String(t.known).padStart(3)}`;
  });
  console.log(`\nSpec conformance (${cases().length} cases)\n${rows.join("\n")}${nearList.length ? `\nnear: ${nearList.join("; ")}` : ""}`);
});

describe("spec conformance", () => {
  for (const c of cases()) {
    it(c.name, () => {
      const spec = readFileSync(join(c.dir, "spec.json"), "utf8");
      let got: Record<string, Json> | null = null;
      let error: unknown = null;
      // Layout warnings raised while loading are outside the recorded ones (Python records only render + dump).
      const restore = setLayoutWarningHandler(() => undefined);
      try {
        const diag = loadDiagram(spec);
        restore();
        got = outputs(diag, c.stem);
      } catch (e) {
        error = e;
      } finally {
        restore();
      }
      const failures: string[] = [];
      const rebuild = REBUILD[c.name];
      for (const artifact of ARTIFACTS) {
        const t = tally[artifact]!;
        if (rebuild !== undefined) {
          // Reference: what Python itself builds from this spec.
          if (rebuild.error !== undefined) {
            const got = error === null ? "no error" : `${(error as Error).name}: ${(error as Error).message}`;
            if (got === rebuild.error) t.known++;
            else {
              t.fail++;
              failures.push(`${artifact}: expected ${rebuild.error}, got ${got}`);
            }
          } else if (got === null) {
            t.fail++;
            failures.push(`${artifact}: ${(error as Error)?.message ?? error}`);
          } else {
            const v = compare(artifact, got[artifact], rebuild.files![artifact]);
            if (v.status === "fail") {
              t.fail++;
              failures.push(`${artifact} (vs Python rebuild): ${v.detail}`);
            } else t.known++;
          }
          continue;
        }
        if (got === null) {
          t.fail++;
          failures.push(`${artifact}: ${(error as Error)?.message ?? error}`);
          continue;
        }
        const raw = readFileSync(join(c.dir, artifact), "utf8");
        const expected = artifact.endsWith(".json") ? (JSON.parse(raw) as Json) : raw;
        const v = compare(artifact, got[artifact], expected);
        if (v.status === "fail") {
          t.fail++;
          failures.push(`${artifact}: ${v.detail}`);
        } else {
          t[v.status]++;
          if (v.status === "near") nearList.push(`${c.name}/${artifact}`);
        }
      }
      expect(failures).toEqual([]);
    });
  }
});
