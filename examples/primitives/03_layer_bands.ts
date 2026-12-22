/** Layer bands with titles and side notes (PRIM-03). */
import { Diagram } from "../../src/diagram.js";
import { Port } from "../../src/connections.js";
import type { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Layer bands", { theme: "paper" }, (diag) => {
    let api!: Shape, auth!: Shape, orders!: Shape, billing!: Shape, store!: Shape;
    const app = diag.band("Application layer", { notes: ["Requests arrive here.", "Stateless; scale by adding replicas."], minWidth: 640 }, () => {
      api = diag.shape("API gateway", { width: 130, height: 46 }).at(80, 90) as Shape;
      auth = diag.shape("Auth", { width: 110, height: 46 }).rightOf(api, { margin: 60 }) as Shape;
    });
    const svc = diag.band("Service layer", { notes: "Owns the business rules.", minWidth: 640 }, () => {
      orders = diag.shape("Orders", { width: 130, height: 46 }) as Shape;
      billing = diag.shape("Billing", { width: 110, height: 46 }).rightOf(orders, { margin: 60 }) as Shape;
    });
    const data = diag.band("Data layer", { notes: "Durable state only.", minWidth: 640 }, () => {
      store = diag.shape("Order store", { width: 130, height: 70, kind: "cylinder" }) as Shape;
    });
    svc.below(app, { margin: 30 });
    data.below(svc, { margin: 30 });

    diag.connect(api, auth);
    // Attached three quarters of the way along, so the lines pass clear of the titles.
    diag.connect(api.anchor("bottom", 0.75), orders.anchor("top", 0.75));
    diag.edge({ sourcePort: Port.SOUTH, targetPort: Port.NORTH }).connect(auth, billing);
    diag.connect(orders.anchor("bottom", 0.75), store.anchor("top", 0.75));
    diag.caption("**Figure 3:** Three layers as dashed bands", { smallCaps: true });
  });
}

runIfMain(import.meta.url, diagram);
