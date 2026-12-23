/** The agent-facing helpers shared by the CLI and the MCP server. */
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  ERROR_CODES, LookupError, MAX_API_CHARS, PlainNameError, apiReference, apiSources, capabilitiesSummary, domains, errorDict,
  exportsDiagram, findCapabilities, findExamplesDir, findingsJson, formatApi, isScriptName, jsonText, listExamples, plainName,
  readExample, resolveExample, scriptLine, scriptStem, scrub, signatureOf, toPlain, walkFiles,
} from "../../src/agent_api.js";
import { PyFloat } from "../../src/spec/pyvalue.js";
import { cleanup, put, tmp } from "../mcp/fixtures.js";

afterAll(cleanup);

describe("errors and names", () => {
  it("lists unique snake_case error codes", () => {
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
    for (const c of ERROR_CODES) expect(c).toMatch(/^[a-z]+(_[a-z]+)*$/);
    for (const c of ["invalid_argument", "invalid_spec", "path_outside_root", "not_found", "no_scripts", "script_error", "timeout", "resource_limit", "sandbox_failure", "output_error", "internal_error"]) {
      expect(ERROR_CODES).toContain(c);
    }
  });

  it("errorDict has code, message and an optional line, in that order", () => {
    expect(Object.keys(errorDict("not_found", "m"))).toEqual(["code", "message"]);
    expect(Object.keys(errorDict("script_error", "m", 4))).toEqual(["code", "message", "line"]);
    expect(errorDict("x", "m", null)).toEqual({ code: "x", message: "m" });
  });

  it("scrub replaces longest paths first", () => {
    expect(scrub("/a/b/c and /a/b", { "/a/b": "X", "/a/b/c": "Y" })).toBe("Y and X");
    expect(scrub("nothing", { "": "Z" })).toBe("nothing");
    expect(scrub("/r/x", new Map([["/r", "."]]))).toBe("./x");
  });

  it("plainName accepts stems and refuses path-like names", () => {
    expect(plainName("01_candlestick-chart.v2", "name")).toBe("01_candlestick-chart.v2");
    for (const bad of ["..", "a/b", "/etc", "", ".hidden", "a..b", "x\n\ny", 5, null]) {
      expect(() => plainName(bad, "name")).toThrow(PlainNameError);
    }
    expect(() => plainName("../x", "domain")).toThrow("domain '../x' is not a plain name");
  });

  it("scriptLine finds the innermost frame in the script", () => {
    const err = new Error("x");
    err.stack = "Error: x\n    at helper (file:///tmp/dac/s.mjs:4:9)\n    at diagram (/tmp/dac/s.mjs:9:3)\n    at run (/lib/x.js:1:1)";
    expect(scriptLine(err, "/tmp/dac/s.mjs")).toBe(4);
    expect(scriptLine(err, "/tmp/dac/other.mjs")).toBeNull();
    expect(scriptLine("no stack", "/tmp/dac/s.mjs")).toBeNull();
    const q = new Error("x");
    q.stack = "Error: x\n    at file:///tmp/dac/s.mjs?dac=3:7:1";
    expect(scriptLine(q, "/tmp/dac/s.mjs")).toBe(7);
  });

  it("findingsJson maps findings and warnings", () => {
    const out = findingsJson([{ kind: "node_overlap", detail: "d", ids: ["a", "b"] }], ["careful"]);
    expect(out).toEqual([
      { kind: "node_overlap", detail: "d", ids: ["a", "b"] },
      { kind: "layout_warning", detail: "careful", ids: [] },
    ]);
  });
});

describe("script names", () => {
  it("recognizes script files and stems", () => {
    for (const n of ["a.ts", "a.mts", "a.js", "a.mjs"]) expect(isScriptName(n)).toBe(true);
    for (const n of ["a.d.ts", "a.py", "a.json", "a"]) expect(isScriptName(n)).toBe(false);
    expect(scriptStem("01_x.mjs")).toBe("01_x");
    expect(scriptStem("plain")).toBe("plain");
  });

  it("exportsDiagram tells scripts from helpers", () => {
    expect(exportsDiagram("export function diagram() {}")).toBe(true);
    expect(exportsDiagram("export async function diagram() {}")).toBe(true);
    expect(exportsDiagram("export const diagram = () => 1;")).toBe(true);
    expect(exportsDiagram("function diagram() {}\nexport { diagram };")).toBe(true);
    expect(exportsDiagram("function diagram() {}")).toBe(false);
    expect(exportsDiagram("export const X = 1;")).toBe(false);
  });
});

describe("API reference", () => {
  it("covers the exported names and the signature of a class", async () => {
    const ref = await apiReference();
    expect(ref.total).toBe(ref.entries.length + (ref.total - ref.returned));
    const names = new Set(ref.entries.map((e) => e.name));
    for (const n of ["Diagram", "Shape", "Style"]) expect(names.has(n)).toBe(true);
    const d = ref.entries.find((e) => e.name === "Diagram")!;
    expect(d.kind).toBe("class");
    expect(d.signature!.startsWith("(")).toBe(true);
    expect(JSON.stringify(ref).length).toBeLessThanOrEqual(MAX_API_CHARS + 2000);
  });

  it("filters by exact name, kit module and substring, and lists members of a class", async () => {
    const one = await apiReference("diagram");
    expect(one.entries[0]!.name).toBe("Diagram");
    expect(one.entries[0]!.members!.some((m) => m.name === "shape")).toBe(true);
    const sub = await apiReference("styl");
    expect(sub.entries.length).toBeGreaterThan(0);
    expect(sub.entries.every((e) => e.name.toLowerCase().includes("styl"))).toBe(true);
    expect((await apiReference("zzz_nothing")).entries).toEqual([]);
  });

  it("is cut at maxChars", async () => {
    const small = await apiReference(null, 2000);
    expect(small.truncated).toBe(true);
    expect(small.returned).toBeLessThan(small.total);
    expect(formatApi(small)).toContain("more; pass a NAME to narrow");
  });

  it("documents kit modules and skips one that is absent", async () => {
    const saved = apiSources.load;
    apiSources.load = async () => [["ts-diagrams-as-code", { A: class A {} }], ["ts-diagrams-as-code/plot", { plotIt: function plotIt(a: number, b = 2) { return a + b; } }]];
    try {
      const kit = await apiReference("plot");
      expect(kit.entries.map((e) => e.name)).toEqual(["plotIt"]);
      expect(kit.entries[0]!.module).toBe("ts-diagrams-as-code/plot");
      expect(kit.entries[0]!.signature).toBe("(a, b = 2)");
    } finally {
      apiSources.load = saved;
    }
  });

  it("signatureOf reads functions, arrows and class constructors", () => {
    expect(signatureOf(function f(a: number, b: number) { return a + b; })).toBe("(a, b)");
    expect(signatureOf((x: number) => x)).toBe("(x)");
    expect(signatureOf(class { constructor(a: number, b = 1) { void a; void b; } })).toBe("(a, b = 1)");
    expect(signatureOf(class {})).toBe("()");
    expect(signatureOf(5)).toBeNull();
  });
});

describe("examples", () => {
  function gallery(): string {
    const t = tmp();
    const ex = join(t, "examples");
    put(join(ex, "finance", "01_candlestick.mjs"), "/**\n * Candlestick chart\n * more\n */\nexport function diagram() {}\n");
    writeFileSync(join(ex, "finance", "01_candlestick.svg"), "<svg/>");
    put(join(ex, "finance", "02_bar_chart.mjs"), "// A bar chart\nexport function diagram() {}\n");
    put(join(ex, "finance", "sub", "03_deep.mjs"), "export function diagram() {}\n");
    put(join(ex, "finance", "helper.mjs"), "export const X = 1;\n");
    put(join(ex, "cad", "gear.mjs"), "export function diagram() {}\n");
    put(join(ex, "top.mjs"), "export function diagram() {}\n");
    mkdirSync(join(ex, "node_modules", "pkg"), { recursive: true });
    put(join(ex, "node_modules", "pkg", "x.mjs"), "export function diagram() {}\n");
    return ex;
  }

  it("walkFiles sorts by path and skips node_modules", () => {
    const ex = gallery();
    const files = walkFiles(ex).map((p) => p.join("/"));
    expect(files[0]).toBe("cad/gear.mjs");
    expect(files.some((f) => f.includes("node_modules"))).toBe(false);
  });

  it("lists examples with titles, svg and domains", () => {
    const ex = gallery();
    const all = listExamples(ex);
    expect(all.map((e) => `${e.domain}/${e.name}`)).toEqual(["cad/gear", "finance/01_candlestick", "finance/02_bar_chart", "finance/sub/03_deep", "root/top"]);
    const c = all.find((e) => e.name === "01_candlestick")!;
    expect(c.title).toBe("Candlestick chart");
    expect(c.svg).toBe("finance/01_candlestick.svg");
    expect(all.find((e) => e.name === "02_bar_chart")!.title).toBe("A bar chart");
    expect(all.find((e) => e.name === "gear")!.title).toBe("Gear");
    expect(listExamples(ex, "cad")).toHaveLength(1);
    expect(domains(ex)).toEqual([
      { domain: "cad", count: 1, titles: ["Gear"] },
      { domain: "finance", count: 3, titles: expect.any(Array) },
      { domain: "root", count: 1, titles: ["Top"] },
    ]);
  });

  it("reads an example by name, short name or reference", () => {
    const ex = gallery();
    const full = readExample(ex, "finance", "01_candlestick");
    expect(full.source).toContain("Candlestick");
    expect(full.svg).toBe("<svg/>");
    expect(full.source_truncated).toBe(false);
    expect(readExample(ex, "finance", "candlestick").name).toBe("01_candlestick");
    expect(readExample(ex, "finance", "01_candlestick.mjs").name).toBe("01_candlestick");
    expect(readExample(ex, "finance", "sub/03_deep").script).toBe("finance/sub/03_deep.mjs");
    expect(readExample(ex, "finance", "01_candlestick", 5).source).toHaveLength(5);
    expect(readExample(ex, "finance", "01_candlestick", 5).source_truncated).toBe(true);
    expect(resolveExample(ex, "finance/bar_chart").name).toBe("02_bar_chart");
    expect(resolveExample(ex, "gear").domain).toBe("cad");
    expect(() => resolveExample(ex, "nope")).toThrow(LookupError);
    expect(() => readExample(ex, "finance", "zzz")).toThrow(LookupError);
    expect(() => readExample(ex, "nodomain", "x")).toThrow(LookupError);
    expect(() => readExample(ex, "..", "x")).toThrow(PlainNameError);
    expect(() => readExample(ex, "finance", "../../x")).toThrow(PlainNameError);
  });

  it("ignores symlinked example scripts", () => {
    const ex = gallery();
    const outside = put(join(tmp(), "evil.mjs"), "export function diagram() {}\n");
    symlinkSync(outside, join(ex, "cad", "link.mjs"));
    expect(listExamples(ex, "cad").map((e) => e.name)).toEqual(["gear"]);
  });

  it("finds the examples directory under a root, or none", () => {
    const t = tmp();
    mkdirSync(join(t, "examples"));
    expect(findExamplesDir(t)).toBe(join(t, "examples"));
  });
});

describe("shipped capabilities manifest and package paths", () => {
  const repo = resolve(import.meta.dirname, "..", "..");
  const manifest = join(repo, "docs", "capabilities.json");

  it("is found from the package root and is consistent with the code and tests", () => {
    expect(findCapabilities(tmp())).toBe(manifest); // no root manifest: the one beside the checkout
    const data = JSON.parse(readFileSync(manifest, "utf8")) as { summary: { total_capabilities: number; categories: string[] }; capabilities: { id: string; category: string; ts_module: string; verification: string }[] };
    expect(data.summary.total_capabilities).toBe(data.capabilities.length);
    expect(new Set(data.capabilities.map((c) => c.id)).size).toBe(data.capabilities.length);
    expect(data.summary.categories).toEqual([...new Set(data.capabilities.map((c) => c.category))]);
    for (const c of data.capabilities) {
      expect(existsSync(join(repo, c.ts_module + ".ts")) || existsSync(join(repo, c.ts_module)), c.ts_module).toBe(true);
      expect(existsSync(join(repo, c.verification.replace("npx vitest run ", ""))), c.verification).toBe(true);
    }
    expect((capabilitiesSummary(manifest) as { total: number }).total).toBe(data.capabilities.length);
  });

  it("ships the manifest and lists only module paths that package.json exports", async () => {
    const pkg = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")) as { files: string[]; exports: Record<string, unknown> };
    expect(pkg.files).toContain("docs/capabilities.json");
    const ref = await apiReference();
    for (const m of ref.modules) expect(pkg.exports, m).toHaveProperty(m === "ts-diagrams-as-code" ? "." : "./" + m.slice("ts-diagrams-as-code/".length));
    for (const m of ["plot", "draft"]) expect(ref.modules).toContain(`ts-diagrams-as-code/${m}`);
  });
});

describe("capabilities", () => {
  it("finds and summarizes the manifest", () => {
    const t = tmp();
    const path = put(join(t, "docs", "capabilities.json"), JSON.stringify({
      version: "2",
      summary: { categories: ["A", "B"] },
      capabilities: [
        { id: "X1", name: "one", category: "A", status: "ok", verification: "npm test" },
        { id: "X2", name: "two", category: "B" },
      ],
    }));
    expect(findCapabilities(t)).toBe(path);
    const all = capabilitiesSummary(path) as { total: number; version: string; categories: string[]; capabilities: { id: string; status: string }[] };
    expect(all.total).toBe(2);
    expect(all.version).toBe("2");
    expect(all.categories).toEqual(["A", "B"]);
    expect(all.capabilities[1]!.status).toBe("");
    expect((capabilitiesSummary(path, "b") as { total: number }).total).toBe(1);
  });
});

describe("JSON text", () => {
  it("writes Python-style JSON: indent, ASCII escapes, floats", () => {
    expect(jsonText({ a: 1, b: [1, 2], c: "\u00e9" })).toBe('{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ],\n  "c": "\\u00e9"\n}');
    expect(jsonText({ x: new PyFloat(2) })).toBe('{\n  "x": 2.0\n}');
    expect(jsonText("\u00e9", 2, false)).toBe('"\u00e9"');
    expect(jsonText({})).toBe("{}");
  });

  it("toPlain unwraps maps, floats and bigints", () => {
    expect(toPlain(new Map<string, unknown>([["a", new PyFloat(1.5)], ["b", [new Map([["c", 2n]])]]]))).toEqual({ a: 1.5, b: [{ c: 2 }] });
    const bytes = new Uint8Array([1]);
    expect(toPlain(bytes)).toBe(bytes);
  });
});

it("readExample does not follow a symlink out of the examples directory", () => {
  const dir = tmp();
  const secret = put(join(tmp(), "secret.txt"), "canary");
  put(join(dir, "dom", "01_x.js"), "export function diagram() {}\n");
  symlinkSync(secret, join(dir, "dom", "01_x.svg"));
  expect(() => readExample(dir, "dom", "x")).toThrow(LookupError);
});
