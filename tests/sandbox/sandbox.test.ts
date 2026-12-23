/** The child-process sandbox (the Python tests exercise it through the MCP server; these go direct). */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { Limits, SandboxError, confinement, run } from "../../src/sandbox.js";
import { externalReference } from "../../src/svg_refs.js";
import { MAX_OUTPUT_BYTES, MAX_STDERR } from "../../src/sandbox.js";
import { OVERLAP, SPEC_OK, TINY, TINY_FILE, cleanup, good, put, tmp } from "../mcp/fixtures.js";
import { loadSpec } from "../../src/spec/index.js";

afterAll(cleanup);

const text = (b: Uint8Array): string => new TextDecoder().decode(b);
async function fails(p: Promise<unknown>): Promise<SandboxError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(SandboxError);
    return e as SandboxError;
  }
  throw new Error("expected a SandboxError");
}

describe("Limits and SandboxError", () => {
  it("has the documented defaults", () => {
    const l = new Limits();
    expect([l.timeout, l.cpu, l.memoryMb]).toEqual([60, 60, 2048]);
    expect(new Limits({ timeout: 5, memoryMb: 64 })).toMatchObject({ timeout: 5, cpu: 60, memoryMb: 64 });
    expect(MAX_STDERR).toBeGreaterThan(0);
  });

  it("carries a code and a line", () => {
    const e = new SandboxError("m");
    expect([e.code, e.line, e.message]).toEqual(["script_error", null, "m"]);
    expect(new SandboxError("m", "timeout", 3)).toMatchObject({ code: "timeout", line: 3 });
  });
});

describe("render", () => {
  it("renders a script file and returns the bytes of each format", async () => {
    const s = put(join(tmp(), "s.mjs"), good("demo"));
    const r = await run({ op: "render", script: s, formats: ["svg", "bom"] });
    expect(r.stem).toBe("demo");
    expect(r.files.svg![0]).toBe("demo.svg");
    expect(r.files.bom![0]).toBe("demo_README.md");
    expect(text(r.files.svg![1]).startsWith("<svg")).toBe(true);
  });

  it("renders script text, with stem and theme overrides", async () => {
    const plain = await run({ op: "render", source: TINY, formats: ["svg"] });
    expect(plain.stem).toBe("script");
    const themed = await run({ op: "render", source: TINY, formats: ["svg"], theme: "nord", stem: "mine" });
    expect(themed.stem).toBe("mine");
    expect(themed.files.svg![0]).toBe("mine.svg");
    expect(text(themed.files.svg![1])).not.toBe(text(plain.files.svg![1]));
  });

  it("renders a validated spec without running user code", async () => {
    const r = await run({ op: "render", spec: loadSpec(SPEC_OK), formats: ["svg"] });
    expect(r.stem).toBe("spec");
    expect(text(r.files.svg![1])).toContain("<svg");
  });

  it("refuses a stem that is not plain", async () => {
    const e = await fails(run({ op: "render", source: TINY, formats: ["svg"], stem: "../x" }));
    expect(e.message).toContain("not a plain file stem");
  });

  it("runs jobs one after another in clean processes (module state does not carry over)", async () => {
    const src = "globalThis.__n = (globalThis.__n ?? 0) + 1;\nif (globalThis.__n > 1) throw new Error('state leaked');\n" + TINY;
    await run({ op: "render", source: src, formats: ["svg"] });
    await run({ op: "render", source: src, formats: ["svg"] });
  });
});

describe("lint", () => {
  it("returns findings and layout warnings", async () => {
    const r = await run({ op: "lint", source: OVERLAP("ts-diagrams-as-code"), ignore: [] });
    expect(r.findings!.some((f) => f.kind === "node_overlap" && f.ids.join() === "a,b")).toBe(true);
    expect(Array.isArray(r.warnings)).toBe(true);
    const ig = await run({ op: "lint", source: OVERLAP("ts-diagrams-as-code"), ignore: ["node_overlap", "canvas_mostly_empty"] });
    expect(ig.findings).toEqual([]);
  });

  it("lints a spec", async () => {
    const r = await run({ op: "lint", spec: loadSpec(SPEC_OK) });
    expect(Array.isArray(r.findings)).toBe(true);
  });
});

describe("failures", () => {
  it("reports a script error with its message and line", async () => {
    const e = await fails(run({ op: "lint", source: "export function diagram() {\n  throw new TypeError('bad');\n}\n" }));
    expect(e.code).toBe("script_error");
    expect(e.line).toBe(2);
    expect(e.message).toContain("TypeError: bad");
  });

  it("reports a script with no diagram()", async () => {
    const e = await fails(run({ op: "lint", source: "export const x = 1;\n" }));
    expect(e.message).toContain("defines no diagram() function");
  });

  it("reports a syntax error as a failure to complete or a script error", async () => {
    const e = await fails(run({ op: "lint", source: "export function diagram(:\n" }));
    expect(["script_error", "sandbox_failure"]).toContain(e.code);
  });

  it("stops a script at the wall-clock timeout, even a synchronous loop", async () => {
    const t0 = Date.now();
    const e = await fails(run({ op: "lint", source: "for (;;) {}\n" + TINY }, new Limits({ timeout: 1 })));
    expect(e.code).toBe("timeout");
    expect(e.message).toContain("1s time limit");
    expect(Date.now() - t0).toBeLessThan(15000);
  });

  it("reports a child that exits without a result", async () => {
    const e = await fails(run({ op: "lint", source: "process.exit(3);\n" + TINY }));
    expect(e.code).toBe("sandbox_failure");
  });

  it("stops a script that exhausts the heap", async () => {
    const src = "const keep = [];\nfor (;;) keep.push(new Array(1e6).fill(Math.random()));\n" + TINY;
    const e = await fails(run({ op: "lint", source: src }, new Limits({ timeout: 60, memoryMb: 64 })));
    expect(["resource_limit", "sandbox_failure"]).toContain(e.code);
  }, 90000);

  it("hides the scratch directory in messages", async () => {
    const e = await fails(run({ op: "lint", source: "throw new Error(process.cwd() + ' ' + import.meta.url);\n" + TINY }));
    expect(e.message).not.toContain("dac-sandbox");
    expect(e.message).toContain("<sandbox>");
  });
});

describe("isolation of the environment", () => {
  it("gives the child a scrubbed environment and no stdin", async () => {
    process.env.DAC_TEST_SECRET = "hunter2";
    try {
      const src = "if (process.env.DAC_TEST_SECRET !== undefined) throw new Error('secret visible');\n" + TINY;
      await run({ op: "lint", source: src });
    } finally {
      delete process.env.DAC_TEST_SECRET;
    }
  });

  it("discards what a script writes with console.log", async () => {
    const r = await run({ op: "lint", source: "console.log('hello');\nprocess.stdout.write('x\\n');\nconsole.error('to stderr');\n" + TINY });
    expect(r.findings).toBeDefined();
  });

  it("removes its scratch directory", async () => {
    // A private TMPDIR: other test files run the sandbox in parallel in the shared one.
    const { mkdtempSync, readdirSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const own = mkdtempSync(join(tmpdir(), "dac-tmpdir-"));
    const saved = process.env.TMPDIR;
    process.env.TMPDIR = own;
    try {
      expect(tmpdir()).toBe(own);
      await run({ op: "lint", source: TINY_FILE.replace(/^import.*\n/, 'import { Diagram } from "ts-diagrams-as-code";\n') });
      // tsx (source mode) keeps its transform cache in TMPDIR; that is not the sandbox's.
      expect(readdirSync(own).filter((n) => !n.startsWith("tsx-"))).toEqual([]);
    } finally {
      if (saved === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = saved;
    }
  });
});

describe("confinement", () => {
  // Each probe throws from inside the script when the action succeeds, so a passing run means it was denied.
  const denied = (action: string): string =>
    `let ok = false;\ntry { ${action}; ok = true; } catch (e) { if (e.code !== "ERR_ACCESS_DENIED") throw e; }\n` +
    `if (ok) throw new Error("not confined");\n` + TINY;
  const files = confinement().files;

  it("writing straight to file descriptor 1 never reaches the caller's stdout", async () => {
    const r = await run({ op: "lint", source: "import { writeSync } from 'node:fs';\nwriteSync(1, 'garbage\\n');\n" + TINY });
    expect(r.findings).toBeDefined();
  });

  it.runIf(files)("cannot read files outside the package, its own directory and the scratch directory", async () => {
    await run({ op: "lint", source: "import { readFileSync } from 'node:fs';\n" + denied("readFileSync('/etc/hostname')") });
  });

  it.runIf(files)("cannot write outside the scratch directory", async () => {
    const target = join(tmp(), "escaped.txt");
    await run({ op: "lint", source: `import { writeFileSync } from 'node:fs';\n` + denied(`writeFileSync(${JSON.stringify(target)}, 'x')`) });
    const { existsSync } = await import("node:fs");
    expect(existsSync(target)).toBe(false);
  });

  it.runIf(files)("cannot start child processes", async () => {
    await run({ op: "lint", source: "import { execSync } from 'node:child_process';\n" + denied("execSync('true')") });
  });

  it.runIf(confinement().network)("cannot open network connections", async () => {
    const src =
      "import { connect } from 'node:net';\n" +
      "await new Promise((resolve, reject) => { const s = connect(9, '127.0.0.1');\n" +
      "  s.on('error', (e) => e.code === 'ERR_ACCESS_DENIED' ? resolve() : reject(new Error('not confined: ' + e.code)));\n" +
      "  s.on('connect', () => reject(new Error('not confined'))); });\n" + TINY;
    await run({ op: "lint", source: src });
  });

  it.runIf(process.platform !== "win32")("stops a script at the CPU limit", async () => {
    const e = await fails(run({ op: "lint", source: "for (;;) {}\n" + TINY }, new Limits({ timeout: 30, cpu: 1 })));
    expect(e.code).toBe("resource_limit");
    expect(e.message).toContain("CPU");
  }, 40_000);
});

describe("hardening", () => {
  it("a script cannot signal other processes or start workers, however it asks", async () => {
    const src =
      "import * as p from 'node:process';\nimport { Worker } from 'node:worker_threads';\n" +
      "const { createRequire } = await import('node:module');\nconst req = createRequire(import.meta.url);\n" +
      "const found = [p.kill, p.default.kill, process.kill, process._kill, process._debugProcess, process.execve,\n" +
      "  req('node:process').kill, process.getBuiltinModule('process').kill, Worker, req('worker_threads').Worker].map((f) => typeof f);\n" +
      "if (found.some((t) => t !== 'undefined')) throw new Error('available: ' + found);\n" +
      "try { Object.defineProperty(process, 'kill', { value: 1 }); throw new Error('redefined'); } catch (e) { if (!(e instanceof TypeError)) throw e; }\n" + TINY;
    await run({ op: "lint", source: src });
  });

  it.runIf(process.platform !== "win32")("the calling process no longer opens its inspector on SIGUSR1", async () => {
    await run({ op: "lint", source: TINY });
    expect(process.listenerCount("SIGUSR1")).toBeGreaterThan(0);
  });

  it("script text can import every kit by its package path", async () => {
    const src = ["output", "plot", "draft", "sequence", "gantt"].map((m, i) => `import * as m${i} from "ts-diagrams-as-code/${m}";`).join("\n");
    await run({ op: "lint", source: `${src}\nif (!m1.Plot || !m2.Draft) throw new Error("missing");\n${TINY}` });
  });

  it.runIf(process.platform !== "win32")("stops a script that writes a file far over the size cap", async () => {
    const src = "import { ftruncateSync, openSync } from 'node:fs';\n" +
      `ftruncateSync(openSync(process.cwd() + "/big", "w"), ${2 * MAX_OUTPUT_BYTES + 1024 * 1024});\n` + TINY;
    const e = await fails(run({ op: "lint", source: src }));
    expect(["script_error", "sandbox_failure"]).toContain(e.code);
  });

  it("refuses to rasterize an SVG that loads external content", async () => {
    const src = TINY + "\nconst { writeFileSync } = await import('node:fs');\n" +
      "process.on('exit', () => writeFileSync(process.cwd() + '/out/script.svg', '<svg xmlns=\"http://www.w3.org/2000/svg\"><image href=\"file:///etc/hostname\"/></svg>'));\n";
    const e = await fails(run({ op: "render", source: src, formats: ["png"] }));
    expect(e.message).toContain("external content");
  });
});

describe("externalReference", () => {
  it("accepts everything the library renders", () => {
    const dir = new URL("../../conformance/examples", import.meta.url).pathname;
    const svgs = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith("out.svg"));
    expect(svgs.length).toBe(373);
    expect(svgs.map((f) => [f, externalReference(readFileSync(join(dir, f), "utf8"))]).filter(([, r]) => r !== null)).toEqual([]);
  });

  it.each([
    '<image href="http://127.0.0.1/x.png"/>', "<image xlink:href='file:///etc/passwd'/>", '<use href="other.svg#a"/>',
    '<image href="&#104;ttp://h/x"/>', '<image href="data:image/svg+xml;base64,AAAA"/>', '<rect style="fill:url(http://h/x)"/>',
    '<rect fill="url( \'http://h/x\' )"/>', '<rect style="fill:u\\72l(http://h/x)"/>', '<style>@import "http://h/x.css";</style>',
    "<style><![CDATA[@font-face{src:url(//h/f.woff)}]]></style>", '<g xml:base="http://h/"/>', '<xi:include href="#x"/>',
    '<a title=">" href="http://h"/>', '<rect style="fill:&#117;rl(http://h/x)"/>',
  ])("finds the reference in %s", (body) => {
    expect(externalReference(`<svg>${body}</svg>`)).not.toBeNull();
  });

  it("finds DOCTYPEs and stylesheets, and allows local references, data images and plain text", () => {
    expect(externalReference('<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg>&x;</svg>')).not.toBeNull();
    expect(externalReference('<?xml-stylesheet href="http://h/x.css"?><svg/>')).not.toBeNull();
    const ok = '<svg><use href="#a"/><rect fill="url(#g)" data-path="C:\\x"/><image href="data:image/png;base64,AA=="/><text>see url(http://h) and C:\\x</text>' +
      "<style>@font-face{src:url(data:font/woff2;base64,AA==)}</style></svg>";
    expect(externalReference(ok)).toBeNull();
  });
});
