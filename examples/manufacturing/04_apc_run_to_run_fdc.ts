/**
 * Run-to-run (R2R) process control with fault detection, as a block diagram.
 *
 * The process tool is modelled as a linear gain $b$ on the recipe input plus an
 * offset $a_k$ that drifts as the chamber ages. After each run, metrology
 * measures the output $y_k$; an EWMA estimator updates the offset, and the
 * controller picks the next recipe so the predicted output hits the target $T$.
 * In parallel, fault detection and classification (FDC) watches the tool's trace
 * data during the run and, on a fault, holds the tool and stops the estimator
 * learning from a bad run.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const AXIS = 220.0; // y of the forward path
const FEEDBACK = 370.0; // y of the feedback path
const BLOCK = new Style({ fill: "#ECECEF", fontSize: 13 });
const FAULT = new Style({ fill: "#F4E4E4", fontSize: 13 });
const SIGNAL = { size: 13, padding: 2 };
const LINE = { width: 1.2 };

export function diagram(): Diagram {
  return Diagram.run("Run-to-Run Control with Fault Detection", { theme: "paper" }, (diag) => {
    const block = (label: string, x: number, y: number, w = 210, style: Style = BLOCK): Shape =>
      diag.shape(label, { width: w, height: 70, style }).at(x, y, "center");

    const signal = (body: string, x: number, y: number, anchor = "bottom_center") =>
      diag.text(body, { ...SIGNAL }).at(x, y, anchor);

    const controller = block("**R2R controller**\n$u_{k+1} = (T - a_k) / b$", 220, AXIS);
    const tool = block("**Process tool**\n$y_k = b\\,u_k + a_k + \\varepsilon_k$", 540, AXIS);
    const metrology = block("**Metrology**\nthickness, CD or overlay", 860, AXIS);
    const estimator = block(
      "**EWMA estimator**\n$a_k = \\lambda (y_k - b\\,u_k) + (1 - \\lambda)\\, a_{k-1}$", 540, FEEDBACK, 340);
    const fdc = block("**FDC model**\n$T^2 = (x - \\mu)' S^{-1} (x - \\mu) \\leq T^2_{\\mathrm{lim}}$",
      800, 70, 330, FAULT);

    // Forward path: target in, recipe to the tool, wafer to metrology.
    diag.connect([40, AXIS], controller.anchor("left", 0.5), { routing: "direct", ...LINE });
    diag.edge({ ...LINE }).connect(controller, tool);
    diag.edge({ ...LINE }).connect(tool, metrology);
    signal("$T$", 75, AXIS - 8);
    signal("$u_{k+1}$", 380, AXIS - 8);
    signal("wafer", 700, AXIS - 8);

    // Feedback: measured output to the estimator, offset back to the controller.
    const [right, left] = [860.0, 220.0];
    diag.connect(metrology.anchor("bottom", 0.5), estimator.anchor("right", 0.5), { via: [[right, FEEDBACK]], ...LINE });
    diag.connect(estimator.anchor("left", 0.5), controller.anchor("bottom", 0.5), { via: [[left, FEEDBACK]], ...LINE });
    signal("$y_k$", right + 8, (AXIS + 35 + FEEDBACK) / 2, "left_center");
    signal("$a_k$", left - 8, (AXIS + 35 + FEEDBACK) / 2, "right_center");

    // Drift enters the tool from above; trace data leaves it for FDC.
    const driftX = 500.0;
    diag.connect([driftX, AXIS - 95], tool.anchor("top", (driftX - 435) / 210), { routing: "direct", ...LINE });
    signal("$d_k$: chamber drift, PM", driftX - 6, AXIS - 92, "bottom_right");
    const traceX = 600.0;
    diag.connect(tool.anchor("top", (traceX - 435) / 210), fdc.anchor("left", 0.5), { via: [[traceX, 70]], ...LINE });
    signal("trace $x(t)$", traceX + 8, AXIS - 60, "left_center");

    // A fault holds the tool and freezes the estimate.
    diag.connect(fdc.anchor("right", 0.5), estimator.anchor("right", 0.25), {
      via: [[1010, 70], [1010, FEEDBACK - 17.5]],
      style: "dashed",
      ...LINE,
    });
    diag.text("fault: hold tool,\nskip $a_k$ update", { size: 12, italic: true }).at(
      1022, (70 + FEEDBACK) / 2, "left_center");

    diag.text(
      "$0 < \\lambda \\leq 1$: a larger $\\lambda$ follows drift faster but passes more " +
        "metrology noise into the recipe.",
      { size: 12, font: "serif", italic: true },
    ).at(220, FEEDBACK + 70, "top_left");
    diag.caption(
      "**Figure 4:** EWMA run-to-run control of a process tool, with FDC interdiction",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
