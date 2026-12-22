/** Example architecture: Auto-Laid-Out Serverless Pipeline (CLOUD domain). */
import { Diagram } from "../../src/diagram.js";
import { Shape } from "../../src/elements.js";
import { runIfMain } from "../_run.js";

export function diagram(): Diagram {
  return Diagram.run("Auto-Laid-Out Serverless Pipeline", { theme: "nord", layout: "auto" }, (diag) => {
    let client!: Shape, gw!: Shape;
    const ingress = diag.group("Ingress", () => {
      client = diag.shape("Client", { icon: "mobile" });
      gw = diag.shape("API Gateway", { icon: "api_gateway" });
    });
    let fn_a!: Shape, fn_b!: Shape;
    const compute = diag.group("Compute", () => {
      fn_a = diag.shape("Order Function", { icon: "server" });
      fn_b = diag.shape("Billing Function", { icon: "server" });
    });
    let queue!: Shape, db!: Shape;
    const data = diag.group("Data", () => {
      queue = diag.shape("Event Queue", { icon: "queue" });
      db = diag.shape("Orders DB", { icon: "database" });

    });
    diag.edge("HTTPS").connect(client, gw);
    diag.edge("invoke").connect(gw, fn_a);
    diag.edge("invoke").connect(gw, fn_b);
    diag.edge("publish").connect(fn_a, queue);
    diag.edge("write").connect(fn_b, db);
    diag.edge("consume").connect(queue, fn_b);
  });
}

runIfMain(import.meta.url, diagram);
