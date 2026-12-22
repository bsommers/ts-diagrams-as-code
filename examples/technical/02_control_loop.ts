/**
 * A feedback control loop as a block diagram.
 *
 * The reference $r(t)$ is compared with the measured output at a summing
 * junction; the error drives a PI controller, a load disturbance enters at a
 * second junction ahead of the plant, and a sensor closes the loop.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const AXIS = 150.0; // y of the forward path
const R = 15.0; // radius of a summing junction
const BLOCK = new Style({ fontSize: 13 });
const SIGNAL = { size: 13, padding: 2 };
const LINE = { width: 1.2 };

export function diagram(): Diagram {
  return Diagram.run("Feedback control loop", { theme: "paper" }, (diag) => {
    const junction = (x: number) =>
      // A box whose corner radius is half its side is a circle.
      diag.shape("", { width: 2 * R, height: 2 * R, style: new Style({ radius: R }) }).at(x, AXIS, "center");

    const block = (label: string, x: number, y: number = AXIS) =>
      diag.shape(label, { width: 150, height: 64, style: BLOCK }).at(x, y, "center");

    const signal = (body: string, x: number, y: number = AXIS - 8, anchor = "bottom_center") =>
      diag.text(body, { ...SIGNAL }).at(x, y, anchor);

    const error = junction(150);
    const controller = block("**Controller**\n$C(s) = K_p + K_i s^{-1}$", 300);
    const load = junction(450);
    const plant = block("**Plant**\n$G(s) = K / (\\tau s + 1)$", 600);
    const sensor = block("**Sensor**\n$H(s) = 1 / (T_m s + 1)$", 450, AXIS + 130);
    const tap = diag.point(730, AXIS, { dot: true });

    // Forward path.
    diag.connect([50, AXIS], error.anchor("left", 0.5), { routing: "direct", ...LINE });
    diag.edge({ ...LINE }).connect(error.anchor("right", 0.5), controller.anchor("left", 0.5));
    diag.edge({ ...LINE }).connect(controller.anchor("right", 0.5), load.anchor("left", 0.5));
    diag.edge({ ...LINE }).connect(load.anchor("right", 0.5), plant.anchor("left", 0.5));
    diag.connect(plant.anchor("right", 0.5), tap, { routing: "direct", arrowHead: false, ...LINE });
    diag.connect(tap, [830, AXIS], { routing: "direct", ...LINE });

    // Disturbance in from above; feedback back through the sensor.
    diag.connect([450, AXIS - 90], load.anchor("top", 0.5), { routing: "direct", ...LINE });
    diag.connect(tap, sensor.anchor("right", 0.5), { via: [[730, AXIS + 130]], ...LINE });
    diag.connect(sensor.anchor("left", 0.5), error.anchor("bottom", 0.5), { via: [[150, AXIS + 130]], ...LINE });

    signal("$r(t)$", 85);
    signal("$e(t)$", 195);
    signal("$u(t)$", 400);
    signal("$y(t)$", 785);
    signal("$d(t)$", 460, AXIS - 78, "bottom_left");
    signal("$y_m(t)$", 260, AXIS + 122);

    // Signs of the summing junctions, beside the line they belong to.
    signal("+", 127, AXIS + 6, "top_right");
    signal("−", 142, AXIS + R + 4, "top_right");
    signal("+", 427, AXIS + 6, "top_right");
    signal("+", 442, AXIS - R - 4, "bottom_right");

    diag.caption(
      "**Figure 2:** Closed-loop control with a load disturbance; " +
        "$e(t) = r(t) - y_m(t)$",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
