/**
 * PNG rasterization backends, tried in order until one is available.
 *
 * `@resvg/resvg-js` is an optional peer dependency, loaded on first use; the system
 * converters (`inkscape`, ImageMagick) are tried after it. When none is available
 * `svgToPng` throws an error that says what to install. The Python reference also
 * tries `cairosvg`; that is a Python package and has no counterpart here.
 *
 * I/O module: it uses `node:fs`, `node:module` and `node:child_process`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";

/** Turn `svg` into PNG bytes, writing them to `path` when it is set; null when this backend is not available. */
export type Backend = (svg: string, path: string | null) => Uint8Array | null;

const RESVG = "@resvg/resvg-js";

interface ResvgModule {
  Resvg: new (svg: string) => { render(): { asPng(): Uint8Array } };
}

function write(path: string | null, png: Uint8Array): Uint8Array {
  if (path !== null) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, png);
  }
  return png;
}

function loadResvg(): ResvgModule | null {
  try {
    return createRequire(import.meta.url)(RESVG) as ResvgModule;
  } catch (exc) {
    if ((exc as NodeJS.ErrnoException).code === "MODULE_NOT_FOUND") return null;
    throw exc;
  }
}

function resvg(svg: string, path: string | null): Uint8Array | null {
  const mod = loadResvg();
  if (mod === null) return null;
  return write(path, new Uint8Array(new mod.Resvg(svg).render().asPng()));
}

function which(name: string): string | null {
  const probe = spawnSync(process.platform === "win32" ? "where" : "which", [name], { encoding: "utf8" });
  return probe.status === 0 ? (probe.stdout.split(/\r?\n/)[0] || null) : null;
}

function runConverter(argvFor: (src: string, out: string) => string[], svg: string, path: string | null): Uint8Array | null {
  const stem = path ?? `${process.cwd()}/.rasterize-${process.pid}.png`;
  const tempSvg = stem.replace(/(\.[^./\\]*)?$/, ".temp.svg");
  try {
    // Remove any earlier output so a converter that exits 0 without writing
    // cannot hand back a stale image.
    rmSync(stem, { force: true });
    mkdirSync(dirname(stem), { recursive: true });
    writeFileSync(tempSvg, svg, "utf8");
    const [cmd, ...args] = argvFor(tempSvg, stem);
    const res = spawnSync(cmd!, args, { encoding: "buffer" });
    if (res.status === 0 && existsSync(stem)) return new Uint8Array(readFileSync(stem));
    return null;
  } finally {
    rmSync(tempSvg, { force: true });
    if (path === null) rmSync(stem, { force: true });
  }
}

function inkscape(svg: string, path: string | null): Uint8Array | null {
  const bin = which("inkscape");
  if (!bin) return null;
  return runConverter((src, out) => [bin, src, "-o", out], svg, path);
}

function imagemagick(svg: string, path: string | null): Uint8Array | null {
  const bin = which("magick") ?? which("convert");
  if (!bin) return null;
  return runConverter((src, out) => [bin, src, out], svg, path);
}

export const BACKENDS: ReadonlyArray<readonly [string, Backend]> = [
  ["resvg-js", resvg],
  ["inkscape", inkscape],
  ["imagemagick", imagemagick],
];

const MISSING =
  "PNG rendering requires '@resvg/resvg-js', or system utilities ('inkscape'/'magick'). " +
  "Install with: npm install @resvg/resvg-js";

/** Rasterize `svg` with the first available backend; write it to `path` when given and return the PNG bytes. */
export function svgToPng(svg: string, path: string | null = null, backends: ReadonlyArray<readonly [string, Backend]> = BACKENDS): Uint8Array {
  for (const [, backend] of backends) {
    const png = backend(svg, path);
    if (png !== null) return png;
  }
  throw new Error(MISSING);
}

/**
 * Like `svgToPng`, but loads `@resvg/resvg-js` with a dynamic `import()`, which also works where `require`
 * is not available (ES-module bundles). Falls back to the system converters.
 */
export async function svgToPngAsync(svg: string, path: string | null = null): Promise<Uint8Array> {
  let mod: ResvgModule | null = null;
  try {
    mod = (await import(/* @vite-ignore */ RESVG)) as ResvgModule;
  } catch (exc) {
    const code = (exc as NodeJS.ErrnoException).code;
    if (code !== "ERR_MODULE_NOT_FOUND" && code !== "MODULE_NOT_FOUND" && !/Cannot find (module|package)|Failed to resolve/.test(String((exc as Error).message))) throw exc;
  }
  if (mod !== null) return write(path, new Uint8Array(new mod.Resvg(svg).render().asPng()));
  return svgToPng(svg, path, BACKENDS.slice(1));
}
