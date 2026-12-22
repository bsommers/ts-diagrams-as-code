/** Solids in oblique and isometric projection, with hidden edges and a cutting plane (PRIM-07). */
import { Diagram } from "../../src/diagram.js";
import { Solid, isometric, oblique } from "../../src/solids.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  const glass = new Style({ fill: "#DCE6F2", fillOpacity: 0.55 });
  return Diagram.run("Projected solids", { theme: "paper" }, (diag) => {
    const box = diag.cuboid("cuboid, oblique", { width: 120, height: 80, depth: 90, style: new Style({ fill: "#F2F2F2" }) }).at(60, 60);
    const iso = diag
      .solid(Solid.box(100, 60, 100), "cuboid, isometric", { projection: isometric(), style: glass })
      .rightOf(box, { margin: 60, align: "bottom" });
    const octahedron = Solid.hull([[60, 0, 0], [-60, 0, 0], [0, 70, 0], [0, -70, 0], [0, 0, 60], [0, 0, -60]]);
    const cut = diag
      .solid(octahedron, "polyhedron with a cutting plane", {
        projection: oblique(30, 0.6), style: glass, cut: [[0, 15, 0], [0, 1, 0]], cutSize: 95,
      })
      .rightOf(iso, { margin: 60, align: "bottom" });
    diag
      .solid(Solid.prism([[0, 0], [90, 0], [45, 70]], 110), "prism", {
        projection: oblique(40, 0.5), hidden: "none", style: new Style({ fill: "#F2F2F2" }),
      })
      .rightOf(cut, { margin: 60, align: "bottom" });
    diag.caption("**Figure 7:** Convex solids; edges behind the solid are dashed", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
