/** Chiplet SoC floorplan with UCIe links and HBM stacks (schematic, not to scale). */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const INK = "#1F2F57";

export function diagram(): Diagram {
  return Diagram.run("Chiplet SoC floorplan with UCIe links (schematic, not to scale)", { theme: "paper" }, (diag) => {
    // package / interposer outline
    diag.polygon([[40, 70], [900, 70], [900, 600], [40, 600]], { style: new Style({ fill: "#F6F6F2", stroke: INK, strokeWidth: 1.6, dash: "8,4" }), z: -6 });
    diag.text("Package substrate / interposer", { size: 12, color: "#555555" }).at(54, 80, "top_left");

    const block = (label: string, x: number, y: number, w: number, h: number, fill: string, icon: string | null = null): Shape => {
      const s = diag.shape(label, { width: w, height: h, icon, style: new Style({ fill, stroke: INK, strokeWidth: 1.4 }) }).at(x, y);
      return s;
    };

    const hbm = [
      block("HBM", 70, 130, 100, 100, "#DCE8C8"), block("HBM", 70, 250, 100, 100, "#DCE8C8"),
      block("HBM", 770, 130, 100, 100, "#DCE8C8"), block("HBM", 770, 250, 100, 100, "#DCE8C8"),
    ];
    const a = block("Compute chiplet A\nCPU cores + cache\n(leading-edge node)", 230, 120, 190, 230, "#C9D9F0", "chip");
    const b = block("Compute chiplet B\nCPU cores + cache\n(leading-edge node)", 500, 120, 190, 230, "#C9D9F0", "chip");
    const io = block("I/O chiplet\nPCIe / CXL, DDR, Ethernet\n(mature node)", 320, 440, 280, 110, "#F2DDB8", "gateway");

    // HBM interface (wide parallel bus, not UCIe)
    diag.edge("HBM PHY", { width: 2.5, twoWay: true }).connect(hbm[0], a.anchor("left", 0.261));
    diag.edge({ width: 2.5, twoWay: true }).connect(hbm[1], a.anchor("left", 0.783));
    diag.edge("HBM PHY", { width: 2.5, twoWay: true }).connect(b.anchor("right", 0.261), hbm[2]);
    diag.edge({ width: 2.5, twoWay: true }).connect(b.anchor("right", 0.783), hbm[3]);
    // UCIe die-to-die links
    diag.edge("UCIe", { width: 4, twoWay: true, color: "#B03060" }).connect(a, b);
    diag.edge("UCIe", { width: 4, twoWay: true, color: "#B03060" }).connect(a.anchor("bottom", 0.7), io.anchor("top", 0.25));
    diag.edge("UCIe", { width: 4, twoWay: true, color: "#B03060" }).connect(b.anchor("bottom", 0.3), io.anchor("top", 0.75));
    // off-package I/O
    const out = diag.point(460, 640);
    diag.edge("PCIe / CXL / DDR / Ethernet", { width: 2.5, twoWay: true }).connect(io.anchor("bottom", 0.5), out);
    diag
      .text("UCIe: die-to-die link (advanced or standard package); HBM: stacked DRAM on a wide parallel interface", { size: 11.5, color: "#444444" })
      .at(470, 665, "top_center");
    diag.caption("**Figure 9:** Chiplet SoC floorplan. Illustrative partitioning and not to scale.", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
