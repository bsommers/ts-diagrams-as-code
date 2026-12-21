import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BACKENDS, svgToPng, svgToPngAsync, type Backend } from "../../src/rasterize.js";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="#f00"/></svg>';

function tmp(): string {
  return mkdtempSync(join(tmpdir(), "tsdac-raster-"));
}

const hasResvg = ((): boolean => {
  try {
    createRequire(import.meta.url).resolve("@resvg/resvg-js");
    return true;
  } catch {
    return false;
  }
})();

describe("rasterize backends", () => {
  it("backend order is stable", () => {
    expect(BACKENDS.map(([name]) => name)).toEqual(["resvg-js", "inkscape", "imagemagick"]);
  });

  it("the first available backend wins", () => {
    const calls: string[] = [];
    const missing: Backend = () => {
      calls.push("missing");
      return null;
    };
    const works: Backend = () => {
      calls.push("works");
      return new Uint8Array([0x50, 0x4e, 0x47]);
    };
    const dir = tmp();
    try {
      const out = svgToPng(SVG, join(dir, "x.png"), [["a", missing], ["b", works], ["c", missing]]);
      expect([...out]).toEqual([0x50, 0x4e, 0x47]);
      expect(calls).toEqual(["missing", "works"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("no backend raises an error with an install hint", () => {
    expect(() => svgToPng(SVG, null, [["a", () => null]])).toThrow(/npm install @resvg\/resvg-js/);
  });

  it("without a path nothing is written", () => {
    const out = svgToPng(SVG, null, [["a", () => new Uint8Array([1])]]);
    expect([...out]).toEqual([1]);
  });

  it("resvg-js is reported missing, not crashed on, when it is not installed", () => {
    if (hasResvg) return;
    const [name, resvg] = BACKENDS[0]!;
    expect(name).toBe("resvg-js");
    expect(resvg(SVG, join(tmpdir(), "never.png"))).toBeNull();
    expect(existsSync(join(tmpdir(), "never.png"))).toBe(false);
  });
});

describe.skipIf(!hasResvg)("resvg-js (optional peer)", () => {
  const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

  it("renders a PNG synchronously", () => {
    const dir = tmp();
    try {
      const out = svgToPng(SVG, join(dir, "a", "x.png"), [BACKENDS[0]!]);
      expect([...out.slice(0, 4)]).toEqual(PNG_MAGIC);
      expect(readFileSync(join(dir, "a", "x.png")).length).toBe(out.length);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("renders a PNG asynchronously", async () => {
    const out = await svgToPngAsync(SVG, null);
    expect([...out.slice(0, 4)]).toEqual(PNG_MAGIC);
  });
});
