/**
 * Example: Team Topologies (ORGANISATION domain).
 *
 * The four fundamental team types (stream-aligned, enabling, complicated-subsystem,
 * platform) joined by the three interaction modes: collaboration, X-as-a-Service and
 * facilitating. Stream-aligned teams own a flow of change; the others exist to reduce
 * their cognitive load.
 */
import { Port } from "../../src/connections.js";
import { Diagram } from "../../src/diagram.js";
import { Plot } from "../../src/plot.js";
import { Style } from "../../src/style.js";
import { runIfMain } from "../_run.js";

const STREAM = new Style({ fill: "#D9E3F5", stroke: "#2F4B86" });
const PLATFORM = new Style({ fill: "#E4F1E8", stroke: "#3C8D53" });
const ENABLING = new Style({ fill: "#FBF0C8", stroke: "#B8860B" });
const SUBSYSTEM = new Style({ fill: "#F6D9CC", stroke: "#B0502E" });
const [COLLAB, XAAS, FACIL] = ["#B0502E", "#2F4B86", "#8A6D00"];
const [W, H] = [170.0, 74.0];
const Y_STREAMS = 150.0;

export function diagram(): Diagram {
  return Diagram.run("Team Topologies", { theme: "paper" }, (diag) => {
    const enabling = diag.shape("Security Enablement\nenabling team", { width: W, height: H, style: ENABLING }).at(60, Y_STREAMS);
    const xs = [400.0, 610.0, 820.0];
    const streams = ["Checkout", "Catalogue", "Recommendations"].map((name, i) =>
      diag.shape(`${name}\nstream-aligned team`, { width: W, height: H, style: STREAM }).at(xs[i]!, Y_STREAMS),
    );
    const subsystem = diag
      .shape("Fraud Scoring Engine\ncomplicated-subsystem team", { width: W + 20, height: H, style: SUBSYSTEM })
      .at(1110, Y_STREAMS);
    const platformX = xs[0]!;
    const platformW = xs[xs.length - 1]! + W - xs[0]!;
    const platform = diag
      .shape("Internal Developer Platform\nplatform team: CI/CD, runtime, observability", { width: platformW, height: H, style: PLATFORM })
      .at(platformX, Y_STREAMS + 210);

    diag
      .edge("facilitating", { style: "dotted", color: FACIL, width: 2.2, sourcePort: Port.EAST, targetPort: Port.WEST })
      .connect(enabling, streams[0]);
    diag
      .edge("collaboration", { color: COLLAB, width: 3.0, twoWay: true, sourcePort: Port.EAST, targetPort: Port.WEST })
      .connect(streams[2], subsystem);
    streams.forEach((s, i) => {
      const x = xs[i]!;
      const frac = (x + W / 2 - platformX) / platformW;
      diag
        .edge(x === xs[1] ? "X-as-a-Service" : "", { style: "dashed", color: XAAS, width: 1.8 })
        .connect(s.anchor("bottom", 0.5), platform.anchor("top", frac));
    });

    const p = new Plot(diag, { x: [0, 1], y: [0, 1] }); // only for its legend key
    p.legend(
      [
        ["Collaboration: work together for a time-boxed discovery", COLLAB, ""],
        ["X-as-a-Service: consume with minimal collaboration", XAAS, "5,4"],
        ["Facilitating: one team coaches another, then steps back", FACIL, "2,2"],
      ],
      [400, 468],
      { size: 12 },
    );
  });
}

runIfMain(import.meta.url, diagram);
