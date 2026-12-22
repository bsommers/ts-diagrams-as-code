/** Solids that are not convex, with the edges they hide dashed (PRIM-10). */
import { Diagram } from "../../src/diagram.js";
import { Solid, isometric, oblique } from "../../src/solids.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

// A block whose top is pressed in to a point: four sloping faces instead of a flat top.
const [W, H, D, DIP] = [110.0, 70.0, 110.0, 30.0];
const DENTED = Solid.polyhedron(
  [[0, 0, 0], [W, 0, 0], [W, H, 0], [0, H, 0], [0, 0, D], [W, 0, D], [W, H, D], [0, H, D], [W / 2, H - DIP, D / 2]],
  [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [0, 3, 7, 4], [1, 2, 6, 5], [3, 2, 8], [2, 6, 8], [6, 7, 8], [7, 3, 8]],
);

export function diagram(): Diagram {
  const grey = new Style({ fill: "#F2F2F2" });
  const glass = new Style({ fill: "#DCE6F2", fillOpacity: 0.55 });
  return Diagram.run("Irregular polyhedra", { theme: "paper" }, (diag) => {
    const lBlock = diag
      .solid(Solid.stepped([[90, 30], [35, 100]], 70), "stepped L block, isometric", { projection: isometric(), style: grey })
      .at(60, 60);
    const channel = diag
      .solid(
        Solid.prism([[0, 0], [120, 0], [120, 80], [90, 80], [90, 25], [30, 25], [30, 80], [0, 80]], 90),
        "U channel (concave prism), oblique",
        { projection: oblique(35, 0.55), style: grey },
      )
      .rightOf(lBlock, { margin: 60, align: "bottom" });
    const stair = diag
      .solid(Solid.stepped([[40, 90], [40, 60], [40, 30]], 80), "stair, translucent", { projection: isometric(), style: glass })
      .rightOf(channel, { margin: 60, align: "bottom" });
    diag
      .solid(DENTED, "Solid.polyhedron: a dented block", { projection: isometric(), style: grey })
      .rightOf(stair, { margin: 60, align: "bottom" });
    diag.caption("**Figure 10:** Concave solids; nearer faces hide what is behind them, and those edges are dashed", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
