/**
 * Example 04: Curved Bezier Routing and Rounded Corner Fillets.
 *
 * Demonstrates the v0.8.0 connection routing capabilities:
 * 1. Rounded corner fillets on Manhattan orthogonal edges (corner_radius / arc_radius).
 * 2. Analytical cubic Bezier S-curves with outward normal port handles (Routing.CURVE).
 * 3. Physical arc-length midpoint protocol badge placement.
 * 4. Per-edge corner radius overrides (sharp corners via corner_radius=0.0).
 */
import { Diagram } from "../../src/diagram.js";
import { Port, Routing } from "../../src/connections.js";
import { Shape } from "../../src/elements.js";
import { Group } from "../../src/groups.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  const diag = new Diagram("Architecture Overview: Curves & Fillets", {
    width: 950,
    height: 680,
    theme: "iiot_dark_gold",
    cornerRadius: 16.0,
  });

  diag.build(() => {
    const ingress = diag.shape("API Gateway", { kind: "cloud", icon: "gateway" }).at(80.0, 220.0);
    const auth = diag.shape("Auth Service", { kind: "cybersecurity", icon: "lock" }).at(340.0, 360.0);
    const analytics = diag.shape("Analytics Engine", { kind: "ai", icon: "server" }).at(640.0, 360.0);
    const db = diag.shape("Primary DB", { kind: "database", icon: "database" }).at(340.0, 520.0);

    // 1. Rounded orthogonal connection with 90-degree corners (inherits diagram corner_radius=16.0)
    diag.edge("HTTPS").connect(ingress, auth);

    // 2. Smooth cubic Bezier feedback loop with protocol label
    diag.connect(analytics, ingress, {
      routing: Routing.CURVE,
      sourcePort: Port.NORTH,
      targetPort: Port.NORTH,
      label: "Async Event",
      color: "#8B5CF6",
    });

    // 3. Direct orthogonal connection to DB with sharp corner override
    diag.connect(auth, db, {
      routing: Routing.ORTHOGONAL,
      sourcePort: Port.SOUTH,
      targetPort: Port.EAST,
      cornerRadius: 0.0,
      label: "SQL Sync",
    });
  });

  return diag;
}

runIfMain(import.meta.url, diagram);
