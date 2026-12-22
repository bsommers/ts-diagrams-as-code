// Builds the static site into site/dist: playground bundle, sample specs, API reference.
// Usage: node tools/site/build.mjs [--no-docs]
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dist = join(root, "site/dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, "samples"), { recursive: true });

// 1. bundle; fail if any node: module (or bare node builtin) is pulled in
const result = await build({
  entryPoints: [join(root, "site/src/playground.ts")],
  bundle: true, format: "esm", platform: "browser", target: "es2022", minify: true,
  outfile: join(dist, "playground.js"), metafile: true, logLevel: "warning", ignoreAnnotations: true, // package.json "sideEffects" must not prune the registering imports
});
const bad = Object.values(result.metafile.inputs).flatMap((i) => i.imports.filter((m) => m.path.startsWith("node:") || (m.external && !m.path.startsWith("."))).map((m) => m.path));
if (bad.length) { console.error("bundle pulls in node modules:", [...new Set(bad)]); process.exit(1); }
const js = readFileSync(join(dist, "playground.js"));
if (js.includes("node:")) { console.error('bundle text contains "node:"'); process.exit(1); }
console.log(`playground.js ${js.length} bytes (${gzipSync(js).length} gzip)`);

// 2. samples
const picks = ["specs/01_web_request_path", "specs/02_plant_to_cloud", "specs/03_release_gate"];
// Examples whose spec.json reproduces the corpus out.svg exactly (see tools/site/verify.mjs).
picks.push("examples/agentic_dev/02_routing_workflow", "examples/ai/11_auto_training_pipeline", "examples/cloud/11_auto_serverless_pipeline",
  "examples/cybersecurity/11_auto_soc_pipeline", "examples/database/11_auto_cache_aside_read_path", "examples/datacenter/11_auto_spine_leaf");
const index = [];
for (const p of picks) {
  const src = join(root, "conformance", p, "spec.json");
  const name = p.replace(/^(specs|examples)\//, "");
  writeFileSync(join(dist, "samples", name.replace(/\//g, "__") + ".json"), readFileSync(src));
  index.push({ name });
}
writeFileSync(join(dist, "samples/index.json"), JSON.stringify(index));
cpSync(join(root, "site/index.html"), join(dist, "index.html"));

// 3. API reference
if (!process.argv.includes("--no-docs")) {
  const r = spawnSync("npx", ["typedoc", "--options", join(root, "typedoc.json")], { cwd: root, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
console.log("site built:", dist);
