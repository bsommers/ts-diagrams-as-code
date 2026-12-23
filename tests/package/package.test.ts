/**
 * Packaging smoke test: pack the project, install the tarball into a fresh temp project and use it
 * the way a consumer would (library import, CLI bin, MCP server, sandboxed render). Slow, so it runs
 * only with DAC_PACKAGE_TEST=1 (`npm run test:package`). Needs a built `dist/` (`npm run build`;
 * `npm pack` runs the `prepack` build itself).
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ENABLED = process.env.DAC_PACKAGE_TEST === "1";
const REPO = resolve(import.meta.dirname, "..", "..");
const NAME = "ts-diagrams-as-code";
const SCRIPT =
  `import { Diagram } from ${JSON.stringify(NAME)};\n` +
  "export function diagram() {\n  const d = new Diagram('pkg smoke');\n  const a = d.shape('A');\n  const b = d.shape('B');\n  d.connect(a, b);\n  return d;\n}\n";

let work = "";
let proj = "";

/** The environment without `npm_*` settings that an outer `npm run` / `npx` leaks into child npm calls. */
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.toLowerCase().startsWith("npm_")));

function sh(cmd: string, args: string[], cwd: string): string {
  const r = spawnSync(cmd, args, { cwd, env: ENV, encoding: "utf8", maxBuffer: 64 << 20 });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed (${r.status}):\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

/** Talk to `diagrams-as-code-ts mcp` over stdio: send each message, collect the replies by id. */
function mcp(root: string, messages: object[]): Promise<Record<string, any>[]> {
  return new Promise((ok, fail) => {
    const bin = join(proj, "node_modules", ".bin", "diagrams-as-code-ts");
    const child = spawn(bin, ["mcp", "--root", root], { cwd: proj, env: ENV });
    let out = "";
    child.stdout.on("data", (b) => (out += b));
    const timer = setTimeout(() => {
      child.kill();
      fail(new Error("mcp server timed out"));
    }, 90_000);
    child.on("close", () => {
      clearTimeout(timer);
      ok(out.split("\n").filter(Boolean).map((l) => JSON.parse(l)));
    });
    child.stdin.end(messages.map((m) => JSON.stringify(m)).join("\n") + "\n");
  });
}

describe.skipIf(!ENABLED)("installed package", () => {
  beforeAll(() => {
    work = mkdtempSync(join(tmpdir(), "dac-pkg-"));
    const packed = sh("npm", ["pack", "--json", "--pack-destination", work], REPO);
    const info = JSON.parse(packed.slice(packed.indexOf("[")))[0];
    proj = join(work, "proj");
    sh("mkdir", ["-p", proj], work);
    writeFileSync(join(proj, "package.json"), JSON.stringify({ name: "consumer", version: "1.0.0", type: "module", private: true }));
    sh("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error", join(work, info.filename)], proj);
    writeFileSync(join(proj, "diagram.js"), SCRIPT);
  }, 300_000);

  afterAll(() => {
    if (work) rmSync(work, { recursive: true, force: true });
  });

  it("ships the expected files and no source", () => {
    const root = join(proj, "node_modules", NAME);
    for (const f of ["package.json", "LICENSE", "dist/index.js", "dist/index.d.ts", "dist/cli.js", "dist/sandbox.js", "dist/examples"]) {
      expect(existsSync(join(root, f)), f).toBe(true);
    }
    expect(existsSync(join(root, "src"))).toBe(false);
    expect(existsSync(join(root, "tests"))).toBe(false);
    expect(readFileSync(join(root, "dist", "cli.js"), "utf8").startsWith("#!/usr/bin/env node")).toBe(true);
  });

  it("imports the library and renders an SVG", () => {
    const code =
      `import { Diagram } from ${JSON.stringify(NAME)};\n` +
      "const d = new Diagram('lib'); d.connect(d.shape('A'), d.shape('B'));\n" +
      "process.stdout.write(d.renderSvg());\n";
    writeFileSync(join(proj, "lib.mjs"), code);
    const out = sh("node", ["lib.mjs"], proj);
    expect(out).toContain("<svg");
  });

  it("keeps layout registration when a consumer bundles the core (no sideEffects pruning)", () => {
    const esbuild = join(REPO, "node_modules", ".bin", "esbuild");
    if (!existsSync(esbuild)) return; // devDependency; skip if not installed
    writeFileSync(
      join(proj, "bundle-in.mjs"),
      `import { Diagram } from ${JSON.stringify(NAME)};\n` +
        "const d = new Diagram('b', { layout: 'auto' }); d.connect(d.shape('A'), d.shape('B'));\n" +
        "console.log(d.renderSvg().length > 100 ? 'OK' : 'EMPTY');\n",
    );
    sh(esbuild, ["bundle-in.mjs", "--bundle", "--platform=neutral", "--main-fields=module,main", "--conditions=import", "--format=esm", "--outfile=bundle-out.mjs", "--log-level=error"], proj);
    expect(sh("node", ["bundle-out.mjs"], proj).trim()).toBe("OK");
  });

  it("resolves the subpath exports", () => {
    const code = ["", "/output", "/sandbox", "/mcp", "/cli", "/plot", "/draft", "/sequence", "/gantt"].map((s) => `await import(${JSON.stringify(NAME + s)});`).join("\n");
    writeFileSync(join(proj, "subpaths.mjs"), code);
    sh("node", ["subpaths.mjs"], proj);
  });

  it("loads every subpath through require", () => {
    const code = ["", "/output", "/sandbox", "/mcp", "/cli", "/plot", "/draft", "/sequence", "/gantt", "/agent_api"].map((s) => `require(${JSON.stringify(NAME + s)});`).join("\n");
    writeFileSync(join(proj, "subpaths.cjs"), code);
    sh("node", ["subpaths.cjs"], proj);
  });

  it("imports Plot and Draft from their subpaths and ships the capabilities manifest", () => {
    const code =
      `import { Diagram } from ${JSON.stringify(NAME)};\n` +
      `import { Plot } from ${JSON.stringify(NAME + "/plot")};\n` +
      `import { Draft } from ${JSON.stringify(NAME + "/draft")};\n` +
      "if (typeof Plot !== 'function' || typeof Draft !== 'function') throw new Error('missing');\n" +
      "const d = new Diagram('kits'); d.shape('A'); process.stdout.write(d.renderSvg().includes('<svg') ? 'OK' : 'BAD');\n";
    writeFileSync(join(proj, "kits.mjs"), code);
    expect(sh("node", ["kits.mjs"], proj).trim()).toBe("OK");
    expect(existsSync(join(proj, "node_modules", NAME, "docs", "capabilities.json"))).toBe(true);
  });

  it("runs the CLI bin on a script", () => {
    const out = join(proj, "out-cli");
    const bin = join(proj, "node_modules", ".bin", "diagrams-as-code-ts");
    sh(bin, ["render", "diagram.js", "--out", out, "--format", "svg"], proj);
    const svg = readFileSync(join(out, "diagram.svg"), "utf8");
    expect(svg).toContain("<svg");
    expect(sh(bin, ["themes"], proj).length).toBeGreaterThan(0);
  });

  it("ships examples that render, from the installed package, exactly what the reference does", () => {
    const script = `
      import { readdirSync, readFileSync } from "node:fs";
      import { join } from "node:path";
      import { pathToFileURL } from "node:url";
      const dir = ${JSON.stringify(join(proj, "node_modules", NAME, "dist", "examples"))};
      const want = ${JSON.stringify(join(REPO, "conformance", "examples"))};
      let same = 0; const bad = [];
      for (const rel of readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".js"))) {
        const stem = rel.replace(/\\.js$/, "");
        try {
          const svg = (await import(pathToFileURL(join(dir, rel)).href)).diagram().renderSvg();
          if (readFileSync(join(want, stem, "out.svg"), "utf8") === svg) same += 1; else bad.push(stem + ": differs");
        } catch (e) { bad.push(stem + ": " + e.message); }
      }
      console.log(JSON.stringify({ same, bad }));`;
    writeFileSync(join(proj, "all-examples.mjs"), script);
    const r = JSON.parse(sh(process.execPath, ["all-examples.mjs"], proj).trim().split("\n").at(-1)!);
    expect(r.bad).toEqual([]);
    expect(r.same).toBe(373);
  });

  it("prints an example that works when it is copied into a project", () => {
    const bin = join(proj, "node_modules", ".bin", "diagrams-as-code-ts");
    for (const ref of ["cad/third_angle_projection", "electronics/mosfet_common_source"]) {
      const file = `copied-${ref.split("/")[0]}.js`;
      writeFileSync(join(proj, file), sh(bin, ["source", ref], proj));
      sh(bin, ["render", file, "--out", "out-copied", "--format", "svg"], proj);
      sh(process.execPath, [file, "out-direct"], proj);
      const name = file.replace(".js", ".svg");
      expect(readFileSync(join(proj, "out-direct", name), "utf8")).toBe(readFileSync(join(proj, "out-copied", name), "utf8"));
    }
  });

  it("stops quietly when the reader of its output goes away", () => {
    const bin = join(proj, "node_modules", ".bin", "diagrams-as-code-ts");
    const cmd = `"${bin}" source cad/third_angle_projection | true; echo "status \${PIPESTATUS[0]}"`;
    const r = spawnSync("bash", ["-c", `for i in 1 2 3 4 5; do ${cmd}; done`], { cwd: proj, env: ENV, encoding: "utf8" });
    expect(r.stderr).toBe("");
    expect(r.stdout).toContain("status 141");
  });

  it("serves MCP: initialize and render_source (sandboxed)", async () => {
    const replies = await mcp(proj, [
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } } },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "render_source", arguments: { source: SCRIPT } } },
    ]);
    const byId = new Map(replies.map((r) => [r.id, r]));
    expect(byId.get(1)!.result.serverInfo.name).toBe("diagrams-as-code-ts");
    const res = byId.get(2)!.result;
    expect(res.isError, JSON.stringify(res)).toBeFalsy();
    expect(JSON.stringify(res)).toContain("<svg");
  }, 120_000);

  it("contains a script that tries to read outside its scope (permission model)", async () => {
    const secret = join(work, "secret.txt");
    writeFileSync(secret, "TOPSECRET");
    const evil =
      `import { Diagram } from ${JSON.stringify(NAME)};\nimport { readFileSync } from 'node:fs';\n` +
      `export function diagram() {\n  const d = new Diagram(readFileSync(${JSON.stringify(secret)}, 'utf8'));\n  d.shape('A');\n  return d;\n}\n`;
    const replies = await mcp(proj, [
      { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "render_source", arguments: { source: evil } } },
    ]);
    const res = replies.find((r) => r.id === 2)!.result;
    // `--permission` exists from Node 22.13 (22.12 and 20.x only degrade, with a warning on stderr).
    const confined = process.allowedNodeEnvironmentFlags.has("--permission");
    if (confined) {
      expect(res.isError).toBe(true);
      expect(JSON.stringify(res)).not.toContain("TOPSECRET");
    }
  }, 120_000);

  it("runs a printed example, kits and helpers included, through render_source", async () => {
    const bin = join(proj, "node_modules", ".bin", "diagrams-as-code-ts");
    const refs = ["cad/third_angle_projection", "electronics/mosfet_common_source"];
    const replies = await mcp(proj, refs.map((ref, id) => ({
      jsonrpc: "2.0", id, method: "tools/call", params: { name: "render_source", arguments: { source: sh(bin, ["source", ref], proj) } },
    })));
    for (const r of replies) expect(r.result.structuredContent.svg, JSON.stringify(r).slice(0, 300)).toContain("<svg");
  });

  it.each(["SIGTERM", "SIGKILL"] as const)("leaves no script running after %s", async (signal) => {
    const tmp = join(work, `tmp-${signal}`);
    sh("mkdir", ["-p", tmp], work);
    const cli = join(proj, "node_modules", NAME, "dist", "cli.js");
    const child = spawn(process.execPath, [cli, "mcp", "--root", proj], { cwd: proj, env: { ...ENV, TMPDIR: tmp }, stdio: ["pipe", "ignore", "ignore"] });
    const gone = new Promise((ok) => child.once("exit", ok));
    const source = "import { appendFileSync } from 'node:fs';\nsetInterval(() => appendFileSync('beat', 'x'), 50);\nawait new Promise(() => {});\n";
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "lint_source", arguments: { source } } }) + "\n");
    const beats = (): number => {
      const dir = readdirSync(tmp).find((n) => n.startsWith("dac-sandbox-"));
      return dir && existsSync(join(tmp, dir, "beat")) ? statSync(join(tmp, dir, "beat")).size : 0;
    };
    await expect.poll(beats, { timeout: 15_000 }).toBeGreaterThan(2);
    child.kill(signal);
    await gone;
    if (signal === "SIGTERM") expect(readdirSync(tmp)).toEqual([]);
    await new Promise((ok) => setTimeout(ok, 1500));
    const before = beats();
    await new Promise((ok) => setTimeout(ok, 500));
    expect(beats()).toBe(before);
  }, 30_000);
});
