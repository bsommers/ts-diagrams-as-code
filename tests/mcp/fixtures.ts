/** Shared fixtures for the surface tests: diagram scripts as text, and temp directories. */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export const LIB = pathToFileURL(join(import.meta.dirname, "..", "..", "src", "index.ts")).href;

/** A script that reaches the library by URL (what `source` text gets from the sandbox's package shim). */
export const withLib = (body: string, spec: string = LIB): string => `import { Diagram } from ${JSON.stringify(spec)};\n${body}`;

export const TINY = withLib(
  "export function diagram() {\n  const d = new Diagram('t');\n  d.shape('A', { id: 'a' });\n  return d;\n}\n",
  "ts-diagrams-as-code",
);
export const TINY_FILE = withLib("export function diagram() {\n  const d = new Diagram('t');\n  d.shape('A', { id: 'a' });\n  return d;\n}\n");

export function good(stem = "demo", spec: string = LIB): string {
  return withLib(
    `export const OUTPUT_STEM = ${JSON.stringify(stem)};\n` +
      "export function diagram() {\n  const d = new Diagram('Demo', { layout: 'auto' });\n  const a = d.shape('A');\n  const b = d.shape('B');\n  d.connect(a, b);\n  return d;\n}\n",
    spec,
  );
}

export const OVERLAP = (spec: string = LIB): string =>
  withLib(
    "export function diagram() {\n  const d = new Diagram('t', { theme: 'monochrome', width: 520, height: 260 });\n" +
      "  d.shape('A', { id: 'a' }).at(100, 100);\n  d.shape('B', { id: 'b' }).at(110, 110);\n  return d;\n}\n",
    spec,
  );

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const SPEC_OK: Record<string, any> = { version: 1, title: "Request path", nodes: [{ id: "web", label: "Web" }, { id: "db", kind: "database" }], edges: [{ from: "web", to: "db", label: "SQL" }] };

const dirs: string[] = [];
export function tmp(): string {
  const d = mkdtempSync(join(tmpdir(), "dac-test-"));
  dirs.push(d);
  return d;
}
export function cleanup(): void {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
}
export function put(path: string, text: string): string {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, "utf8");
  return path;
}
