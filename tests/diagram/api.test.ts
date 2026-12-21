import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Diagram } from "../../src/diagram.js";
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

  it("renderPng and renderPdf are stubs", () => {
    const d = new Diagram("T");
    expect(() => d.renderPng()).toThrow("not yet ported");
    expect(() => d.renderPdf()).toThrow("not yet ported");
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
    expect(() => renderAll(d, dir, "s", ["png"])).toThrow("not yet ported");
    writeSvg(d, join(dir, "x", "y.svg"));
    writeReadme(d, "y.svg", join(dir, "x", "R.md"));
    const spec = loadSpecFile(new URL("../../conformance/specs/01_web_request_path/spec.json", import.meta.url).pathname);
    expect(spec.version).toBe(1);
  });
});
