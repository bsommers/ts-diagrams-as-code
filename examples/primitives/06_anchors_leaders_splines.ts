/** Fractional anchors, point endpoints, a shared trunk, leaders and splines (PRIM-06). */
import { Diagram } from "../../src/diagram.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Anchors, leaders and splines", { theme: "paper" }, (diag) => {
    const mux = diag.shape("Multiplexer", { width: 120, height: 160 }).at(260, 60);
    const inputs = [0, 1, 2, 3].map((i) => diag.shape(`in ${i}`, { width: 70, height: 30 }).at(60, 65 + i * 40));
    inputs.forEach((source, i) => {
      // Each input lands a fixed fraction of the way down the left side.
      diag.edge({ width: 1.0 }).connect(source, mux.anchor("left", (i + 0.5) / 4));
    });
    const out = diag.shape("out", { width: 70, height: 30 }).at(470, 125);
    diag.edge({ width: 2.5 }).connect(mux.anchor("right", 0.5), out);

    // One trunk leaving the output, splitting to three sinks.
    const sinks = [0, 1, 2].map((i) => diag.shape(`sink ${i}`, { width: 80, height: 30 }).at(390 + i * 110, 260));
    diag.fanOut(out.anchor("bottom", 0.5), sinks.map((s) => s.anchor("top", 0.5)), { trunk: 40, width: 1.0 });

    // A line from a bare point, a free curve through given points, and leaders.
    diag.connect([60, 300], mux.anchor("bottom", 0.25), { routing: "direct", width: 1.0, style: "dashed" });
    diag.connect(inputs[0]!.anchor("top", 0.5), out.anchor("top", 0.5), {
      routing: "spline", via: [[180, 20], [420, 30]], width: 1.0, head: "open",
    });
    diag.leader("select lines enter\nat the bottom edge", mux.anchor("bottom", 0.75), [150, 330], { head: "circle" });
    diag.leader("feedback path", [300, 22], [520, 40]);
    diag.caption("**Figure 6:** Lines attached anywhere on a side, at points, and along a shared trunk", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
