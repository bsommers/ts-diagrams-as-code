/**
 * A stepped bearing block, drawn cut open two ways.
 *
 * The block is a concave solid: a base with a raised boss in the middle, made by
 * `Solid.stepped`. View A takes one corner out of the boss with three cutting
 * planes (`Solid.cutaway`); view B keeps the back half behind a single plane
 * (`Solid.clip`), so the stepped profile shows as one section. The faces each
 * cut leaves are hatched with section lining, and the edges hidden behind nearer
 * faces are dashed.
 */
import { Diagram } from "../../src/diagram.js";
import type { SolidShape } from "../../src/primitives.js";
import { Solid, cornerPlanes, isometric, oblique } from "../../src/solids.js";
import type { Vec3 } from "../../src/solids.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

/** Base 50 wide and 40 high either side of a boss 70 wide and 110 high; 90 deep. */
const BLOCK = Solid.stepped([[50, 40], [70, 110], [50, 40]], 90);
const CORNER: Vec3 = [85.0, 55.0, 45.0];
const PART = new Style({ fill: "#F4F4F4", stroke: "#111111", strokeWidth: 1.3 });
const SECTION = { capFill: "#D6D6D6", capHatch: 45.0, capGap: 5.0 };
const NOTE = { size: 11, edge: { color: "#333333" } };

export function diagram(): Diagram {
  return Diagram.run("Cutaway of a stepped bearing block", { theme: "paper" }, (diag) => {
    const corner = diag.solid(
      BLOCK.cutaway(cornerPlanes(CORNER)), "A   corner cut away, isometric",
      { projection: isometric(), scale: 1.5, style: PART, ...SECTION },
    ).at(170, 90);
    const half = diag.solid(
      BLOCK.clip([0, 0, 45], [0, 0, -1]), "B   half section, oblique",
      { projection: oblique(35, 0.55), scale: 1.5, style: PART, ...SECTION },
    ).at(640, 120);

    /** A point on the drawn solid for a leader to end at, nested so the line may enter the view. */
    const on = (view: SolidShape, point: Vec3) => {
      const at = view.locate(point);
      return diag.point(0, 0).inside(view, "top_left", at.x - view.bounds.x, at.y - view.bounds.y);
    };

    // View A: what the cut shows, and the edges it leaves hidden.
    diag.leader("section lining on the\nthree cut faces", on(corner, [102, 80, 45]), [395, 36],
      { head: "circle", ...NOTE });
    diag.leader("cutting planes meet at\n$x = 85,\\ y = 55,\\ z = 45$", on(corner, CORNER), [160, 318],
      { anchor: "top_right", head: "circle", ...NOTE });
    diag.leader("hidden edge, dashed", on(corner, [0, 0, 45]), [40, 262],
      { anchor: "bottom_left", head: "circle", ...NOTE });

    // View B: the profile of the block as one section.
    diag.leader("boss", on(half, [85, 90, 45]), [930, 90], { head: "circle", ...NOTE });
    diag.leader("base", on(half, [150, 20, 45]), [930, 330], { head: "circle", ...NOTE });

    diag.caption(
      "**Figure 12:** A concave part cut open: a corner removed by three planes (A), " +
        "and the back half kept behind one plane (B)",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
