/** Shapes nested in shapes, and double borders (PRIM-04). */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Nesting and double borders", { theme: "paper" }, (diag) => {
    const cpu = diag
      .shape("**Processor**", { width: 330, height: 190, labelPosition: "top", style: new Style({ fill: "#F2F2F2" }) })
      .at(60, 60);
    const core0 = diag.shape("Core 0", { width: 120, height: 110, labelPosition: "top" }).inside(cpu, "top_left", 20, 50);
    const core1 = diag.shape("Core 1", { width: 120, height: 110, labelPosition: "top" }).inside(cpu, "top_right", -20, 50);
    const l1a = diag.shape("L1", { width: 80, height: 34 }).inside(core0, "bottom_center", 0, -14);
    const l1b = diag.shape("L1", { width: 80, height: 34 }).inside(core1, "bottom_center", 0, -14);

    const cache = diag.shape("Shared L3 cache", { width: 330, height: 54, style: new Style({ double: 4 }) }).below(cpu, { margin: 50 });
    const vault = diag
      .shape("Secure\nenclave", { width: 120, height: 80, style: new Style({ double: 5, radius: 10 }) })
      .rightOf(cpu, { margin: 70 });

    // Straight down through the borders they are nested in.
    diag.edge({ width: 1.0 }).connect(l1a, cache.anchor("top", 80 / 330));
    diag.edge({ width: 1.0 }).connect(l1b, cache.anchor("top", 250 / 330));
    diag.edge("attest").connect(core1, vault);
    diag.caption("**Figure 4:** Boxes in boxes; a double border marks a trust boundary", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
