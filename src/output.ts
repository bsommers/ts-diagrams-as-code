/**
 * Write a diagram's SVG, PNG, PDF and Bill of Materials to a directory.
 *
 * The only module of the diagram layer that touches the file system (`node:fs`).
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Diagram, setDefaultDiagramIO } from "./diagram.js";
import { ValueError } from "./errors.js";
import { pyStrRepr } from "./geometry.js";
import "./pdf_zlib.js";
import { svgToPng } from "./rasterize.js";

// The core reads layout and font files and writes PDF and PNG files through injectable I/O.
// Importing this module installs the Node versions (and, through pdf_zlib, node:zlib deflate)
// where the caller has not already installed its own.
setDefaultDiagramIO({
  readText: (path) => (existsSync(path) ? readFileSync(path, "utf8") : null),
  readBytes: (path) => new Uint8Array(readFileSync(path)),
  writeBytes: (path, data) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
  },
  rasterize: (svg, path) => {
    mkdirSync(dirname(path), { recursive: true });
    return svgToPng(svg, path);
  },
});

/** Every format `renderAll` can write, in the order they are written. */
export const FORMATS: readonly string[] = ["svg", "png", "pdf", "bom"];
/** What `renderAll` writes when no formats are named. */
export const DEFAULT_FORMATS: readonly string[] = ["svg", "png", "bom"];

function writeText(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, "utf8");
}

/** Render `diag` to SVG, write it to `path` (parent directories are created) and return the text. */
export function writeSvg(diag: Diagram, path: string): string {
  const svg = diag.renderSvg();
  writeText(path, svg);
  return svg;
}

/** Generate the README of `diag` (graphic link plus BOM tables), write it to `path` and return the text. */
export function writeReadme(diag: Diagram, imageFile: string, path = "README.md", includeConnections = true): string {
  const md = diag.generateReadme(imageFile, includeConnections);
  writeText(path, md);
  return md;
}

/**
 * Render `diag` as `<stem>.svg`, `<stem>.png` and a BOM README.
 *
 * Name `"pdf"` in `formats` to write `<stem>.pdf` as well.
 */
export function renderAll(
  diag: Diagram,
  outDir: string,
  stem: string,
  formats: Iterable<string> = DEFAULT_FORMATS,
  readmeName: string | null = null,
): Map<string, string> {
  const wanted = new Set(formats);
  const unknown = [...wanted].filter((f) => !FORMATS.includes(f)).sort();
  if (unknown.length > 0) {
    throw new ValueError(
      `unknown output format(s) [${unknown.map(pyStrRepr).join(", ")}]; choose from [${FORMATS.map(pyStrRepr).join(", ")}]`,
    );
  }
  mkdirSync(outDir, { recursive: true });
  const svgName = `${stem}.svg`;
  const written = new Map<string, string>();
  for (const fmt of FORMATS) {
    if (!wanted.has(fmt)) continue;
    let path: string;
    if (fmt === "svg") {
      path = join(outDir, svgName);
      writeSvg(diag, path);
    } else if (fmt === "png") {
      path = join(outDir, `${stem}.png`);
      diag.renderPng(path);
    } else if (fmt === "pdf") {
      path = join(outDir, `${stem}.pdf`);
      diag.renderPdf(path);
    } else {
      path = join(outDir, readmeName || `${stem}_README.md`);
      writeReadme(diag, svgName, path);
    }
    written.set(fmt, path);
  }
  return written;
}

/**
 * Python's `if __name__ == "__main__":` for a diagram script. When the script is the program being
 * run (`node script.js [outDir]`), write its outputs to `outDir` (default: beside the script);
 * when it is imported, do nothing.
 */
export function runIfMain(moduleUrl: string, diagram: () => Diagram, formats: readonly string[] = ["svg", "bom"]): void {
  const file = fileURLToPath(moduleUrl);
  let main = process.argv[1];
  if (main === undefined) return;
  try {
    main = realpathSync(main);
  } catch {
    // Unreadable or gone: compare the path as given.
  }
  if (main !== file) return;
  renderAll(diagram(), process.argv[2] ?? dirname(file), basename(file, extname(file)), formats);
}
