/**
 * Example conformance: every corpus example (`conformance/examples/index.json`) whose TS port
 * `examples/<domain>/<stem>.ts` exists is imported, its `diagram()` built, and its outputs compared with
 * what Python produced: `model.json`, `out.svg`, `bom.json`, `README.md`, `lint.json`, `layout_warnings.json`.
 * Examples not yet ported count as "missing". A failing example may be listed in `known.json`
 * (`{"examples/<domain>/<stem>": "reason"}`); it then counts as "known" instead of failing the suite.
 * A summary per domain is printed at the end.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import type { Diagram } from "../../src/diagram.js";
import { setLayoutWarningHandler } from "../../src/layout/base.js";
import { compareText } from "./compare.js";
import { type Json, type Verdict, compareJson, outputs } from "./model.js";

const ROOT = new URL("../../conformance/examples/", import.meta.url).pathname;
const EXAMPLES = new URL("../../examples/", import.meta.url).pathname;
const KNOWN_FILE = new URL("./known.json", import.meta.url).pathname;
const ARTIFACTS = ["model.json", "out.svg", "bom.json", "README.md", "lint.json", "layout_warnings.json"] as const;

const index = JSON.parse(readFileSync(join(ROOT, "index.json"), "utf8")) as { domain: string; stem: string }[];
const known: Record<string, string> = existsSync(KNOWN_FILE) ? (JSON.parse(readFileSync(KNOWN_FILE, "utf8")) as Record<string, string>) : {};

type Status = "exact" | "near" | "fail" | "known" | "missing";
const tally = new Map<string, Record<Status, number>>();
const count = (domain: string, s: Status): void => {
  const t = tally.get(domain) ?? { exact: 0, near: 0, fail: 0, known: 0, missing: 0 };
  t[s]++;
  tally.set(domain, t);
};

function compare(artifact: string, actual: Json, expected: Json): Verdict {
  if (artifact === "out.svg") return compareText(actual as string, expected as string);
  if (artifact === "README.md") return actual === expected ? { status: "exact" } : { status: "fail", detail: "text differs" };
  return compareJson(actual, expected);
}

afterAll(() => {
  const total: Record<Status, number> = { exact: 0, near: 0, fail: 0, known: 0, missing: 0 };
  const rows = [...tally.entries()].sort().map(([d, t]) => {
    for (const k of Object.keys(total) as Status[]) total[k] += t[k];
    return `${d.padEnd(26)} exact ${String(t.exact).padStart(3)}  near ${String(t.near).padStart(3)}  fail ${String(t.fail).padStart(3)}  known ${String(t.known).padStart(3)}  missing ${String(t.missing).padStart(3)}`;
  });
  const sum = `${"TOTAL".padEnd(26)} exact ${total.exact}  near ${total.near}  fail ${total.fail}  known ${total.known}  missing ${total.missing}`;
  console.log(`\nExample conformance (${index.length} examples)\n${rows.join("\n")}\n${sum}`);
});

describe("example conformance", () => {
  for (const { domain, stem } of index) {
    const name = `examples/${domain}/${stem}`;
    const script = join(EXAMPLES, domain, `${stem}.ts`);
    if (!existsSync(script)) {
      count(domain, "missing");
      continue;
    }
    it(name, async () => {
      const failures: string[] = [];
      let near = false;
      try {
        const mod = (await import(pathToFileURL(script).href)) as { diagram?: () => Diagram };
        if (typeof mod.diagram !== "function") throw new Error("no exported diagram() function");
        // Warnings raised while building are outside the recorded ones (Python records only render + dump).
        const restore = setLayoutWarningHandler(() => undefined);
        let diag: Diagram;
        try {
          diag = mod.diagram();
        } finally {
          restore();
        }
        const got = outputs(diag, stem);
        for (const artifact of ARTIFACTS) {
          const raw = readFileSync(join(ROOT, domain, stem, artifact), "utf8");
          const expected = artifact.endsWith(".json") ? (JSON.parse(raw) as Json) : raw;
          const v = compare(artifact, got[artifact], expected);
          if (v.status === "fail") failures.push(`${artifact}: ${v.detail}`);
          else if (v.status === "near") near = true;
        }
      } catch (e) {
        failures.push(`${(e as Error)?.name}: ${(e as Error)?.message ?? e}`);
      }
      if (failures.length && known[name] !== undefined) {
        count(domain, "known");
        return;
      }
      count(domain, failures.length ? "fail" : near ? "near" : "exact");
      expect(failures).toEqual([]);
    });
  }
});
