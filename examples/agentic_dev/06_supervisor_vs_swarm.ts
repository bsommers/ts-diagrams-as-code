/**
 * Multi-agent topologies: supervisor versus swarm (handoff).
 *
 * In a supervisor design every message goes through a central agent that routes
 * work to specialists and collects their results, so control is easy to audit but
 * the supervisor is a bottleneck. In a swarm the specialists hand the
 * conversation directly to one another and the last active agent answers the
 * user, which saves hops at the cost of a harder-to-predict control path.
 */
import { Diagram } from "../../src/diagram.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Multi-Agent Topologies: Supervisor vs Swarm", { theme: "cyber_slate" }, (diag) => {
    const put = (shape: Shape, x: number, y: number): Shape => shape.at(x, y, "center");
    let u1!: Shape, boss!: Shape, r1!: Shape, c1!: Shape, q1!: Shape;
    let u2!: Shape, r2!: Shape, c2!: Shape, q2!: Shape;

    diag.group("Supervisor: hub and spoke", () => {
      u1 = put(diag.shape("User", { icon: "user" }), 330, 150);
      boss = put(diag.shape("Supervisor Agent\nroutes and aggregates", { icon: "agent", width: 190, height: 70 }), 330, 330);
      r1 = put(diag.shape("Research Agent", { icon: "model" }), 120, 540);
      c1 = put(diag.shape("Coding Agent", { icon: "model" }), 330, 540);
      q1 = put(diag.shape("QA Agent", { icon: "model" }), 540, 540);
    });

    diag.group("Swarm: peer handoff", () => {
      u2 = put(diag.shape("User", { icon: "user" }), 840, 150);
      r2 = put(diag.shape("Research Agent\nfirst active", { icon: "model" }), 1100, 150);
      c2 = put(diag.shape("Coding Agent", { icon: "model" }), 1100, 400);
      q2 = put(diag.shape("QA Agent", { icon: "model" }), 840, 400);
    });

    diag.edge("request").connect(u1, boss);
    diag.edge("delegate / result", { twoWay: true }).connect(boss, r1);
    diag.edge("delegate / result", { twoWay: true }).connect(boss, c1);
    diag.edge("delegate / result", { twoWay: true }).connect(boss, q1);
    diag.edge("answer", { style: "dashed", sourcePort: "west", targetPort: "west" }).connect(boss, u1);

    diag.edge("request").connect(u2, r2);
    diag.edge("handoff", { twoWay: true }).connect(r2, c2);
    diag.edge("handoff", { twoWay: true }).connect(c2, q2);
    diag.edge("answer", { style: "dashed" }).connect(q2, u2);
  });
}

runIfMain(import.meta.url, diagram);
