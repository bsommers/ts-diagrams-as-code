/** Paint order with z (PRIM-08). */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Z-order", { theme: "paper" }, (diag) => {
    // z below zero: painted under the edges, a backdrop.
    diag.polygon([[40, 50], [430, 50], [430, 230], [40, 230]], {
      z: -1, obstacle: false, style: new Style({ fill: "#EFEFEF", stroke: "none" }),
    });
    const a = diag.shape("Source", { width: 110, height: 46 }).at(70, 115);
    const b = diag.shape("Sink", { width: 110, height: 46 }).at(290, 115);
    diag.edge({ width: 1.5 }).connect(a, b);

    // Equal z keeps declaration order; a higher z comes forward.
    // (Declared out of order on purpose: z decides, not the order written.)
    const card = { width: 120, height: 70, labelPosition: "top", obstacle: false };
    diag.shape("z = 2", { style: new Style({ fill: "#DDDDDD" }), z: 2, ...card }).at(560, 126);
    diag.shape("z = 0", { style: new Style({ fill: "#FFFFFF" }), ...card }).at(480, 70);
    diag.shape("z = 1", { style: new Style({ fill: "#F4F4F4" }), z: 1, ...card }).at(520, 98);

    // An edge with z above zero is drawn over the nodes.
    diag.shape("", { width: 60, height: 150, style: new Style({ fill: "#F4F4F4" }), obstacle: false }).at(190, 300);
    diag.connect([70, 375], [400, 375], { routing: "direct", width: 1.5, z: 1 });
    diag.text("an edge with z = 1 crosses over the box", { size: 11 }).at(70, 465);
    diag.caption("**Figure 8:** Backdrops, stacking and edges drawn on top", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
