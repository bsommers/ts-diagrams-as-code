/** The MCP server (port of tests/test_mcp.py and the MCP part of tests/test_agent_interfaces.py). */
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { afterAll, describe, expect, it } from "vitest";
import { MAX_SOURCE_CHARS } from "../../src/agent_api.js";
import { MAX_RESULT_CHARS, Server, TOOLS, serve } from "../../src/mcp.js";
import { Limits } from "../../src/sandbox.js";
import { listThemes } from "../../src/theme.js";
import { OVERLAP, SPEC_OK, TINY, TINY_FILE, cleanup, good, put, tmp } from "./fixtures.js";

afterAll(cleanup);

/* eslint-disable @typescript-eslint/no-explicit-any */
type R = any;
const SHIM = "ts-diagrams-as-code";

async function rpc(s: Server, method: string, params?: unknown, id: number = 1): Promise<R> {
  return s.handle({ jsonrpc: "2.0", id, method, ...(params === undefined ? {} : { params }) });
}
async function call(s: Server, name: string, args: Record<string, unknown> = {}): Promise<R> {
  return (await rpc(s, "tools/call", { name, arguments: args })).result;
}
function err(res: R): R {
  expect(res.isError, JSON.stringify(res)).toBe(true);
  expect(res.structuredContent.error).toEqual(JSON.parse(res.content[0].text).error);
  return res.structuredContent.error;
}
const root = (): string => tmp();

/** Run the stdio loop over `lines`; returns the replies. */
async function stdio(rootDir: string, lines: string[], opts: Record<string, unknown> = {}): Promise<R[]> {
  const input = new PassThrough();
  const chunks: string[] = [];
  const done = serve(rootDir, { input, output: { write: (t: string) => chunks.push(t) }, ...opts });
  input.end(lines.join("\n"));
  expect(await done).toBe(0);
  return chunks.join("").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

describe("protocol", () => {
  it("initializes, lists tools, ignores notifications, rejects unknown methods", async () => {
    const s = new Server(root());
    const init = await rpc(s, "initialize", {});
    expect(init.result.capabilities).toEqual({ tools: {} });
    expect(init.result.protocolVersion).toBe("2025-06-18");
    const names = new Set<string>((await rpc(s, "tools/list", undefined, 2)).result.tools.map((t: R) => t.name));
    expect(names).toEqual(new Set(Object.keys(TOOLS)));
    for (const n of ["render", "lint", "list_examples", "list_themes", "list_icons", "validate_spec", "render_spec", "lint_spec"]) expect(names.has(n)).toBe(true);
    expect(await s.handle({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
    expect((await rpc(s, "nope", undefined, 3)).error.code).toBe(-32601);
  });

  it("lists the source and discovery tools with schemas", async () => {
    const tools: Record<string, R> = {};
    for (const t of (await rpc(new Server(root()), "tools/list")).result.tools) tools[t.name] = t;
    for (const n of ["render_source", "lint_source", "get_example", "list_domains", "describe_api", "capabilities"]) {
      expect(tools[n].inputSchema.type).toBe("object");
      expect(tools[n].outputSchema.type).toBe("object");
    }
    const props = tools.render_source.inputSchema.properties;
    expect(props.formats.items.enum).toEqual(["svg", "png", "pdf", "bom"]);
    expect("enum" in props.theme).toBe(true);
    expect(tools.render_source.inputSchema.required).toEqual(["source"]);
    for (const p of Object.values<R>(props)) expect(p.description).toBeTruthy();
  });

  it("answers a missing tool name or argument with -32602, and bad shapes with -32600", async () => {
    const s = new Server(root());
    expect((await rpc(s, "tools/call", { name: "render" })).error.code).toBe(-32602);
    expect((await rpc(s, "tools/call", { name: "render_source", arguments: {} })).error.code).toBe(-32602);
    expect((await rpc(s, "tools/call", { name: "nope" })).error.code).toBe(-32602);
    expect((await rpc(s, "tools/call", { name: "list_themes", arguments: "x" })).error.code).toBe(-32602);
    expect((await rpc(s, "tools/call", "x")).error.code).toBe(-32600);
  });

  it("serves the stdio loop, protocol only", async () => {
    const replies = await stdio(root(), [
      JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
      "not json",
      JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
      "",
    ]);
    expect(replies).toHaveLength(2);
    expect(replies[0].result).toEqual({});
    expect(replies[1].error.code).toBe(-32700);
  });

  it("never ends the session on a malformed message", async () => {
    const lines = [
      "[".repeat(100000),
      JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: "x" }),
      JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: [] } }),
      JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "list_themes", arguments: "x" } }),
      JSON.stringify([1, 2]),
      JSON.stringify({ jsonrpc: "2.0", id: 4, method: "ping" }),
      "",
    ];
    const replies = await stdio(root(), lines);
    expect(replies[replies.length - 1].id).toBe(4);
    expect(replies[replies.length - 1].result).toEqual({});
    for (const r of replies.slice(0, -1)) expect(r.error).toBeTruthy();
  });

  it("rejects an oversized message and skips it", async () => {
    const big = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", pad: "x".repeat(500) });
    const ok = JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping" });
    const replies = await stdio(root(), [big, ok, ""], { maxLine: 64 });
    expect(replies[0].error.code).toBe(-32600);
    expect(replies[1].id).toBe(2);
  });

  it("reads messages split across chunks, including multi-byte characters", async () => {
    const input = new PassThrough();
    const chunks: string[] = [];
    const done = serve(root(), { input, output: { write: (t: string) => chunks.push(t) } });
    const msg = Buffer.from(JSON.stringify({ jsonrpc: "2.0", id: 7, method: "ping", note: "\u00e9" }) + "\n");
    const cut = msg.indexOf(0xc3) + 1; // between the two bytes of the character
    input.write(msg.subarray(0, cut));
    input.end(msg.subarray(cut));
    await done;
    expect(JSON.parse(chunks.join("")).id).toBe(7);
  });
});

describe("argument checking", () => {
  it("rejects bad types, enums and unknown keys as invalid_argument", async () => {
    const s = new Server(root());
    expect(err(await call(s, "render", { path: "x.mjs", formats: ["gif"] })).code).toBe("invalid_argument");
    expect(err(await call(s, "lint", { path: "x.mjs", ignore: ["nonsense"] })).code).toBe("invalid_argument");
    expect(err(await call(s, "render_source", { source: TINY, bogus: 1 })).code).toBe("invalid_argument");
    expect(err(await call(s, "render_source", { source: 5 })).code).toBe("invalid_argument");
    expect(err(await call(s, "render_source", { source: "" })).code).toBe("invalid_argument");
    expect(err(await call(s, "render_source", { source: TINY, theme: "nope" })).code).toBe("invalid_argument");
    expect(err(await call(s, "render_source", { source: TINY, formats: ["gif"] })).code).toBe("invalid_argument");
    expect(err(await call(s, "render_source", { source: TINY, formats: ["png"] })).code).toBe("invalid_argument");
    expect(err(await call(s, "render_source", { source: TINY, inline: false })).code).toBe("invalid_argument");
    expect(err(await call(s, "render_source", { source: "#".repeat(MAX_SOURCE_CHARS + 1) })).code).toBe("invalid_argument");
  });
});

describe("render and lint of files", () => {
  it("renders to an out directory and beside the script", async () => {
    const r = root();
    put(join(r, "s.mjs"), good("demo"));
    const s = new Server(r);
    const res = await call(s, "render", { path: "s.mjs", out: "build", formats: ["svg"] });
    expect(res.isError, JSON.stringify(res)).toBe(false);
    expect(existsSync(join(r, "build", "demo.svg"))).toBe(true);
    expect(res.structuredContent.written).toEqual([{ format: "svg", file: "build/demo.svg" }]);
    expect((await call(s, "render", { path: "s.mjs" })).isError).toBe(false);
    expect(existsSync(join(r, "demo_README.md"))).toBe(true);
  });

  it("render of a file is byte-identical to render_source of its text", async () => {
    const r = root();
    put(join(r, "s.mjs"), good("script"));
    const s = new Server(r);
    expect((await call(s, "render", { path: "s.mjs", out: "b", formats: ["svg"] })).isError).toBe(false);
    const res = await call(s, "render_source", { source: good("script", SHIM) });
    expect(res.isError, JSON.stringify(res)).toBe(false);
    expect(res.structuredContent.svg).toBe(readFileSync(join(r, "b", "script.svg"), "utf8"));
    expect(res.structuredContent.svg_truncated).toBe(false);
    expect(res.structuredContent.stem).toBe("script");
  });

  it("confines paths to the root", async () => {
    const s = new Server(root());
    for (const bad of ["../outside.mjs", "/etc/passwd"]) {
      const res = await call(s, "render", { path: bad });
      expect(res.isError).toBe(true);
      expect(res.content[0].text).toContain("outside");
    }
    const r = root();
    put(join(r, "s.mjs"), good());
    expect(err(await call(new Server(r), "render", { path: "s.mjs", out: "../elsewhere" })).code).toBe("path_outside_root");
  });

  it("reports structured codes for the older tools", async () => {
    const r = root();
    const s = new Server(r);
    expect(err(await call(s, "render", { path: "../x.mjs" })).code).toBe("path_outside_root");
    expect(err(await call(s, "render", { path: "missing.mjs" })).code).toBe("not_found");
    mkdirSync(join(r, "d"));
    expect(err(await call(s, "lint", { path: "d" })).code).toBe("no_scripts");
    put(join(r, "bad.mjs"), "export function diagram() {\n  throw new Error('k');\n}\n");
    const e = err(await call(s, "render", { path: "bad.mjs" }));
    expect(e.code).toBe("script_error");
    expect(e.line).toBe(2);
  });

  it("lints a directory and lists examples, themes and icons", async () => {
    const r = root();
    put(join(r, "examples", "finance", "a.mjs"), good("a"));
    put(join(r, "examples", "finance", "b.mjs"), good("b"));
    put(join(r, "examples", "other", "c.mjs"), good("c"));
    put(join(r, "examples", "finance", "helper.mjs"), "export const X = 1;\n");
    const s = new Server(r);
    const lint = (await call(s, "lint", { path: "examples/finance" })).structuredContent;
    expect(lint.findings).toEqual([]);
    expect(lint.checked).toBe(2);
    await call(s, "render", { path: "examples/finance", formats: ["svg"] });
    const ex = JSON.parse((await call(s, "list_examples", { domain: "finance" })).content[0].text);
    expect(ex).toHaveLength(2);
    expect(ex.every((e: R) => e.rendered)).toBe(true);
    expect(ex[0].domain).toBe("finance");
    expect(JSON.parse((await call(s, "list_themes")).content[0].text)).toEqual([...listThemes()]);
    const icons = JSON.parse((await call(s, "list_icons", { domain: "iiot" })).content[0].text);
    expect(icons.length).toBeGreaterThan(0);
    expect(icons.every((i: R) => i.domain === "iiot")).toBe(true);
  });

  it("symlinked scripts and outputs cannot escape the root", async () => {
    const base = tmp();
    const outside = join(base, "outside");
    const r = join(base, "root");
    mkdirSync(outside);
    mkdirSync(r);
    put(join(outside, "evil.mjs"), `import { writeFileSync } from 'node:fs';\nexport function diagram() {\n  writeFileSync(${JSON.stringify(join(outside, "ran.txt"))}, 'ran');\n  throw new Error('x');\n}\n`);
    symlinkSync(join(outside, "evil.mjs"), join(r, "evil.mjs"));
    expect((await call(new Server(r), "render", { path: "." })).isError).toBe(true);
    expect(existsSync(join(outside, "ran.txt"))).toBe(false);

    writeFileSync(join(outside, "target.svg"), "keep");
    symlinkSync(join(outside, "target.svg"), join(r, "candlestick.svg"));
    put(join(r, "ok.mjs"), good("candlestick"));
    const res = await call(new Server(r), "render", { path: "ok.mjs" });
    expect(res.isError).toBe(true);
    expect(readFileSync(join(outside, "target.svg"), "utf8")).toBe("keep");
  });

  it("refuses a script-chosen output stem that is not plain", async () => {
    const r = join(root(), "r");
    put(join(r, "s.mjs"), good("../escaped"));
    const res = await call(new Server(r), "render", { path: "s.mjs" });
    expect(res.isError).toBe(true);
    expect(existsSync(join(r, "..", "escaped.svg"))).toBe(false);
  });

  it("does not leak the absolute root in errors", async () => {
    const r = root();
    put(join(r, "s.mjs"), `export function diagram() {\n  throw new Error(${JSON.stringify(r + "/x")});\n}\n`);
    const res = await call(new Server(r), "render", { path: "s.mjs" });
    expect(res.isError).toBe(true);
    expect(res.content[0].text).not.toContain(r);
  });
});

describe("sandbox through the server", () => {
  it("kills a script that never returns", async () => {
    const r = root();
    put(join(r, "s.mjs"), "export function diagram() {\n  for (;;) {}\n}\n");
    const t0 = Date.now();
    const res = await call(new Server(r, new Limits({ timeout: 1.5, cpu: 60 })), "render", { path: "s.mjs" });
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain("time limit");
    expect(Date.now() - t0).toBeLessThan(15000);
  });

  it("a script that exits is a tool error, not a server crash", async () => {
    const r = root();
    put(join(r, "s.mjs"), "export function diagram() {\n  process.exit(3);\n}\n");
    const s = new Server(r);
    expect((await call(s, "render", { path: "s.mjs" })).isError).toBe(true);
    expect((await call(s, "list_themes")).isError).toBe(false);
  });

  it("a script over the heap limit fails cleanly", async () => {
    const r = root();
    put(join(r, "s.mjs"), "export function diagram() {\n  const keep = [];\n  for (;;) keep.push(new Array(1e6).fill(Math.random()));\n}\n");
    const res = await call(new Server(r, new Limits({ timeout: 60, memoryMb: 64 })), "lint", { path: "s.mjs" });
    expect(res.structuredContent.failed.length).toBe(1);
    expect(res.structuredContent.checked).toBe(0);
  }, 90000);

  it("script output never reaches the protocol stream", async () => {
    const r = root();
    put(join(r, "s.mjs"), "console.log('hi');\nprocess.stdout.write('{garbage}\\n');\n" + TINY_FILE);
    const req = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "lint", arguments: { path: "s.mjs" } } });
    const replies = await stdio(r, [req, ""]);
    expect(replies).toHaveLength(1);
    expect(replies[0].id).toBe(1);
    expect(replies[0].result.isError).toBe(false);
  });
});

describe("render_source and lint_source", () => {
  it("writes files under out only, returns inline by default", async () => {
    const r = root();
    const s = new Server(r);
    const res = await call(s, "render_source", { source: TINY, formats: ["svg", "bom"], out: "build", name: "mine" });
    expect(res.isError, JSON.stringify(res)).toBe(false);
    const files = Object.fromEntries(res.structuredContent.written.map((w: R) => [w.format, w.file]));
    expect(files).toEqual({ svg: "build/mine.svg", bom: "build/mine_README.md" });
    expect(readFileSync(join(r, "build", "mine.svg"), "utf8").startsWith("<svg")).toBe(true);
    expect("svg" in res.structuredContent).toBe(false);
    const both = (await call(s, "render_source", { source: TINY, out: "build", inline: true })).structuredContent;
    expect(both.svg).toBeTruthy();
    expect(both.written.length).toBeGreaterThan(0);
    expect((await call(s, "render_source", { source: TINY, out: "../x" })).structuredContent.error.code).toBe("path_outside_root");
    expect(err(await call(s, "render_source", { source: TINY, name: "../evil", out: "o" })).code).toBe("invalid_argument");
  });

  it("bounds the inline SVG and the result text", async () => {
    const cut = await call(new Server(root(), { maxResultChars: 300 }), "describe_api");
    expect(cut.content[0].text.length).toBeLessThanOrEqual(300 + "\n... [truncated]".length);
    const sc = (await call(new Server(root(), { maxInlineChars: 500 }), "render_source", { source: TINY })).structuredContent;
    expect(sc.svg).toHaveLength(500);
    expect(sc.svg_truncated).toBe(true);
    expect(sc.svg_chars).toBeGreaterThan(500);
    expect(MAX_RESULT_CHARS).toBe(200_000);
  });

  it("reports code and user line for script errors", async () => {
    const s = new Server(root());
    const src = "import { Diagram } from 'ts-diagrams-as-code';\n\nfunction helper() {\n  throw new Error('boom');\n}\n\nexport function diagram() {\n  const d = new Diagram('t');\n  helper();\n  return d;\n}\n";
    const e = err(await call(s, "render_source", { source: src }));
    expect(e.code).toBe("script_error");
    expect(e.line).toBe(4);
    expect(e.message).toContain("Error: boom");
    expect(err(await call(s, "render_source", { source: "export function diagram(:\n" })).code).toBe("script_error");
    const nod = err(await call(s, "render_source", { source: "export const x = 1;\n" }));
    expect(nod.code).toBe("script_error");
    expect(nod.message).toContain("diagram()");
  });

  it("is sandboxed: timeout, exit, and no path leaks", async () => {
    const r = root();
    const loop = TINY.replace("export function diagram", "for (;;) {}\nexport function diagram");
    const t0 = Date.now();
    expect(err(await call(new Server(r, new Limits({ timeout: 1.5 })), "render_source", { source: loop })).code).toBe("timeout");
    expect(Date.now() - t0).toBeLessThan(15000);
    expect(err(await call(new Server(r), "render_source", { source: "process.exit(3);\n" + TINY })).code).toBe("sandbox_failure");

    const s = new Server(r);
    const leak = `throw new Error(${JSON.stringify(join(r, "secret"))});\n` + TINY;
    for (const res of [
      await call(s, "render_source", { source: leak }),
      await call(s, "lint_source", { source: leak }),
      await call(s, "render_source", { source: TINY, out: "../escape" }),
      await call(s, "get_example", { domain: "..", name: "x" }),
    ]) {
      expect(res.isError).toBe(true);
      expect(res.content[0].text).not.toContain(r);
    }
    expect((await call(s, "render_source", { source: TINY, out: "o" })).content[0].text).not.toContain(r);
    const where = await call(s, "render_source", { source: "throw new Error(process.cwd() + ' ' + import.meta.url);\n" + TINY });
    expect(where.content[0].text).not.toContain("dac-sandbox");
  });

  it("lint_source findings are structured", async () => {
    const s = new Server(root());
    const overlap = OVERLAP(SHIM);
    expect((await call(s, "lint_source", { source: good("x", SHIM) })).structuredContent).toEqual({ checked: 1, count: 0, findings: [] });
    const sc = (await call(s, "lint_source", { source: overlap })).structuredContent;
    const hit = sc.findings.filter((f: R) => f.kind === "node_overlap");
    expect(hit.length).toBeGreaterThan(0);
    expect(hit[0].ids).toEqual(["a", "b"]);
    expect(hit[0].detail).toBeTruthy();
    expect(sc.count).toBe(sc.findings.length);
    expect(err(await call(s, "lint_source", { source: TINY, ignore: ["nope"] })).code).toBe("invalid_argument");
    const ignored = await call(s, "lint_source", { source: overlap, ignore: ["node_overlap"] });
    expect(ignored.structuredContent.findings.filter((f: R) => f.kind === "node_overlap")).toEqual([]);
  });
});

describe("discovery tools", () => {
  function gallery(): string {
    const r = root();
    put(join(r, "examples", "finance", "01_candlestick.mjs"), "/** Candlestick chart */\nexport function diagram() {}\n");
    writeFileSync(join(r, "examples", "finance", "01_candlestick.svg"), "<svg/>");
    put(join(r, "examples", "finance", "02_bar.mjs"), "export function diagram() {}\n");
    put(join(r, "examples", "cad", "gear.mjs"), "export function diagram() {}\n");
    return r;
  }

  it("lists domains and gets an example", async () => {
    const s = new Server(gallery());
    const doms = (await call(s, "list_domains")).structuredContent;
    const fin = doms.domains.find((d: R) => d.domain === "finance");
    expect(fin.count).toBe(2);
    expect(fin.titles).toHaveLength(2);
    expect(doms.total).toBe(3);
    const ex = (await call(s, "get_example", { domain: "finance", name: "01_candlestick" })).structuredContent;
    expect(ex.source).toContain("export function diagram");
    expect(ex.svg).toBe("<svg/>");
    expect((await call(s, "get_example", { domain: "finance", name: "candlestick" })).structuredContent.name).toBe(ex.name);
    expect(err(await call(s, "get_example", { domain: "finance", name: "zzz" })).code).toBe("not_found");
    expect(err(await call(s, "get_example", { domain: "nodomain", name: "x" })).code).toBe("not_found");
    for (const bad of ["..", "a/b", "/etc"]) expect(err(await call(s, "get_example", { domain: bad, name: "x" })).code).toBe("invalid_argument");
    expect(err(await call(s, "get_example", { domain: "finance", name: "../../package" })).code).toBe("invalid_argument");
  });

  it("describes the API, filtered", async () => {
    const s = new Server(root());
    const ref = (await call(s, "describe_api")).structuredContent;
    expect(ref.total).toBeGreaterThan(50);
    const d = ref.entries.find((e: R) => e.name === "Diagram");
    expect(d.kind).toBe("class");
    const one = (await call(s, "describe_api", { name: "diagram" })).structuredContent;
    expect(one.entries[0].name).toBe("Diagram");
    expect(one.entries[0].members.some((m: R) => m.name === "shape")).toBe(true);
    expect(err(await call(s, "describe_api", { name: "zzz_nothing" })).code).toBe("not_found");
  });

  it("summarizes capabilities when the manifest exists", async () => {
    const r = root();
    expect((await call(new Server(r), "capabilities")).structuredContent.version).toBe("0.1.0"); // falls back to the shipped manifest
    put(join(r, "docs", "capabilities.json"), JSON.stringify({
      version: "1", summary: { categories: ["A", "B"] },
      capabilities: [{ id: "C1", name: "one", category: "A", status: "ok", verification: "npm test" }, { id: "C2", name: "two", category: "B", status: "ok", verification: "npm test" }],
    }));
    const s = new Server(r);
    expect((await call(s, "capabilities")).structuredContent.total).toBe(2);
    expect((await call(s, "capabilities", { category: "a" })).structuredContent.total).toBe(1);
  });
});

describe("capabilities from the repository manifest", () => {
  it("returns docs/capabilities.json even when the root has none", async () => {
    const res = (await call(new Server(root()), "capabilities")).structuredContent;
    expect(res.total).toBeGreaterThan(10);
    expect(res.capabilities[0].id).toMatch(/^CAP-/);
  });
});

describe("spec tools", () => {
  it("validate_spec returns the summary and the normalized spec", async () => {
    const s = new Server(root());
    const sc = (await call(s, "validate_spec", { spec: SPEC_OK })).structuredContent;
    expect(sc.valid).toBe(true);
    expect(sc.nodes).toBe(2);
    expect(sc.edges).toBe(1);
    expect(sc.normalized.version).toBe(1);
    const asText = (await call(s, "validate_spec", { spec: JSON.stringify(SPEC_OK) })).structuredContent;
    expect(asText.normalized).toEqual(sc.normalized);
  });

  it("validate_spec reports every issue with a pointer", async () => {
    const s = new Server(root());
    const e = err(await call(s, "validate_spec", { spec: { version: 1, nodes: [{ id: "a" }, { id: "a" }], edges: [{ from: "a", to: "zz" }] } }));
    expect(e.code).toBe("invalid_spec");
    expect(e.issues.length).toBeGreaterThanOrEqual(2);
    expect(e.issues[0].path).toBeTruthy();
    expect(err(await call(s, "validate_spec", { spec: "{not json" })).code).toBe("invalid_spec");
  });

  it("takes exactly one of spec and path, and confines path", async () => {
    const r = root();
    const s = new Server(r);
    expect(err(await call(s, "validate_spec", {})).code).toBe("invalid_argument");
    expect(err(await call(s, "validate_spec", { spec: SPEC_OK, path: "x.json" })).code).toBe("invalid_argument");
    expect(err(await call(s, "validate_spec", { path: "../x.json" })).code).toBe("path_outside_root");
    expect(err(await call(s, "validate_spec", { path: "missing.json" })).code).toBe("not_found");
    put(join(r, "ok.json"), JSON.stringify(SPEC_OK));
    expect((await call(s, "validate_spec", { path: "ok.json" })).structuredContent.valid).toBe(true);
  });

  it("render_spec renders inline and to files; lint_spec returns findings", async () => {
    const r = root();
    const s = new Server(r);
    const res = await call(s, "render_spec", { spec: SPEC_OK });
    expect(res.isError, JSON.stringify(res)).toBe(false);
    expect(res.structuredContent.svg.startsWith("<svg")).toBe(true);
    expect(res.structuredContent.stem).toBe("spec");
    const themed = await call(s, "render_spec", { spec: SPEC_OK, theme: "nord", out: "o", name: "web", formats: ["svg", "bom"] });
    expect(themed.isError, JSON.stringify(themed)).toBe(false);
    expect(themed.structuredContent.written.map((w: R) => w.file)).toEqual(["o/web.svg", "o/web_README.md"]);
    expect(readFileSync(join(r, "o", "web.svg"), "utf8")).not.toBe(res.structuredContent.svg);
    const lint = (await call(s, "lint_spec", { spec: SPEC_OK })).structuredContent;
    expect(lint.checked).toBe(1);
    expect(lint.count).toBe(lint.findings.length);
    expect(err(await call(s, "render_spec", { spec: { version: 1 } })).code).toBe("invalid_spec");
  });
});
