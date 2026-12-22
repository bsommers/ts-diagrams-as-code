// Renders conformance samples in headless Chrome (using the browser bundle of the core) and
// compares each SVG with the corpus out.svg. Usage: node tools/site/verify.mjs [case ...]
// Cases are paths under conformance/ (default: every case that has a spec.json).
import { build } from "esbuild";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const found = (sub) => readdirSync(join(root, "conformance", sub)).sort().filter((n) => existsSync(join(root, "conformance", sub, n, "spec.json"))).map((n) => `${sub}/${n}`);
const cases = process.argv.slice(2).length ? process.argv.slice(2) : [
  ...found("specs"),
  ...readdirSync(join(root, "conformance/examples")).sort().filter((d) => existsSync(join(root, "conformance/examples", d)) && statSync(join(root, "conformance/examples", d)).isDirectory()).flatMap((d) => found(`examples/${d}`)),
];
const tmp = mkdtempSync(join(tmpdir(), "dac-verify-"));
await build({
  stdin: {
    contents: `import { spec } from ${JSON.stringify(join(root, "src/index.ts"))};
const out = document.getElementById("out");
const rows = [];
for (const c of ${JSON.stringify(cases)}) {
  try {
    const s = await (await fetch("/c/" + c + "/spec.json")).text();
    const want = await (await fetch("/c/" + c + "/out.svg")).text();
    const got = spec.loadDiagram(s).renderSvg();
    rows.push({ c, same: got === want, got: got.length, want: want.length });
  } catch (e) { rows.push({ c, error: String(e) }); }
}
out.textContent = JSON.stringify(rows);`,
    resolveDir: root, loader: "ts",
  },
  bundle: true, format: "esm", platform: "browser", outfile: join(tmp, "h.js"), ignoreAnnotations: true, logLevel: "error",
});
const srv = createServer((req, res) => {
  const u = decodeURIComponent(req.url);
  try {
    if (u === "/") { res.setHeader("content-type", "text/html"); res.end('<!doctype html><pre id="out">pending</pre><script type="module" src="/h.js"></script>'); }
    else if (u === "/h.js") { res.setHeader("content-type", "text/javascript"); res.end(readFileSync(join(tmp, "h.js"))); }
    else if (u.startsWith("/c/") && !u.includes("..")) res.end(readFileSync(join(root, "conformance", u.slice(3))));
    else { res.statusCode = 404; res.end(); }
  } catch { res.statusCode = 404; res.end(); }
}).listen(0, "127.0.0.1");
await new Promise((r) => srv.once("listening", r));
const port = srv.address().port;
const chrome = process.env.CHROME ?? "google-chrome";
const r = await new Promise((res) => execFile(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=20000", "--dump-dom", `http://127.0.0.1:${port}/`], { encoding: "utf8", timeout: 120000, maxBuffer: 1 << 28 }, (e, stdout, stderr) => res({ stdout, stderr })));
srv.close();
const m = /<pre id="out">([\s\S]*?)<\/pre>/.exec(r.stdout ?? "");
if (!m) { console.error("no result from browser", r.stderr?.slice(0, 500)); process.exit(1); }
const text = m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
let rows;
try { rows = JSON.parse(text); } catch { console.error("browser output:", text.slice(0, 500)); process.exit(1); }
for (const x of rows) console.log(x.error ? `ERROR ${x.c}: ${x.error}` : `${x.same ? "IDENTICAL" : "DIFFERENT"} ${x.c} (${x.got} vs ${x.want} bytes)`);
process.exit(rows.every((x) => x.same) ? 0 : 1);
