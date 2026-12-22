/** The command-line interface (port of tests/test_cli.py and the CLI part of tests/test_agent_interfaces.py). */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";
import { listThemes } from "../../src/theme.js";
import { Server } from "../../src/mcp.js";
import { OVERLAP, TINY_FILE, cleanup, good, put, tmp } from "../mcp/fixtures.js";
import { run } from "./run.js";

afterAll(cleanup);

/* eslint-disable @typescript-eslint/no-explicit-any */
const BOOM = "export function diagram() {\n  throw new Error('boom');\n}\n";

describe("render", () => {
  it("renders one script to svg and bom by default", async () => {
    const t = tmp();
    const script = put(join(t, "src", "x.mjs"), good("demo"));
    const r = await run(["render", script, "--out", join(t, "out")]);
    expect(r.code).toBe(0);
    expect(readdirSync(join(t, "out")).sort()).toEqual(["demo.svg", "demo_README.md"]);
    expect(r.out).toContain("demo.svg");
  });

  it("flags override the script", async () => {
    const t = tmp();
    const script = put(join(t, "x.mjs"), good("demo"));
    const r = await run(["render", script, "--out", join(t, "out"), "--layout", "auto", "--theme", "nord", "--format", "svg"]);
    expect(r.code).toBe(0);
    expect(existsSync(join(t, "out", "demo.svg"))).toBe(true);
    expect(existsSync(join(t, "out", "demo_README.md"))).toBe(false);
  });

  it("mirrors subdirectories of a directory input and skips helper modules", async () => {
    const t = tmp();
    put(join(t, "gallery", "cloud", "one.mjs"), good("one"));
    put(join(t, "gallery", "helpers.mjs"), "export const X = 1;\n");
    const r = await run(["render", join(t, "gallery"), "--out", join(t, "out"), "--format", "svg"]);
    expect(r.code).toBe(0);
    expect(existsSync(join(t, "out", "cloud", "one.svg"))).toBe(true);
    expect(existsSync(join(t, "out", "helpers.svg"))).toBe(false);
  });

  it("returns 1 for a failing script and still renders the others", async () => {
    const t = tmp();
    const bad = put(join(t, "a_bad.mjs"), BOOM);
    const ok = put(join(t, "b_good.mjs"), good("demo"));
    const r = await run(["render", bad, ok, "--out", join(t, "out"), "--format", "svg"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain(`error: ${bad}: boom`);
    expect(r.err).not.toContain("    at ");
    expect(existsSync(join(t, "out", "demo.svg"))).toBe(true);
  });

  it("reports a broken script in a directory instead of skipping it", async () => {
    const t = tmp();
    put(join(t, "gallery", "good.mjs"), good("good"));
    const broken = put(join(t, "gallery", "broken.mjs"), "export function diagram(:\n  return 1;\n}\n");
    const r = await run(["render", join(t, "gallery"), "--out", join(t, "out"), "--format", "svg"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain(`error: ${broken}:`);
    expect(existsSync(join(t, "out", "good.svg"))).toBe(true);
  });

  it("--debug shows the stack", async () => {
    const t = tmp();
    const bad = put(join(t, "bad.mjs"), BOOM);
    const r = await run(["render", bad, "--out", t, "--debug"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("    at ");
  });

  it("a script with no diagram() function fails", async () => {
    const t = tmp();
    const s = put(join(t, "nothing.mjs"), "export const X = 1;\n");
    const r = await run(["render", s, "--out", t]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("defines no diagram() function");
  });

  it("two scripts that write the same output are refused", async () => {
    const t = tmp();
    const a = put(join(t, "a.mjs"), good("same"));
    const b = put(join(t, "b.mjs"), good("same"));
    const r = await run(["render", a, b, "--out", join(t, "o"), "--format", "svg"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("was already written by");
  });

  it("usage errors return 2", async () => {
    const t = tmp();
    expect((await run(["render"])).code).toBe(2);
    expect((await run(["render", "x.mjs", "--layout", "grid"])).code).toBe(2);
    expect((await run(["no-such-command"])).code).toBe(2);
    expect((await run(["render", "--bogus"])).code).toBe(2);
    const f = put(join(t, "not_a_dir.txt"), "content");
    const script = put(join(t, "demo.mjs"), good());
    const r = await run(["render", script, "--out", f]);
    expect(r.code).toBe(2);
    expect(r.err).toContain(`error: --out: ${f} is an existing file`);
  });

  it("writes beside the script without --out", async () => {
    const t = tmp();
    const script = put(join(t, "gallery", "cloud", "one.mjs"), good("one"));
    expect((await run(["render", join(t, "gallery")])).code).toBe(0);
    expect(existsSync(join(script, "..", "one.svg"))).toBe(true);
    expect(existsSync(join(script, "..", "one_README.md"))).toBe(true);
  });

  it("--interactive and --no-interactive", async () => {
    const t = tmp();
    const script = put(join(t, "x.mjs"), good("demo"));
    expect((await run(["render", script, "--out", join(t, "a"), "--format", "svg", "--interactive"])).code).toBe(0);
    const svg = readFileSync(join(t, "a", "demo.svg"), "utf8");
    expect(svg).toContain('class="diagram-interactive"');
    expect(svg).toContain("svg-pan-zoom-controls");
    expect(svg).toContain("<script");
    const over = put(join(t, "o.mjs"), good("override").replace("{ layout: 'auto' }", "{ layout: 'auto', interactive: true }"));
    expect((await run(["render", over, "--out", join(t, "b"), "--format", "svg", "--no-interactive"])).code).toBe(0);
    const plain = readFileSync(join(t, "b", "override.svg"), "utf8");
    expect(plain).not.toContain("svg-pan-zoom-controls");
    expect(plain).not.toContain("<script");
  });

  it("batch --interactive applies to every script", async () => {
    const t = tmp();
    put(join(t, "g", "cloud", "one.mjs"), good("one"));
    put(join(t, "g", "ai", "two.mjs"), good("two"));
    expect((await run(["render", join(t, "g"), "--out", join(t, "o"), "--format", "svg", "--interactive"])).code).toBe(0);
    expect(readFileSync(join(t, "o", "cloud", "one.svg"), "utf8")).toContain("svg-pan-zoom-controls");
    expect(readFileSync(join(t, "o", "ai", "two.svg"), "utf8")).toContain("svg-pan-zoom-controls");
  });

  it("help lists --interactive and --no-interactive", async () => {
    const r = await run(["render", "--help"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("--interactive");
    expect(r.out).toContain("--no-interactive");
  });

  it("--json prints one document with written and failed", async () => {
    const t = tmp();
    const s = put(join(t, "s.mjs"), TINY_FILE);
    let r = await run(["render", "--json", "--format", "svg", "--out", join(t, "o"), s]);
    let doc = JSON.parse(r.out);
    expect(r.code).toBe(0);
    expect(doc.failed).toEqual([]);
    expect(doc.written).toEqual([{ script: s, format: "svg", file: join(t, "o", "s.svg") }]);
    r = await run(["render", s, "--out", join(t, "o")]);
    expect(r.out.startsWith("wrote ")).toBe(true);
    const bad = put(join(t, "bad.mjs"), "export function diagram() {\n  throw new Error('v');\n}\n");
    r = await run(["render", "--json", "--out", join(t, "o2"), bad]);
    doc = JSON.parse(r.out);
    expect(r.code).toBe(1);
    expect(doc.written).toEqual([]);
    expect(typeof doc.failed[0].line).toBe("number"); // exact lines: see the subprocess test
    mkdirSync(join(t, "empty"));
    r = await run(["render", "--json", join(t, "empty")]);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).failed[0].code).toBe("no_scripts");
  });
});

describe("lint", () => {
  it("--json reports a clean script and findings plus failures", async () => {
    const t = tmp();
    const clean = put(join(t, "c.mjs"), good("c"));
    let r = await run(["lint", "--json", clean]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)).toEqual({ checked: 1, findings: [], failed: [] });
    const ov = put(join(t, "ov.mjs"), OVERLAP());
    const boom = put(join(t, "boom.mjs"), "export function diagram() {\n  const x = 1;\n  throw new Error('no');\n}\n");
    r = await run(["lint", "--json", ov, boom]);
    const doc = JSON.parse(r.out);
    expect(r.code).toBe(1);
    const f = doc.findings.find((x: any) => x.kind === "node_overlap");
    expect(f.file.endsWith("ov.mjs")).toBe(true);
    expect(f.ids).toEqual(["a", "b"]);
    expect(doc.failed[0].code).toBe("script_error");
    expect(typeof doc.failed[0].line).toBe("number");
    expect(r.err).toContain("boom.mjs");
  });

  it("text output, --quiet and --ignore", async () => {
    const t = tmp();
    const ov = put(join(t, "ov.mjs"), OVERLAP());
    let r = await run(["lint", ov]);
    expect(r.code).toBe(1);
    expect(r.out).toContain(`${ov}: `);
    expect(r.out).toMatch(/1 diagram checked, \d+ findings?/);
    r = await run(["lint", ov, "--ignore", "node_overlap,canvas_mostly_empty", "--quiet"]);
    expect(r.code).toBe(0);
    expect(r.out).toBe("");
    expect((await run(["lint", ov, "--ignore", "nonsense"])).code).toBe(2);
  });

  it("keeps script prints off stdout with --json", async () => {
    const t = tmp();
    const s = put(join(t, "p.mjs"), "process.stdout.write('chatter\\n');\n" + TINY_FILE);
    const r = await run(["lint", "--json", s]);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).checked).toBe(1);
    expect(r.err).toContain("chatter");
  });
});

describe("layout export, themes, icons", () => {
  it("exports a layout file", async () => {
    const t = tmp();
    const script = put(join(t, "x.mjs"), good("demo"));
    const r = await run(["layout", "export", script, "--layout", "auto"]);
    expect(r.code).toBe(0);
    const data = JSON.parse(readFileSync(join(t, "x.layout.json"), "utf8"));
    expect(Object.keys(data.positions).sort()).toHaveLength(2);
    expect((await run(["layout", "export", script, "-o", t])).code).toBe(2);
  });

  it("lists themes and icons, as text and as JSON", async () => {
    let r = await run(["themes"]);
    expect(r.out.split("\n").filter(Boolean)).toEqual([...listThemes()]);
    r = await run(["themes", "--json"]);
    expect(JSON.parse(r.out).themes).toEqual([...listThemes()]);
    r = await run(["icons", "--domain", "iiot"]);
    expect(r.out).toContain("sensor");
    expect(r.out).not.toContain("kubernetes");
    expect(r.out.split("\n")[0]).toContain("\t");
    const doc = JSON.parse((await run(["icons", "--json", "--domain", "iiot"])).out);
    expect(doc.icons.length).toBeGreaterThan(0);
    expect(doc.icons.every((i: any) => i.domain === "iiot")).toBe(true);
  });
});

describe("api, examples, source", () => {
  it("api", async () => {
    let r = await run(["api", "--json"]);
    const names = new Set(JSON.parse(r.out).entries.map((e: any) => e.name));
    expect(r.code).toBe(0);
    expect(names.has("Diagram")).toBe(true);
    const viaMcp = await new Server(tmp()).handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "describe_api", arguments: { name: "Diagram" } } });
    expect(JSON.parse((await run(["api", "--json", "Diagram"])).out)).toEqual((viaMcp as any).result.structuredContent);
    r = await run(["api", "Diagram"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("Diagram");
    r = await run(["api", "zzz_nothing"]);
    expect(r.code).toBe(1);
    expect(r.out).toBe("");
    expect(r.err).toContain("zzz_nothing");
    expect((await run(["api", "--json", "zzz_nothing"])).code).toBe(1);
  });

  it("examples and source", async () => {
    const t = tmp();
    const dir = join(t, "examples");
    const src = "/** Candlestick chart */\nexport function diagram() {}\n";
    put(join(dir, "finance", "01_candlestick.mjs"), src);
    put(join(dir, "finance", "02_bar.mjs"), "export function diagram() {}\n");
    put(join(dir, "cad", "gear.mjs"), "export function diagram() {}\n");
    let r = await run(["examples", "--json", "--dir", dir]);
    let doc = JSON.parse(r.out);
    expect(r.code).toBe(0);
    expect(doc.domains.some((d: any) => d.domain === "finance")).toBe(true);
    expect(doc.total).toBe(3);
    r = await run(["examples", "--domain", "finance", "--json", "--dir", dir]);
    doc = JSON.parse(r.out);
    expect(doc.examples).toHaveLength(2);
    expect(doc.examples[0].domain).toBe("finance");
    r = await run(["examples", "--domain", "finance", "--dir", dir]);
    expect(r.out.split("\n")[0]!.startsWith("finance/")).toBe(true);
    expect((await run(["examples", "--domain", "nope", "--dir", dir])).code).toBe(1);
    r = await run(["source", "finance/01_candlestick", "--dir", dir]);
    expect(r.code).toBe(0);
    expect(r.out).toBe(src);
    // The numeric prefix may be left off (as in Python); a bare prefix such as "01" is not a name.
    r = await run(["source", "finance/candlestick", "--dir", dir]);
    expect(r.out).toBe(src);
    r = await run(["source", "candlestick", "--dir", dir]);
    expect(r.out).toBe(src);
    expect((await run(["source", "finance/01", "--dir", dir])).code).toBe(1);
    expect((await run(["source", "finance/nope", "--dir", dir])).code).toBe(1);
    expect((await run(["source", "../../etc/passwd", "--dir", dir])).code).toBe(1);
    expect((await run(["source"])).code).toBe(2);
  });
});

describe("spec commands", () => {
  const GOOD = { version: 1, theme: "paper", nodes: [{ id: "a", label: "A" }, { id: "b" }], edges: [{ from: "a", to: "b", label: "x" }] };
  const BAD = { version: 1, nodes: [{ id: "a", kind: "hexagon" }], edges: [{ from: "a" }] };
  const OVERLAP_SPEC = { version: 1, layout: "manual", nodes: [{ id: "a", at: [40, 40] }, { id: "b", at: [60, 50] }] };
  const spec = (dir: string, name: string, data: unknown): string => put(join(dir, name), typeof data === "string" ? data : JSON.stringify(data));

  it("render-spec writes beside the file", async () => {
    const t = tmp();
    const s = spec(t, "good.json", GOOD);
    const r = await run(["render-spec", s]);
    expect(r.code).toBe(0);
    expect(r.err).toBe("");
    expect(existsSync(join(t, "good.svg"))).toBe(true);
    expect(r.out.split("\n").filter(Boolean)).toEqual([`wrote ${join(t, "good.svg")}`, `wrote ${join(t, "good_README.md")}`]);
  });

  it("render-spec from stdin with flags", async () => {
    const t = tmp();
    const r = await run(["render-spec", "-", "--out", t, "--name", "piped", "--format", "svg", "--theme", "nord", "--direction", "TB", "--json"], JSON.stringify(GOOD));
    const doc = JSON.parse(r.out);
    expect(r.code).toBe(0);
    expect(doc.failed).toEqual([]);
    expect(doc.written.map((w: any) => w.format)).toEqual(["svg"]);
    expect(existsSync(join(t, "piped.svg"))).toBe(true);
  });

  it("render-spec reports every issue, a syntax-error line, and continues past a bad spec", async () => {
    const t = tmp();
    let r = await run(["render-spec", spec(t, "bad.json", BAD), "--json"]);
    let doc = JSON.parse(r.out);
    expect(r.code).toBe(1);
    expect(doc.failed[0].code).toBe("invalid_spec");
    expect(doc.failed[0].issues.length).toBeGreaterThanOrEqual(2);
    r = await run(["render-spec", spec(t, "syn.json", '{"version": 1,\n "nodes": [}'), "--json"]);
    doc = JSON.parse(r.out);
    expect(doc.failed[0].code).toBe("invalid_spec");
    expect(doc.failed[0].line).toBeGreaterThanOrEqual(1);
    const d = join(t, "many");
    spec(d, "a_bad.json", BAD);
    spec(d, "b_good.json", GOOD);
    r = await run(["render-spec", d, "--out", join(t, "o"), "--json"]);
    doc = JSON.parse(r.out);
    expect(r.code).toBe(1);
    expect(doc.failed).toHaveLength(1);
    expect(existsSync(join(t, "o", "b_good.svg"))).toBe(true);
  });

  it("render-spec usage errors, missing file, empty dir", async () => {
    const t = tmp();
    const a = spec(t, "a.json", GOOD);
    const b = spec(t, "b.json", GOOD);
    expect((await run(["render-spec", a, b, "--name", "x"])).code).toBe(2);
    expect((await run(["render-spec", a, "--name", "../x"])).code).toBe(2);
    expect((await run(["render-spec", a, "--out", b])).code).toBe(2);
    let r = await run(["render-spec", join(t, "nope.json"), "--json"]);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).failed[0].code).toBe("not_found");
    mkdirSync(join(t, "empty"));
    r = await run(["render-spec", join(t, "empty"), "--json"]);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).failed[0].code).toBe("no_scripts");
  });

  it("lint-spec: clean and defective", async () => {
    const t = tmp();
    const good = spec(t, "good.json", GOOD);
    const bad = spec(t, "ov.json", OVERLAP_SPEC);
    let r = await run(["lint-spec", good]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("1 spec checked, 0 findings");
    r = await run(["lint-spec", bad, "--json"]);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).findings.some((f: any) => f.kind === "node_overlap")).toBe(true);
    expect((await run(["lint-spec", bad, "--ignore", "node_overlap", "--quiet"])).code).toBe(0);
  });

  it("validate-spec", async () => {
    const t = tmp();
    const good = spec(t, "good.json", GOOD);
    const bad = spec(t, "bad.json", BAD);
    let r = await run(["validate-spec", good]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("valid (2 nodes, 1 edges, 0 groups)");
    r = await run(["validate-spec", good, bad, "--json"]);
    const doc = JSON.parse(r.out);
    expect(r.code).toBe(1);
    expect(doc.specs).toHaveLength(1);
    expect(doc.failed).toHaveLength(1);
  });

  it("--json stdout is exactly one document even for an invalid spec", async () => {
    const t = tmp();
    const r = await run(["render-spec", spec(t, "bad.json", BAD), "--json"]);
    expect(() => JSON.parse(r.out)).not.toThrow();
  });
});

describe("real process", () => {
  const cli = join(import.meta.dirname, "..", "..", "src", "cli.ts");
  const sh = (args: string[]): { status: number | null; stdout: string; stderr: string } =>
    spawnSync(process.execPath, ["--import", "tsx", cli, ...args], { encoding: "utf8", cwd: join(import.meta.dirname, "..", "..") });

  it("stdout is only JSON, and script lines are exact", () => {
    const t = tmp();
    const ok = put(join(t, "p.mjs"), "process.stdout.write('chatter\\n');\n" + TINY_FILE);
    let p = sh(["lint", "--json", ok]);
    expect(p.status).toBe(0);
    expect(JSON.parse(p.stdout).checked).toBe(1);
    expect(p.stderr).toContain("chatter");
    const boom = put(join(t, "boom.mjs"), "export function diagram() {\n  const x = 1;\n  throw new Error('no');\n}\n");
    p = sh(["lint", "--json", boom]);
    expect(p.status).toBe(1);
    expect(JSON.parse(p.stdout).failed[0]).toMatchObject({ code: "script_error", line: 3 });
    p = sh(["render", "--json", "--out", join(t, "o"), put(join(t, "bad.mjs"), "export function diagram() {\n  throw new Error('v');\n}\n")]);
    expect(JSON.parse(p.stdout).failed[0].line).toBe(2);
  }, 60000);

  it("the entry point runs", () => {
    const p = sh(["themes"]);
    expect(p.status).toBe(0);
    expect(p.stdout).toContain("nord");
  }, 60000);
});

describe("mcp subcommand", () => {
  it("passes the limits through to serve", async () => {
    const { vi } = await import("vitest");
    vi.resetModules();
    const seen: any[] = [];
    vi.doMock("../../src/mcp.js", () => ({ serve: async (root: string, opts: unknown) => (seen.push([root, opts]), 0) }));
    const { main } = await import("../../src/cli.js");
    const code = await main(["mcp", "--timeout", "5", "--memory-mb", "512", "--root", "/some/where"], { out() {}, err() {}, readStdin: () => new Uint8Array() });
    vi.doUnmock("../../src/mcp.js");
    expect(code).toBe(0);
    expect(seen).toEqual([["/some/where", { timeout: 5, memoryMb: 512 }]]);
  });

  it("rejects a bad --memory-mb", async () => {
    expect((await run(["mcp", "--memory-mb", "lots"])).code).toBe(2);
  });
});
void writeFileSync;
