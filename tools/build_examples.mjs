/**
 * Write the examples the package ships: `examples/**.ts` as plain JavaScript in `dist/examples/`,
 * importing the package by name. Each file stands alone (helpers such as `_symbols.ts` are inlined),
 * so it runs where it is installed and also when copied into a project or sent to `render_source`.
 *
 * Runs after `tsc` (needs `dist/`). It fails if an example uses a name the package does not export,
 * or if a public export is not the same object as the one the example imports from `src/`.
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const root = resolve(import.meta.dirname, "..");
const from = join(root, "examples");
const to = join(root, "dist", "examples");
const PKG = "ts-diagrams-as-code";
const KITS = new Set(["plot", "draft", "sequence", "gantt", "output"]);

/** The JavaScript of a TypeScript file. Erased types leave blanks of the same length; close those gaps. */
function toJs(path) {
  const source = readFileSync(path, "utf8");
  const js = stripTypeScriptTypes(source);
  if (js.length !== source.length) throw new Error(`${path}: type stripping moved the text`);
  return js.replace(/\s+/g, (gap, at) => {
    const erased = [...Array(gap.length).keys()].filter((i) => gap[i] !== source[at + i]);
    if (erased.length === 0) return gap;
    let kept = gap.slice(0, erased[0]) + gap.slice(erased.at(-1) + 1);
    if (kept.includes("\n")) kept = kept.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
    else if (/[,;)\]]/.test(js[at + gap.length] ?? "")) kept = "";
    else if (kept.length > 1) kept = " ";
    return kept;
  });
}

/** Imports (`[specifier, name, alias]`) and the other top-level statements of a script. */
function parse(path) {
  const js = toJs(path);
  const file = ts.createSourceFile(path, js, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
  const imports = [];
  const statements = [];
  for (const node of file.statements) {
    if (!ts.isImportDeclaration(node)) {
      statements.push({ node, text: js.slice(node.getFullStart(), node.end) });
      continue;
    }
    const named = node.importClause?.namedBindings;
    if (!named || !ts.isNamedImports(named) || node.importClause.name) throw new Error(`${path}: only named imports are supported`);
    for (const e of named.elements) imports.push([node.moduleSpecifier.text, (e.propertyName ?? e.name).text, e.name.text]);
  }
  const lead = /^\s*\/\*\*[\s\S]*?\*\/\n?/.exec(js)?.[0] ?? "";
  return { imports, statements, lead, tail: js.slice(file.statements.at(-1)?.end ?? 0) };
}

function identifiers(node, into = new Set()) {
  if (ts.isIdentifier(node)) into.add(node.text);
  ts.forEachChild(node, (c) => void identifiers(c, into));
  return into;
}

function declared(node) {
  if (ts.isVariableStatement(node)) return node.declarationList.declarations.flatMap((d) => [...identifiers(d.name)]);
  return node.name ? [node.name.text] : [];
}

/** The statements of a helper module that `names` need, in order, and the names they use. */
function pick(helper, names) {
  const need = new Set(names);
  const chosen = new Set();
  for (let grew = true; grew; ) {
    grew = false;
    for (const s of helper.statements) {
      if (chosen.has(s) || !declared(s.node).some((n) => need.has(n))) continue;
      chosen.add(s);
      identifiers(s.node, need);
      grew = true;
    }
  }
  return { statements: helper.statements.filter((s) => chosen.has(s)), used: need };
}

const modules = new Map();
const load = async (name) => {
  if (!modules.has(name)) modules.set(name, await import(pathToFileURL(join(root, "dist", name)).href));
  return modules.get(name);
};

async function build(path) {
  const main = parse(path);
  const used = new Set();
  for (const s of main.statements) identifiers(s.node, used);
  const wanted = main.imports.filter(([, , alias]) => used.has(alias));
  const helpers = [];
  const imports = [];
  for (const [spec, name, alias] of wanted) {
    if (!spec.startsWith("./_")) imports.push([spec, name, alias]);
    else if (name !== alias) throw new Error(`${path}: renamed helper import ${name}`);
    else {
      let h = helpers.find((x) => x.spec === spec);
      if (!h) helpers.push((h = { spec, names: [], file: join(dirname(path), spec.replace(/\.js$/, ".ts")) }));
      h.names.push(name);
    }
  }
  const inlined = [];
  for (const h of helpers) {
    const helper = parse(h.file);
    const { statements, used: names } = pick(helper, h.names);
    inlined.push(...statements.map((s) => s.text.trim().replace(/^((?:\/\*\*[\s\S]*?\*\/\s*)?)export /, "$1")));
    for (const i of helper.imports) if (names.has(i[2]) && !imports.some((j) => j[2] === i[2])) imports.push(i);
  }

  const bySpec = new Map();
  const viaText = [];
  for (const [spec, name, alias] of imports) {
    const text = name === alias ? name : `${name} as ${alias}`;
    let target = PKG;
    if (spec === "../_run.js") target = `${PKG}/output`;
    else {
      const m = /\/src\/(.+)\.js$/.exec(spec);
      if (!m) throw new Error(`${path}: unexpected import ${spec}`);
      if (KITS.has(m[1])) target = `${PKG}/${m[1]}`;
      const own = (await load(`${m[1]}.js`))[name];
      if (m[1].startsWith("text/")) {
        if ((await load("text/index.js"))[name] !== own || own === undefined) throw new Error(`${path}: text.${name} is not public`);
        viaText.push(name === alias ? name : `${name}: ${alias}`);
        continue;
      }
      const shared = await load(target === PKG ? "index.js" : `${m[1]}.js`);
      if (own === undefined || shared[name] !== own) throw new Error(`${path}: ${name} (${spec}) is not exported by ${target}`);
    }
    if (!bySpec.has(target)) bySpec.set(target, []);
    bySpec.get(target).push(text);
  }
  if (viaText.length) bySpec.set(PKG, [...(bySpec.get(PKG) ?? []), "text as textKit"]);
  const head = [...bySpec].sort(([a], [b]) => (a < b ? -1 : 1)).map(([spec, names]) => `import { ${names.join(", ")} } from "${spec}";`);
  if (viaText.length) head.push(`const { ${viaText.join(", ")} } = textKit;`);

  const body = main.statements.map((s) => s.text).join("").replace(main.lead, "").replace(/^\n+/, "");
  const helperText = inlined.length ? `${inlined.join("\n\n")}\n\n` : "";
  return `${main.lead}${head.join("\n")}\n\n${helperText}${body}${main.tail}`;
}

rmSync(to, { recursive: true, force: true });
let count = 0;
for (const rel of readdirSync(from, { recursive: true }).map(String).sort()) {
  const name = rel.split(sep).at(-1);
  if (!name.endsWith(".ts") || name.startsWith("_")) continue;
  const out = join(to, rel.replace(/\.ts$/, ".js"));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await build(join(from, rel)));
  count += 1;
}
console.log(`${count} examples written to ${relative(root, to)}`);
