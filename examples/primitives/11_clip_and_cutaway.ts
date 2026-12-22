/** Clipping planes and cutaways, with the cut faces hatched (PRIM-11). */
import { Diagram } from "../../src/diagram.js";
import { Solid, cornerPlanes, isometric, oblique } from "../../src/solids.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const CAPS = { capFill: "#D9D9D9", capHatch: 45.0, capGap: 5.0 };

export function diagram(): Diagram {
  const grey = new Style({ fill: "#F4F4F4" });
  const box = Solid.box(120, 80, 100);
  const channel = Solid.prism([[0, 0], [120, 0], [120, 80], [90, 80], [90, 25], [30, 25], [30, 80], [0, 80]], 90);
  return Diagram.run("Clipping and cutaways", { theme: "paper" }, (diag) => {
    const half = diag
      .solid(box.clip([70, 40, 50], [1.0, 1.0, 0.5]), "clip: one plane", { projection: isometric(), style: grey, ...CAPS })
      .at(60, 60);
    const corner = diag
      .solid(box.cutaway(cornerPlanes([60, 40, 50])), "cutaway: a corner", { projection: isometric(), style: grey, ...CAPS })
      .rightOf(half, { margin: 60, align: "bottom" });
    const wedge = diag
      .solid(
        Solid.stepped([[90, 30], [35, 100]], 70).cutaway(cornerPlanes([105, 60, 35], [1, 1, 0])),
        "cutaway: a wedge (two planes)",
        { projection: isometric(), style: grey, ...CAPS },
      )
      .rightOf(corner, { margin: 60, align: "bottom" });
    diag
      .solid(channel.clip([0, 55, 0], [0.0, 1.0, -0.4]), "clip of a U: two caps", {
        projection: oblique(35, 0.55), style: grey, ...CAPS,
      })
      .rightOf(wedge, { margin: 60, align: "bottom" });
    diag.caption("**Figure 11:** Cuts through solids; each cut face is a cap, filled and lined as a section", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
