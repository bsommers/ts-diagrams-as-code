/**
 * A finite state machine: the lifecycle of a client connection.
 *
 * Six states from *Idle* to the final *Closed*, with a retry loop through
 * *Backoff* guarded by the attempt counter $n$, and a self-loop on *Established*
 * for data transfer. Transitions read *event* [guard] / action.
 */
import { Diagram } from "../../src/diagram.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const [W, H] = [140.0, 50.0];
const STATE = new Style({ radius: H / 2, fontSize: 14 });
const FINAL = new Style({ radius: H / 2, fontSize: 14, double: 4 });
const LINE = { width: 1.2 };
const LABEL = { size: 12, padding: 2 };

export function diagram(): Diagram {
  return Diagram.run("Connection state machine", { theme: "paper" }, (diag) => {
    const state = (name: string, x: number, y: number, style: Style = STATE) =>
      diag.shape(name, { width: W, height: H, style }).at(x, y, "center");

    const label = (body: string, x: number, y: number, anchor = "bottom_center", align = "center") =>
      diag.text(body, { align, ...LABEL }).at(x, y, anchor);

    const start = diag.shape("", { width: 14, height: 14, style: new Style({ fill: "#000000", radius: 7 }) }).at(40, 220, "center");
    const idle = state("Idle", 150, 220);
    const connecting = state("Connecting", 410, 220);
    const established = state("Established", 700, 220);
    const backoff = state("Backoff", 410, 70);
    const closing = state("Closing", 700, 400);
    const closed = state("Closed", 410, 400, FINAL);

    diag.edge({ ...LINE }).connect(start, idle.anchor("left", 0.5));
    diag.edge({ ...LINE }).connect(idle.anchor("right", 0.5), connecting.anchor("left", 0.5));
    diag.edge({ ...LINE }).connect(connecting.anchor("right", 0.5), established.anchor("left", 0.5));
    diag.edge({ ...LINE }).connect(established.anchor("bottom", 0.5), closing.anchor("top", 0.5));
    diag.edge({ ...LINE }).connect(closing.anchor("left", 0.5), closed.anchor("right", 0.5));
    diag.edge({ ...LINE }).connect(connecting.anchor("bottom", 0.5), closed.anchor("top", 0.5));

    // The retry loop: up on the left, back down on the right.
    diag.edge({ ...LINE }).connect(connecting.anchor("top", 0.3), backoff.anchor("bottom", 0.3));
    diag.edge({ ...LINE }).connect(backoff.anchor("bottom", 0.7), connecting.anchor("top", 0.7));

    // Self-loop: a curve leaving and re-entering the top of the state.
    diag.connect(established.anchor("top", 0.3), established.anchor("top", 0.7), {
      routing: "spline",
      via: [[660, 150], [700, 132], [740, 150]],
      ...LINE,
    });

    label("*open* / send SYN", 270, 214);
    label("*SYN+ACK* / send ACK", 555, 214);
    label("*data* $[w > 0]$ / send", 700, 124);
    label("*timeout*\n$[n < n_{\\max}]$", 372, 145, "right_center", "right");
    label("*after* $2^{n} t_0$\n/ $n := n + 1$", 448, 145, "left_center", "left");
    label("*timeout*\n$[n \\geq n_{\\max}]$", 420, 310, "left_center", "left");
    label("*close* / send FIN", 710, 310, "left_center", "left");
    label("*ACK* $\\lor\\; [t > 2\\,\\mathrm{MSL}]$", 555, 394);

    diag.text(
      "Transitions read\n*event* [guard] / action;\n$n$ counts connection attempts,\n$w$ is the send window.",
      { size: 12, font: "serif" },
    ).at(80, 365);
    diag.caption(
      "**Figure 4:** Connection lifecycle with bounded retries; a double border marks the final state",
      { smallCaps: true },
    );
  });
}

runIfMain(import.meta.url, diagram);
