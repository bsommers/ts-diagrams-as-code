import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Diagram, diagramIO } from "../../src/diagram.js";
import { setLayoutWarningHandler } from "../../src/layout/base.js";
import { renderAll, writeReadme, writeSvg } from "../../src/output.js";
import { loadSpecFile } from "../../src/spec/index.js";

describe("Diagram builder API", () => {
  it("run solves, groups nest, to() and connect() make edges", () => {
    const d = Diagram.run("T", { layout: "auto" }, (d) => {
      let a!: ReturnType<Diagram["shape"]>;
      d.group("G", { id: "g" }, () => {
        a = d.shape("A", { id: "a" });
      });
      const b = d.shape("B", { id: "b" });
      a.to(b, { label: "x" });
      d.connect(b, a, { style: "dashed" });
      d.edge("lbl", { routing: "direct" }).connect(a, b);
    });
    expect(d.isSolved).toBe(true);
    expect(d.edges.map((e) => [e.label, e.style])).toEqual([["x", "solid"], ["", "dashed"], ["lbl", "solid"]]);
    expect(d.groups[0]!.children.map((c) => c.id)).toEqual(["a"]);
    expect(Diagram.getCurrent()).toBeNull();
  });

  it("a throwing build body pops the context and does not solve", () => {
    const d = new Diagram("T");
    expect(() => d.build(() => { throw new Error("boom"); })).toThrow("boom");
    expect(Diagram.getCurrent()).toBeNull();
    expect(d.isSolved).toBe(false);
  });

  it("ids are unique and counted like Python", () => {
    const d = new Diagram("T");
    d.shape("a", { id: "shape_2" });
    expect(d.shape("b").id).toBe("shape_3");
    expect(d.shape("c").id).toBe("shape_4");
  });

  it("validates configure() like Python", () => {
    const d = new Diagram("T");
    expect(() => d.configure({ layout: "grid" })).toThrow("layout must be one of ('manual', 'auto'), got 'grid'");
    expect(() => d.configure({ direction: "RL" })).toThrow("direction must be one of ('LR', 'TB'), got 'RL'");
    expect(() => d.configure({ rankGap: -1 })).toThrow("rank_gap must be non-negative, got -1");
    expect(() => d.edge({ bogus: 1 } as never)).toThrow("edge() got an unexpected keyword argument 'bogus'");
  });

  it("renderPdf returns PDF bytes", () => {
    const d = Diagram.run("T", (d) => {
      d.shape("A", { id: "a" });
    });
    const pdf = d.renderPdf();
    expect(new TextDecoder("latin1").decode(pdf.subarray(0, 5))).toBe("%PDF-");
  });
});

describe("output", () => {
  it("renderAll writes svg and the bom README; loadSpecFile reads a spec", () => {
    const dir = mkdtempSync(join(tmpdir(), "dac-"));
    const d = Diagram.run("my_title", (d) => {
      d.connect(d.shape("A", { id: "a" }), d.shape("B", { id: "b" }));
    });
    const written = renderAll(d, join(dir, "out"), "stem", ["svg", "bom"]);
    expect([...written.keys()]).toEqual(["svg", "bom"]);
    expect(readdirSync(join(dir, "out")).sort()).toEqual(["stem.svg", "stem_README.md"]);
    expect(readFileSync(join(dir, "out", "stem.svg"), "utf8")).toBe(d.renderSvg());
    expect(readFileSync(join(dir, "out", "stem_README.md"), "utf8")).toBe(d.generateReadme("stem.svg"));
    expect(() => renderAll(d, dir, "s", ["gif", "bmp"])).toThrow("unknown output format(s) ['bmp', 'gif']; choose from ['svg', 'png', 'pdf', 'bom']");
    writeSvg(d, join(dir, "x", "y.svg"));
    writeReadme(d, "y.svg", join(dir, "x", "R.md"));
    const spec = loadSpecFile(new URL("../../conformance/specs/01_web_request_path/spec.json", import.meta.url).pathname);
    expect(spec.version).toBe(1);
  });

  it("extra top-level shape options are stored as metadata, after metadata, as Python **kwargs", () => {
    const d = new Diagram("T");
    const s = d.shape("DB", { id: "db", metadata: { a: "1" }, cpu: "2 vCPU" } as any);
    expect([...s.metadata.entries()]).toEqual([["a", "1"], ["cpu", "2 vCPU"]]);
  });

  describe("layout file", () => {
    const build = (layoutFile: string): Diagram =>
      Diagram.run("T", { layout: "manual", layoutFile }, (d) => {
        d.shape("A", { id: "a" }).at(0, 0);
        d.shape("B", { id: "b" }).at(300, 0);
      });
    const xy = (d: Diagram, id: string): number[] => {
      const b = d.shapes.find((s) => s.id === id)!.bounds;
      return [b.x, b.y];
    };

    it("layoutEntries reads the file and the pipeline applies it", () => {
      const f = join(mkdtempSync(join(tmpdir(), "tsdac-")), "t.layout.json");
      writeFileSync(f, JSON.stringify({ version: 1, positions: { a: { x: 40, y: 50 } } }));
      const d = build(f);
      expect([...d.layoutEntries!]).toEqual([["a", [40, 50]]]);
      expect(xy(d, "a")).toEqual([40, 50]);
      expect(xy(d, "b")).toEqual([300, 0]);
    });

    it("a missing file means no overrides; no layoutFile means null entries", () => {
      const caught: string[] = [];
      const restore = setLayoutWarningHandler((w) => caught.push(w.message));
      const d = build(join(tmpdir(), "tsdac-does-not-exist.layout.json"));
      expect([...d.layoutEntries!]).toEqual([]);
      restore();
      expect(caught).toEqual([]);
      expect(xy(d, "a")).toEqual([0, 0]);
      expect(new Diagram("T").layoutEntries).toBeNull();
    });

    it("without an installed reader (core only) the file is ignored with one warning: empty entries", () => {
      const f = join(mkdtempSync(join(tmpdir(), "tsdac-")), "t.layout.json");
      writeFileSync(f, JSON.stringify({ version: 1, positions: { a: { x: 40, y: 50 } } }));
      const saved = diagramIO.readText;
      const caught: string[] = [];
      const restore = setLayoutWarningHandler((w) => caught.push(w.message));
      diagramIO.readText = null;
      try {
        expect(new Diagram("T").layoutEntries).toBeNull();
        expect(caught).toEqual([]);
        const d = build(f);
        expect(d.layoutEntries!.size).toBe(0);
        expect(xy(d, "a")).toEqual([0, 0]);
        d.solve();
        expect(caught).toHaveLength(1);
        expect(caught[0]).toContain(f);
        expect(caught[0]).toContain("no file reader installed");
        d.layoutFile = "other.layout.json";
        expect(d.layoutEntries!.size).toBe(0);
        expect(caught).toHaveLength(2);
      } finally {
        restore();
        diagramIO.readText = saved;
      }
    });

    it("a bad version throws ValueError naming the file", () => {
      const f = join(mkdtempSync(join(tmpdir(), "tsdac-")), "bad.layout.json");
      writeFileSync(f, JSON.stringify({ version: 9, positions: {} }));
      expect(() => build(f)).toThrow(/unsupported layout file version 9/);
    });
  });
});
