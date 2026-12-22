/**
 * Shared entry point of the example scripts: Python's `if __name__ == "__main__": build_diagram(...)`.
 * Running `npx tsx examples/<domain>/<stem>.ts [outDir]` writes `<stem>.svg`, `.png` when a rasterizer
 * is available, and the BOM README; importing the module does nothing.
 */
import { basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Diagram } from "../src/diagram.js";
import { renderAll } from "../src/output.js";

export function runIfMain(moduleUrl: string, diagram: () => Diagram, formats: readonly string[] = ["svg", "bom"]): void {
  const file = fileURLToPath(moduleUrl);
  if (process.argv[1] === undefined || fileURLToPath(new URL(`file://${process.argv[1]}`)) !== file) return;
  const outDir = process.argv[2] ?? dirname(file);
  renderAll(diagram(), outDir, basename(file, ".ts"), formats);
}
